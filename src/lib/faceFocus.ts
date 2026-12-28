import type { Detection, FaceDetector as MediaPipeFaceDetector } from '@mediapipe/tasks-vision';

export interface FaceFocusResult {
  detected: boolean;
  /** Normalized face center (0..1) relative to natural image dimensions */
  cx: number;
  cy: number;
  /** Normalized face bounding box height (0..1) */
  height: number;
}

export interface FaceFramePlacement {
  mode: 'cover' | 'placed';
  objectPosition: string;
  width?: number;
  height?: number;
  left?: number;
  top?: number;
}

export const DEFAULT_FACE_FOCUS: FaceFocusResult = {
  detected: false,
  cx: 0.5,
  cy: 0.45,
  height: 0.25,
};

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const BLAZEFACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

const focusCache = new Map<string, FaceFocusResult>();
const inFlightCache = new Map<string, Promise<FaceFocusResult>>();

let mpDetectorPromise: Promise<MediaPipeFaceDetector | null> | null = null;
let mpQueue: Promise<unknown> = Promise.resolve();

interface NativeFaceDetection {
  boundingBox: DOMRectReadOnly;
}
interface NativeFaceDetector {
  detect(image: HTMLImageElement | HTMLCanvasElement): Promise<NativeFaceDetection[]>;
}
interface WindowWithFaceDetector extends Window {
  FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => NativeFaceDetector;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

interface LoadedImage {
  img: HTMLImageElement;
  cleanup: () => void;
}

function loadImgElement(
  src: string,
  crossOrigin?: 'anonymous' | 'use-credentials',
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    if (crossOrigin) {
      img.crossOrigin = crossOrigin;
    }
    const timer = window.setTimeout(() => resolve(null), 15000);
    img.onload = () => {
      window.clearTimeout(timer);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

async function fetchBlobUrl(src: string, cacheMode: RequestCache): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(src, {
      mode: 'cors',
      credentials: 'omit',
      cache: cacheMode,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size === 0) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function loadImageForAnalysis(src: string): Promise<LoadedImage | null> {
  if (/^https?:\/\//i.test(src)) {
    let blobUrl = await fetchBlobUrl(src, 'default');
    if (!blobUrl) {
      blobUrl = await fetchBlobUrl(src, 'reload');
    }
    if (blobUrl) {
      const img = await loadImgElement(blobUrl);
      if (img) {
        return {
          img,
          cleanup: () => URL.revokeObjectURL(blobUrl),
        };
      }
      URL.revokeObjectURL(blobUrl);
    }

    const fallbackImg = await loadImgElement(src, 'anonymous');
    if (fallbackImg) {
      return { img: fallbackImg, cleanup: () => undefined };
    }
    return null;
  }

  const img = await loadImgElement(src);
  return img ? { img, cleanup: () => undefined } : null;
}

const TFLITE_INFO_RE =
  /^\s*(?:INFO:\s*Created TensorFlow Lite|INFO:\s*Replacing|I\d{4}\s+\d{2}:\d{2}:\d{2})/i;

function isHarmlessTfLiteInfo(args: unknown[]): boolean {
  const first = args[0];
  return typeof first === 'string' && TFLITE_INFO_RE.test(first);
}

function runWithFilteredConsoleError<T>(fn: () => T): T {
  const orig = console.error;
  console.error = (...args: unknown[]) => {
    if (isHarmlessTfLiteInfo(args)) return;
    orig.apply(console, args);
  };
  try {
    return fn();
  } finally {
    console.error = orig;
  }
}

async function runAsyncWithFilteredConsoleError<T>(fn: () => Promise<T>): Promise<T> {
  const orig = console.error;
  console.error = (...args: unknown[]) => {
    if (isHarmlessTfLiteInfo(args)) return;
    orig.apply(console, args);
  };
  try {
    return await fn();
  } finally {
    console.error = orig;
  }
}

async function getMediaPipeDetector(): Promise<MediaPipeFaceDetector | null> {
  if (!mpDetectorPromise) {
    mpDetectorPromise = (async () => {
      try {
        const vision = await import('@mediapipe/tasks-vision');
        const fileset = await vision.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
        return await runAsyncWithFilteredConsoleError(() =>
          vision.FaceDetector.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: BLAZEFACE_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'IMAGE',
            minDetectionConfidence: 0.45,
          }),
        );
      } catch {
        mpDetectorPromise = null;
        return null;
      }
    })();
  }
  return mpDetectorPromise;
}

interface RegionRect {
  rx: number;
  ry: number;
  rw: number;
  rh: number;
  filter?: string;
}

const DETECTION_REGIONS: RegionRect[] = [
  // 1) Full image raw
  { rx: 0, ry: 0, rw: 1, rh: 1 },
  // 2) Full image with gentle night-shadow lift (keeps natural skin tones)
  { rx: 0, ry: 0, rw: 1, rh: 1, filter: 'brightness(1.42) contrast(1.15) saturate(0.72)' },
  // 3) Center portrait window (avoids empty sky/lights above and furniture below)
  { rx: 0.05, ry: 0.1, rw: 0.9, rh: 0.78 },
  // 4) Center portrait window with night-shadow lift
  {
    rx: 0.05,
    ry: 0.12,
    rw: 0.9,
    rh: 0.76,
    filter: 'brightness(1.5) contrast(1.2) saturate(0.65)',
  },
];

function drawRegionCanvas(
  img: HTMLImageElement,
  region: RegionRect,
  maxSide = 640,
): HTMLCanvasElement | null {
  try {
    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    if (natW <= 0 || natH <= 0) return null;

    const sx = Math.round(region.rx * natW);
    const sy = Math.round(region.ry * natH);
    const sw = Math.max(32, Math.round(region.rw * natW));
    const sh = Math.max(32, Math.round(region.rh * natH));

    const scale = Math.min(1, maxSide / Math.max(sw, sh));
    const width = Math.max(64, Math.round(sw * scale));
    const height = Math.max(64, Math.round(sh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (region.filter && 'filter' in ctx) {
      ctx.filter = region.filter;
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
    return canvas;
  } catch {
    return null;
  }
}

/**
 * Validates facial landmark geometry (eyes above nose above mouth, sensible spacing)
 * so curved furniture, hands, or bright lights are rejected immediately.
 */
function hasValidFaceGeometry(det: Detection, canvasW: number, canvasH: number): boolean {
  const box = det.boundingBox;
  if (!box || box.width <= 0 || box.height <= 0) return false;

  // Reasonable face bounding-box aspect ratio
  const aspect = box.width / box.height;
  if (aspect < 0.55 || aspect > 1.8) return false;

  const kp = det.keypoints;
  if (!kp || kp.length < 4) return false;

  const rightEye = kp[0];
  const leftEye = kp[1];
  const nose = kp[2];
  const mouth = kp[3];
  if (!rightEye || !leftEye || !nose || !mouth) return false;

  const normBoxW = box.width / Math.max(1, canvasW);
  const eyeDist = Math.abs(leftEye.x - rightEye.x);
  if (eyeDist < normBoxW * 0.16 || eyeDist > normBoxW * 0.9) return false;

  const avgEyeY = (leftEye.y + rightEye.y) / 2;
  // Eyes must sit above mouth, and nose must sit vertically near/between them
  if (avgEyeY >= mouth.y) return false;
  if (nose.y < Math.min(leftEye.y, rightEye.y) - 0.02) return false;
  if (nose.y > mouth.y + 0.03) return false;

  return true;
}

async function tryNativeFaceDetector(
  source: HTMLCanvasElement,
): Promise<FaceFocusResult | null> {
  const Ctor = (window as WindowWithFaceDetector).FaceDetector;
  if (!Ctor) return null;
  try {
    const detector = new Ctor({ fastMode: true, maxDetectedFaces: 5 });
    const faces = await detector.detect(source);
    if (!faces || faces.length === 0) return null;

    const best = faces.reduce((largest, curr) => {
      const areaL = largest.boundingBox.width * largest.boundingBox.height;
      const areaC = curr.boundingBox.width * curr.boundingBox.height;
      return areaC > areaL ? curr : largest;
    });
    const b = best.boundingBox;
    const aspect = b.width / Math.max(1, b.height);
    if (aspect < 0.55 || aspect > 1.8) return null;
    return {
      detected: true,
      cx: clamp((b.x + b.width / 2) / source.width, 0.05, 0.95),
      cy: clamp((b.y + b.height / 2) / source.height, 0.05, 0.95),
      height: clamp(b.height / source.height, 0.05, 0.9),
    };
  } catch {
    return null;
  }
}

async function tryMediaPipeOnImage(img: HTMLImageElement): Promise<{
  ran: boolean;
  result: FaceFocusResult | null;
}> {
  const detector = await getMediaPipeDetector();
  if (!detector) return { ran: false, result: null };

  const run = async (): Promise<{ ran: boolean; result: FaceFocusResult | null }> => {
    let bestScore = -1;
    let bestResult: FaceFocusResult | null = null;

    for (const region of DETECTION_REGIONS) {
      const canvas = drawRegionCanvas(img, region, 640);
      if (!canvas) continue;
      try {
        const detectionResult = runWithFilteredConsoleError(() => detector.detect(canvas));
        const detections = detectionResult.detections ?? [];
        const cropArea = Math.max(1, canvas.width * canvas.height);

        for (const det of detections) {
          const box = det.boundingBox;
          if (!box || box.width <= 0 || box.height <= 0) continue;
          const conf = det.categories?.[0]?.score ?? 0;
          if (conf < 0.5) continue;
          if (!hasValidFaceGeometry(det, canvas.width, canvas.height)) continue;

          const areaFrac = (box.width * box.height) / cropArea;
          if (areaFrac < 0.008 || areaFrac > 0.78) continue;

          // Score primarily by confidence so real faces always beat weaker matches
          const score = conf * 0.85 + Math.sqrt(areaFrac) * 0.15;
          if (score > bestScore) {
            bestScore = score;
            const localCx = (box.originX + box.width / 2) / canvas.width;
            const localCy = (box.originY + box.height / 2) / canvas.height;
            const localH = box.height / canvas.height;
            bestResult = {
              detected: true,
              cx: clamp(region.rx + localCx * region.rw, 0.05, 0.95),
              cy: clamp(region.ry + localCy * region.rh, 0.05, 0.95),
              height: clamp(localH * region.rh, 0.05, 0.9),
            };
          }
        }

        // Fast-exit only on a very high-confidence validated face
        if (bestResult && bestScore >= 0.75) {
          return { ran: true, result: bestResult };
        }
      } catch {
        continue;
      }
    }

    return { ran: true, result: bestResult };
  };

  const next = mpQueue.then(run, run);
  mpQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function getCachedFaceFocus(src: string): FaceFocusResult | null {
  if (!src) return DEFAULT_FACE_FOCUS;
  return focusCache.get(src) ?? null;
}

export function detectFaceFocus(src: string): Promise<FaceFocusResult> {
  if (!src) return Promise.resolve(DEFAULT_FACE_FOCUS);

  const cached = focusCache.get(src);
  if (cached) return Promise.resolve(cached);

  const inFlight = inFlightCache.get(src);
  if (inFlight) return inFlight;

  const task = (async (): Promise<FaceFocusResult> => {
    let loaded: LoadedImage | null = null;
    try {
      loaded = await loadImageForAnalysis(src);
      if (!loaded) {
        return DEFAULT_FACE_FOCUS;
      }

      const rawCanvas = drawRegionCanvas(loaded.img, { rx: 0, ry: 0, rw: 1, rh: 1 }, 640);
      if (rawCanvas) {
        const nativeResult = await tryNativeFaceDetector(rawCanvas);
        if (nativeResult) {
          focusCache.set(src, nativeResult);
          return nativeResult;
        }
      }

      const mp = await tryMediaPipeOnImage(loaded.img);
      if (mp.result) {
        focusCache.set(src, mp.result);
        return mp.result;
      }

      if (mp.ran) {
        focusCache.set(src, DEFAULT_FACE_FOCUS);
      }
      return DEFAULT_FACE_FOCUS;
    } catch {
      return DEFAULT_FACE_FOCUS;
    } finally {
      loaded?.cleanup();
      inFlightCache.delete(src);
    }
  })();

  inFlightCache.set(src, task);
  return task;
}

/**
 * Computes clean CSS object-position (and optional gentle zoom capped low) so a
 * validated face stays nicely framed without over-zooming or cropping awkwardly.
 */
export function computeFaceBoxPlacement(
  face: FaceFocusResult,
  natW: number,
  natH: number,
  boxW: number,
  boxH: number,
  options?: {
    targetX?: number;
    targetY?: number;
    maxZoom?: number;
    fallbackPosition?: string;
    disableZoom?: boolean;
  },
): FaceFramePlacement {
  const fallbackPosition = options?.fallbackPosition ?? '50% 45%';
  if (!face.detected || natW <= 0 || natH <= 0 || boxW <= 0 || boxH <= 0) {
    return { mode: 'cover', objectPosition: fallbackPosition };
  }

  const targetX = options?.targetX ?? 0.5;
  const targetY = options?.targetY ?? 0.44;
  // Default to pure object-fit: cover panning (no aggressive zooming!)
  const maxZoom = options?.disableZoom ? 1 : Math.min(1.25, options?.maxZoom ?? 1);

  const cx = face.cx;
  const cy = clamp(face.cy - face.height * 0.06, 0.05, 0.95);

  const baseScale = Math.max(boxW / natW, boxH / natH);
  const rw = natW * baseScale;
  const rh = natH * baseScale;

  const ox1 = clamp(targetX * boxW - cx * rw, boxW - rw, 0);
  const oy1 = clamp(targetY * boxH - cy * rh, boxH - rh, 0);

  if (maxZoom <= 1.02) {
    const posX = rw > boxW + 0.5 ? clamp((-ox1 / (rw - boxW)) * 100, 0, 100) : 50;
    const posY = rh > boxH + 0.5 ? clamp((-oy1 / (rh - boxH)) * 100, 0, 100) : 50;
    return {
      mode: 'cover',
      objectPosition: `${posX.toFixed(1)}% ${posY.toFixed(1)}%`,
    };
  }

  const landX1 = (ox1 + cx * rw) / boxW;
  const landY1 = (oy1 + cy * rh) / boxH;

  let zoomX = 1;
  if (landX1 < targetX - 0.06 && cx > 0.05) {
    zoomX = ((targetX / cx) * boxW) / rw;
  } else if (landX1 > targetX + 0.06 && cx < 0.95) {
    zoomX = (((1 - targetX) / (1 - cx)) * boxW) / rw;
  }

  let zoomY = 1;
  if (landY1 < targetY - 0.06 && cy > 0.05) {
    zoomY = ((targetY / cy) * boxH) / rh;
  } else if (landY1 > targetY + 0.06 && cy < 0.95) {
    zoomY = (((1 - targetY) / (1 - cy)) * boxH) / rh;
  }

  const zoom = clamp(Math.max(1, zoomX, zoomY), 1, maxZoom);
  if (zoom <= 1.03) {
    const posX = rw > boxW + 0.5 ? clamp((-ox1 / (rw - boxW)) * 100, 0, 100) : 50;
    const posY = rh > boxH + 0.5 ? clamp((-oy1 / (rh - boxH)) * 100, 0, 100) : 50;
    return {
      mode: 'cover',
      objectPosition: `${posX.toFixed(1)}% ${posY.toFixed(1)}%`,
    };
  }

  const zw = rw * zoom;
  const zh = rh * zoom;
  const ox = clamp(targetX * boxW - cx * zw, boxW - zw, 0);
  const oy = clamp(targetY * boxH - cy * zh, boxH - zh, 0);

  return {
    mode: 'placed',
    objectPosition: '50% 50%',
    width: zw,
    height: zh,
    left: ox,
    top: oy,
  };
}

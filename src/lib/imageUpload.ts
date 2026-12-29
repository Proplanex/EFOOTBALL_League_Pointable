export interface OptimizeImageOptions {
  maxDimension?: number;
  maxBytes?: number;
  quality?: number;
}

const DEFAULT_MAX_DIMENSION = 720;
const DEFAULT_MAX_BYTES = 180 * 1024;
const DIRECT_PASSTHROUGH_BYTES = 70 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image file.'));
    img.src = src;
  });
}

function approxDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  const base64Len = comma >= 0 ? dataUrl.length - comma - 1 : dataUrl.length;
  return Math.floor((base64Len * 3) / 4);
}

/**
 * Reads an image File into a tightly compressed data URL (WebP/JPEG) to minimize
 * bandwidth and storage egress while keeping portraits and crests crisp.
 */
export async function readAndOptimizeImage(
  file: File,
  options: OptimizeImageOptions = {},
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const initialQuality = options.quality ?? 0.8;

  const originalUrl = await readFileAsDataUrl(file);
  const originalBytes = approxDataUrlBytes(originalUrl);

  // Keep tiny files, SVGs, and animated GIFs untouched
  if (
    originalBytes <= DIRECT_PASSTHROUGH_BYTES ||
    file.type === 'image/svg+xml' ||
    file.type === 'image/gif'
  ) {
    if (originalBytes > maxBytes * 4) {
      throw new Error('Image is too large. Please select a smaller JPG, PNG, or WebP image.');
    }
    return originalUrl;
  }

  const img = await loadImage(originalUrl);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  if (!naturalW || !naturalH) {
    if (originalBytes <= maxBytes) return originalUrl;
    throw new Error('Could not process this image. Please try another file.');
  }

  let scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
  let quality = initialQuality;

  for (let attempt = 0; attempt < 7; attempt++) {
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (originalBytes <= maxBytes) return originalUrl;
      throw new Error('Browser could not resize this image. Please choose a smaller photo.');
    }

    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer WebP (smaller at equal quality); fall back to JPEG if still larger or unsupported
    const webpUrl = canvas.toDataURL('image/webp', quality);
    const jpegUrl = canvas.toDataURL('image/jpeg', quality);
    const bestUrl =
      webpUrl.startsWith('data:image/webp') && webpUrl.length < jpegUrl.length
        ? webpUrl
        : jpegUrl;

    if (approxDataUrlBytes(bestUrl) <= maxBytes) {
      return bestUrl;
    }

    scale *= 0.8;
    quality = Math.max(0.5, quality - 0.07);
  }

  throw new Error('Image could not be compressed enough. Please choose a smaller photo.');
}

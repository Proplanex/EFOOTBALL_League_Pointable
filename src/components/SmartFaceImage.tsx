import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImgHTMLAttributes, MouseEventHandler } from 'react';
import {
  computeFaceBoxPlacement,
  DEFAULT_FACE_FOCUS,
  detectFaceFocus,
  getCachedFaceFocus,
  type FaceFocusResult,
  type FaceFramePlacement,
} from '../lib/faceFocus';

export interface SmartFaceImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  /** Target horizontal center (0..1). Defaults to 0.5. */
  targetX?: number;
  /** Target vertical center (0..1). Defaults to 0.44 (portrait sweet spot). */
  targetY?: number;
  /** Max zoom allowed to pull an off-center face into the middle. Defaults to 1.75. */
  maxZoom?: number;
  /** Fallback CSS object-position before/without detection. Defaults to '50% 25%'. */
  fallbackPosition?: string;
  /** Disable smart zoom and only shift object-position. */
  disableZoom?: boolean;
}

const IMAGE_ONLY_CLASS_RE =
  /^(?:object-(?:cover|contain|fill|none|scale-down|top|bottom|left|right|center|\[[^\]]+\])|hover:scale-\S+|transition-transform|duration-\d+)$/;

function splitWrapperAndImageClasses(className: string): {
  wrapperClasses: string;
  imageClasses: string;
} {
  const tokens = className.split(/\s+/).filter(Boolean);
  const wrapper: string[] = [];
  const image: string[] = [];
  let hasPosition = false;
  let hasDisplay = false;

  for (const tok of tokens) {
    if (IMAGE_ONLY_CLASS_RE.test(tok)) {
      if (!tok.startsWith('object-')) {
        image.push(tok);
      }
      continue;
    }
    if (/^(?:relative|absolute|fixed|sticky|static)$/.test(tok)) {
      hasPosition = true;
    }
    if (/^(?:block|inline-block|inline|flex|inline-flex|grid|hidden)$/.test(tok)) {
      hasDisplay = true;
    }
    wrapper.push(tok);
  }

  if (!hasPosition) wrapper.unshift('relative');
  if (!hasDisplay) wrapper.unshift('block');
  if (!wrapper.includes('overflow-hidden')) wrapper.push('overflow-hidden');

  return {
    wrapperClasses: wrapper.join(' '),
    imageClasses: image.join(' '),
  };
}

export function SmartFaceImage({
  src,
  targetX = 0.5,
  targetY = 0.44,
  maxZoom = 1,
  fallbackPosition = '50% 45%',
  disableZoom = false,
  className = '',
  style,
  onLoad,
  onClick,
  alt = '',
  title,
  referrerPolicy = 'no-referrer',
  ...rest
}: SmartFaceImageProps) {
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [face, setFace] = useState<FaceFocusResult>(
    () => getCachedFaceFocus(src) ?? DEFAULT_FACE_FOCUS,
  );
  const [placement, setPlacement] = useState<FaceFramePlacement>(() => ({
    mode: 'cover',
    objectPosition: fallbackPosition,
  }));

  useEffect(() => {
    if (!src) {
      setFace(DEFAULT_FACE_FOCUS);
      return;
    }
    const cached = getCachedFaceFocus(src);
    if (cached) {
      setFace(cached);
      return;
    }
    let cancelled = false;
    void detectFaceFocus(src).then((result) => {
      if (!cancelled) setFace(result);
    });
    return () => {
      cancelled = true;
    };
  }, [src]);

  const recalcFrame = useCallback(() => {
    const wrap = wrapRef.current;
    const img = imgRef.current;
    if (!wrap || !img) return;
    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    const boxW = wrap.clientWidth;
    const boxH = wrap.clientHeight;
    if (natW <= 0 || natH <= 0 || boxW <= 0 || boxH <= 0) return;

    const next = computeFaceBoxPlacement(face, natW, natH, boxW, boxH, {
      targetX,
      targetY,
      maxZoom,
      fallbackPosition,
      disableZoom,
    });
    setPlacement(next);
  }, [face, targetX, targetY, maxZoom, fallbackPosition, disableZoom]);

  useEffect(() => {
    recalcFrame();
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      recalcFrame();
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [recalcFrame]);

  const { wrapperClasses, imageClasses } = splitWrapperAndImageClasses(className);

  const imgStyle =
    placement.mode === 'placed' &&
    placement.width !== undefined &&
    placement.height !== undefined &&
    placement.left !== undefined &&
    placement.top !== undefined
      ? {
          position: 'absolute' as const,
          width: `${placement.width.toFixed(1)}px`,
          height: `${placement.height.toFixed(1)}px`,
          left: `${placement.left.toFixed(1)}px`,
          top: `${placement.top.toFixed(1)}px`,
          maxWidth: 'none',
          maxHeight: 'none',
          objectFit: 'fill' as const,
          transition: 'left 260ms ease-out, top 260ms ease-out, width 260ms ease-out, height 260ms ease-out, scale 300ms ease-out',
        }
      : {
          position: 'absolute' as const,
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover' as const,
          objectPosition: placement.objectPosition,
          transition: 'object-position 260ms ease-out, scale 300ms ease-out',
        };

  return (
    <span
      ref={wrapRef}
      className={wrapperClasses}
      style={style}
      title={title}
      onClick={onClick as unknown as MouseEventHandler<HTMLSpanElement>}
    >
      <img
        {...rest}
        ref={imgRef}
        src={src}
        alt={alt}
        referrerPolicy={referrerPolicy}
        onLoad={(e) => {
          recalcFrame();
          onLoad?.(e);
        }}
        className={`block select-none ${imageClasses}`}
        style={imgStyle}
      />
    </span>
  );
}

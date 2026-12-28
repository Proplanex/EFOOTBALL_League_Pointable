import type { ImgHTMLAttributes } from 'react';
import { getFaceObjectPosition } from '../lib/faceFocus';

export interface SmartFaceImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  src: string;
  /** Optional target center props kept for compatibility with call sites. */
  targetX?: number;
  targetY?: number;
  maxZoom?: number;
  disableZoom?: boolean;
  /** Fallback CSS object-position when no saved `#fp=X,Y` exists. Defaults to '50% 45%'. */
  fallbackPosition?: string;
}

/**
 * Renders player portraits with exact saved focal-point framing (`#fp=X,Y`)
 * or a balanced center fallback (`50% 45%`) — instant, crisp, and never over-zooms.
 */
export function SmartFaceImage({
  src,
  targetX: _targetX,
  targetY: _targetY,
  maxZoom: _maxZoom,
  disableZoom: _disableZoom,
  fallbackPosition = '50% 45%',
  className = '',
  style,
  alt = '',
  referrerPolicy = 'no-referrer',
  ...rest
}: SmartFaceImageProps) {
  const objectPosition = getFaceObjectPosition(src, fallbackPosition);

  return (
    <img
      {...rest}
      src={src}
      alt={alt}
      referrerPolicy={referrerPolicy}
      className={className}
      style={{
        ...style,
        objectPosition,
      }}
    />
  );
}

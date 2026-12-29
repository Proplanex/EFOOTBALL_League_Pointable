import type { SupabaseClient } from '@supabase/supabase-js';
import { parseFaceFocus, stripFaceFocus, withFaceFocus } from './faceFocus';

const MEDIA_BUCKET = 'pitchpulse-media';
const ALLOWED_BUCKET_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

function approxBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  const base64Len = comma >= 0 ? dataUrl.length - comma - 1 : dataUrl.length;
  return Math.floor((base64Len * 3) / 4);
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image data.'));
    img.src = src;
  });
}

async function recompressDataUrl(
  rawDataUrl: string,
  maxDimension: number,
  maxBytes: number,
): Promise<string> {
  if (typeof document === 'undefined') return rawDataUrl;
  const img = await loadImageElement(rawDataUrl);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) return rawDataUrl;

  let scale = Math.min(1, maxDimension / Math.max(naturalW, naturalH));
  let quality = 0.8;

  for (let attempt = 0; attempt < 7; attempt++) {
    const w = Math.max(1, Math.round(naturalW * scale));
    const h = Math.max(1, Math.round(naturalH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;

    ctx.drawImage(img, 0, 0, w, h);
    const webpUrl = canvas.toDataURL('image/webp', quality);
    const jpegUrl = canvas.toDataURL('image/jpeg', quality);
    const best =
      webpUrl.startsWith('data:image/webp') && webpUrl.length < jpegUrl.length
        ? webpUrl
        : jpegUrl;

    if (approxBytes(best) <= maxBytes || attempt === 6) {
      return best;
    }

    scale *= 0.8;
    quality = Math.max(0.5, quality - 0.07);
  }

  return rawDataUrl;
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+)(?:;[^;,]+)*;base64,([\s\S]+)$/);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const b64 = match[2].replace(/\s+/g, '');
  try {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const ext =
      mime === 'image/webp'
        ? 'webp'
        : mime === 'image/png'
          ? 'png'
          : mime === 'image/gif'
            ? 'gif'
            : mime === 'image/svg+xml'
              ? 'svg'
              : 'jpg';
    return { blob: new Blob([bytes], { type: mime }), ext };
  } catch {
    return null;
  }
}

export interface UploadMediaOptions {
  throwOnError?: boolean;
}

/**
 * Uploads any `data:image/...` URL to the public `pitchpulse-media` Supabase Storage
 * bucket with 1-year CDN caching, preserving any `#fp=X,Y` face-focus suffix.
 * Re-compresses oversized or non-bucket MIME data URLs before uploading.
 */
export async function uploadMediaIfDataUrl(
  client: SupabaseClient,
  url: string | undefined,
  folder: 'players' | 'clubs' | 'hof',
  options: UploadMediaOptions = {},
): Promise<string | undefined> {
  if (url === undefined) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return '';

  const fp = parseFaceFocus(trimmed);
  let raw = stripFaceFocus(trimmed);
  if (!raw.startsWith('data:image/')) {
    return trimmed;
  }

  let parsed = dataUrlToBlob(raw);
  if (!parsed) {
    if (options.throwOnError) {
      throw new Error('Could not decode the stored base64 image.');
    }
    return trimmed;
  }

  const maxDim = folder === 'clubs' ? 320 : 720;
  const maxBytes = folder === 'clubs' ? 75 * 1024 : 180 * 1024;
  if (!ALLOWED_BUCKET_MIMES.has(parsed.blob.type) || parsed.blob.size > maxBytes * 1.25) {
    try {
      const optimized = await recompressDataUrl(raw, maxDim, maxBytes);
      const reparsed = dataUrlToBlob(optimized);
      if (reparsed && ALLOWED_BUCKET_MIMES.has(reparsed.blob.type)) {
        raw = optimized;
        parsed = reparsed;
      }
    } catch {
      // Proceed with original parsed blob; upload error will surface below if rejected.
    }
  }

  const unique = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `${folder}/${unique}.${parsed.ext}`;

  try {
    const { error } = await client.storage.from(MEDIA_BUCKET).upload(path, parsed.blob, {
      cacheControl: '31536000',
      contentType: parsed.blob.type,
      upsert: false,
    });
    if (error) {
      if (options.throwOnError) {
        throw new Error(
          `${error.message} (type: ${parsed.blob.type}, size: ${Math.round(parsed.blob.size / 1024)} KB, path: ${path})`,
        );
      }
      return trimmed;
    }
    const { data } = client.storage.from(MEDIA_BUCKET).getPublicUrl(path);
    const publicUrl = data?.publicUrl;
    if (!publicUrl) {
      if (options.throwOnError) {
        throw new Error('Supabase did not return a public URL for the uploaded file.');
      }
      return trimmed;
    }
    return fp.explicit ? withFaceFocus(publicUrl, fp.x, fp.y) : publicUrl;
  } catch (err) {
    if (options.throwOnError) {
      throw err instanceof Error ? err : new Error('Storage upload failed.');
    }
    return trimmed;
  }
}

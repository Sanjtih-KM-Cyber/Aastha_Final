/**
 * Photos in chat (owner, 2026-11-29: "I'm not even able to upload images, single or multiple").
 *
 * The old code drew every photo on an 800 px canvas through <img>, which fails on some phone formats
 * (HEIC/HEIF) and huge camera photos, and even stretched small images UP. Now:
 *  - decode with createImageBitmap (respects EXIF rotation) and fall back to <img>
 *  - only ever shrink, longest side ≤ 1280 px, JPEG ~0.8 (a few hundred KB)
 *  - if the browser can't decode it but it's an ordinary small JPEG/PNG/WebP, send it as it is
 *  - otherwise a clear PhotoError the chat shows to the user
 * Up to MAX_PHOTOS per message (the vision model takes at most 3).
 */
export const MAX_PHOTOS = 3;
const MAX_SIDE = 1280;
const RAW_OK = /^image\/(jpeg|png|webp|gif)$/i;
const RAW_MAX_BYTES = 3_000_000;

export class PhotoError extends Error {}

const readAsDataUrl = (file: Blob) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result || ''));
  r.onerror = () => reject(new PhotoError("Couldn't read that photo."));
  r.readAsDataURL(file);
});

const decode = async (file: Blob): Promise<{ source: CanvasImageSource; w: number; h: number }> => {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as any);
      return { source: bmp, w: bmp.width, h: bmp.height };
    } catch { /* fall through to <img> */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode'));
      el.src = url;
    });
    return { source: img, w: img.naturalWidth, h: img.naturalHeight };
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
};

/** Scale so the longest side is at most `max` (never up). */
export const fitWithin = (w: number, h: number, max = MAX_SIDE) => {
  const s = Math.min(1, max / Math.max(w, h || 1));
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
};

export const preparePhoto = async (file: Blob): Promise<string> => {
  const type = (file as File).type || '';
  if (type && !/^image\//i.test(type)) throw new PhotoError('That file is not a photo.');
  let decoded: { source: CanvasImageSource; w: number; h: number } | null = null;
  try { decoded = await decode(file); } catch { decoded = null; }
  if (!decoded || !decoded.w || !decoded.h) {
    if (RAW_OK.test(type) && file.size <= RAW_MAX_BYTES) return readAsDataUrl(file);
    throw new PhotoError(/hei[cf]/i.test(type) || /\.hei[cf]$/i.test((file as File).name || '')
      ? "This phone photo format (HEIC) can't be opened here. Send a screenshot of it, or set the camera to JPEG."
      : "Couldn't open that photo. Try another one or a screenshot.");
  }
  const { w, h } = fitWithin(decoded.w, decoded.h);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (RAW_OK.test(type) && file.size <= RAW_MAX_BYTES) return readAsDataUrl(file);
    throw new PhotoError("Couldn't open that photo.");
  }
  ctx.drawImage(decoded.source, 0, 0, w, h);
  try { (decoded.source as any).close?.(); } catch { /* ImageBitmap only */ }
  return canvas.toDataURL('image/jpeg', 0.8);
};

/** The label the chat stores for a message with photos: "[Photo] caption" / "[2 photos] caption". */
export const photoTag = (n: number) => (n <= 1 ? '[Photo]' : `[${n} photos]`);
const TAG_RE = /^\[(?:Image Attached|Photo|(\d+) photos)\]\s*/i;
export const parsePhotoTag = (text: string): { count: number; body: string } | null => {
  const m = TAG_RE.exec(String(text || ''));
  if (!m) return null;
  return { count: m[1] ? Number(m[1]) : 1, body: String(text).slice(m[0].length) };
};

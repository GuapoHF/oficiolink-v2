/** Control #16: validación de archivos por firma real (magic bytes), tamaño y tipo. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export type ImageMime = 'image/jpeg' | 'image/png' | 'image/webp';
export interface ValidImage {
  mime: ImageMime;
  ext: 'jpg' | 'png' | 'webp';
}

function detect(h: Uint8Array): ImageMime | null {
  if (h.length >= 3 && h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return 'image/jpeg';
  if (h.length >= 8 && h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47 && h[4] === 0x0d && h[5] === 0x0a && h[6] === 0x1a && h[7] === 0x0a) return 'image/png';
  if (h.length >= 12 && h[0] === 0x52 && h[1] === 0x49 && h[2] === 0x46 && h[3] === 0x46 && h[8] === 0x57 && h[9] === 0x45 && h[10] === 0x42 && h[11] === 0x50) return 'image/webp';
  return null;
}

export async function validateImage(file: File): Promise<{ ok: true; image: ValidImage } | { ok: false; error: string }> {
  if (file.size <= 0) return { ok: false, error: 'El archivo está vacío.' };
  if (file.size > MAX_UPLOAD_BYTES) {
    return { ok: false, error: `El archivo pesa ${(file.size / 1048576).toFixed(1)} MB y el máximo es 5 MB.` };
  }
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const mime = detect(header);
  if (!mime) return { ok: false, error: 'Solo se aceptan imágenes reales JPG, PNG o WebP.' };
  return { ok: true, image: { mime, ext: mime === 'image/jpeg' ? 'jpg' : mime === 'image/png' ? 'png' : 'webp' } };
}

/** Ruta dentro del bucket: `<uid>/<uuid>.<ext>` (la política de Storage exige que la carpeta sea el uid). */
export function buildStoragePath(uid: string, ext: string): string {
  return `${uid}/${crypto.randomUUID()}.${ext}`;
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

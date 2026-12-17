/**
 * Validasi URL dan berkas yang dimasukkan pengguna sebelum disimpan atau dirender.
 */

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/ogg'];

/**
 * Mengembalikan URL yang aman untuk dipakai sebagai sumber media, atau null bila ditolak.
 * Diizinkan: https:, blob:, dan path lokal yang diawali "/" (bukan "//").
 * String kosong dikembalikan apa adanya.
 */
export function sanitizeMediaUrl(raw: string | undefined | null): string | null {
  const value = (raw ?? '').trim();
  if (!value) return '';

  if (value.startsWith('/')) {
    // "//host/path" adalah URL protocol-relative ke host lain; "/\" ditafsirkan sama oleh browser.
    if (value.startsWith('//') || value.startsWith('/\\')) return null;
    return value;
  }

  if (value.startsWith('blob:')) return value;

  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return url.toString();
  } catch {
    // URL tidak valid
  }
  return null;
}

/** URL tautan keluar (misalnya tombol iklan): hanya https:. String kosong dikembalikan apa adanya. */
export function sanitizeLinkUrl(raw: string | undefined | null): string | null {
  const value = (raw ?? '').trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Memeriksa tipe dan ukuran media dari sumber tak tepercaya (misalnya berkas cadangan). */
export function validateMediaBlobInfo(mimeType: string, size: number): string | null {
  const kind = ALLOWED_IMAGE_TYPES.includes(mimeType)
    ? 'image'
    : ALLOWED_VIDEO_TYPES.includes(mimeType)
      ? 'video'
      : null;
  if (!kind) return `Tipe media tidak didukung: ${mimeType || 'tidak diketahui'}.`;
  const maxBytes = kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (size > maxBytes) return `Media melebihi batas ukuran (${Math.round(maxBytes / 1048576)} MB).`;
  return null;
}

/** Mengembalikan pesan error bila berkas tidak sesuai, atau null bila valid. */
export function validateUploadFile(file: File, kind: 'image' | 'video'): string | null {
  const allowed = kind === 'image' ? ALLOWED_IMAGE_TYPES : ALLOWED_VIDEO_TYPES;
  const maxBytes = kind === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  const label = kind === 'image' ? 'Gambar' : 'Video';

  if (!allowed.includes(file.type)) {
    const formats = allowed.map((t) => t.split('/')[1].toUpperCase()).join(', ');
    return `Format ${label.toLowerCase()} tidak didukung. Gunakan: ${formats}.`;
  }
  if (file.size > maxBytes) {
    return `${label} terlalu besar. Ukuran maksimum ${Math.round(maxBytes / (1024 * 1024))} MB.`;
  }
  return null;
}

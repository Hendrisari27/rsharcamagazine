import {describe, expect, it} from 'vitest';
import {
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  sanitizeLinkUrl,
  sanitizeMediaUrl,
  validateMediaBlobInfo,
  validateUploadFile,
} from './urlSafety';

describe('sanitizeMediaUrl', () => {
  it('menerima https, blob, dan path lokal; mengembalikan string kosong untuk kosong', () => {
    expect(sanitizeMediaUrl('')).toBe('');
    expect(sanitizeMediaUrl('  ')).toBe('');
    expect(sanitizeMediaUrl('https://a.com/x.mp4')).toBe('https://a.com/x.mp4');
    expect(sanitizeMediaUrl('blob:http://x/1')).toBe('blob:http://x/1');
    expect(sanitizeMediaUrl('/src/assets/a.jpg')).toBe('/src/assets/a.jpg');
  });

  it.each([
    'http://a.com/x',
    'javascript:alert(1)',
    'data:text/html,x',
    '//evil.com/x',
    '/\\evil.com',
    'bukan url',
  ])('menolak %s', (value) => {
    expect(sanitizeMediaUrl(value)).toBeNull();
  });
});

describe('sanitizeLinkUrl', () => {
  it('hanya menerima https', () => {
    expect(sanitizeLinkUrl('https://x.com')).toBe('https://x.com/');
    expect(sanitizeLinkUrl('')).toBe('');
    expect(sanitizeLinkUrl('http://x.com')).toBeNull();
    expect(sanitizeLinkUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeLinkUrl('/path-lokal')).toBeNull();
  });
});

describe('validateUploadFile', () => {
  const file = (type: string, size: number) => ({type, size}) as File;

  it('menerima gambar dan video yang diizinkan', () => {
    expect(validateUploadFile(file('image/png', 1000), 'image')).toBeNull();
    expect(validateUploadFile(file('video/mp4', 1000), 'video')).toBeNull();
  });

  it('menolak tipe yang tidak diizinkan, termasuk SVG', () => {
    expect(validateUploadFile(file('image/svg+xml', 10), 'image')).toMatch(/tidak didukung/);
    expect(validateUploadFile(file('text/html', 10), 'image')).toMatch(/tidak didukung/);
  });

  it('menolak berkas yang melebihi batas ukuran', () => {
    expect(validateUploadFile(file('image/png', MAX_IMAGE_BYTES + 1), 'image')).toMatch(/terlalu besar/);
    expect(validateUploadFile(file('video/mp4', MAX_VIDEO_BYTES + 1), 'video')).toMatch(/terlalu besar/);
  });
});

describe('validateMediaBlobInfo', () => {
  it('memeriksa tipe dan ukuran dari sumber tak tepercaya', () => {
    expect(validateMediaBlobInfo('image/webp', 100)).toBeNull();
    expect(validateMediaBlobInfo('application/pdf', 100)).toMatch(/tidak didukung/);
    expect(validateMediaBlobInfo('image/png', MAX_IMAGE_BYTES + 1)).toMatch(/batas ukuran/);
  });
});

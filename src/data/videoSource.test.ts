import {describe, expect, it} from 'vitest';
import {parseVideoSource, resolveBundledImage} from './magazineEdition';

describe('parseVideoSource', () => {
  it('mengenali berbagai bentuk tautan YouTube', () => {
    const expected = {
      kind: 'iframe',
      embedUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0',
      provider: 'YouTube',
    };
    expect(parseVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual(expected);
    expect(parseVideoSource('https://youtu.be/dQw4w9WgXcQ')).toEqual(expected);
    expect(parseVideoSource('https://www.youtube.com/embed/dQw4w9WgXcQ')).toEqual(expected);
    expect(parseVideoSource('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toEqual(expected);
  });

  it('mengenali Vimeo', () => {
    expect(parseVideoSource('https://vimeo.com/123456789')).toEqual({
      kind: 'iframe',
      embedUrl: 'https://player.vimeo.com/video/123456789',
      provider: 'Vimeo',
    });
  });

  it('tidak tertipu hostname palsu yang memuat kata youtube.com', () => {
    const result = parseVideoSource('https://evil.example/?x=youtube.com/watch?v=abcdefgh');
    expect(result).toEqual({kind: 'native', src: 'https://evil.example/?x=youtube.com/watch?v=abcdefgh'});
    expect(parseVideoSource('https://youtube.com.evil.example/watch?v=abcdefgh')?.kind).toBe('native');
  });

  it('berkas video langsung dianggap native; URL tidak aman ditolak', () => {
    expect(parseVideoSource('https://a.com/v.mp4')).toEqual({kind: 'native', src: 'https://a.com/v.mp4'});
    expect(parseVideoSource('http://a.com/v.mp4')).toBeNull();
    expect(parseVideoSource('javascript:alert(1)')).toBeNull();
    expect(parseVideoSource('')).toBeNull();
    expect(parseVideoSource(undefined)).toBeNull();
  });
});

describe('resolveBundledImage', () => {
  it('memetakan kunci gambar bawaan dan membiarkan URL lain apa adanya', () => {
    const key = '/src/assets/images/cover_hermina_lifestyle_1797478811164.jpg';
    expect(resolveBundledImage(key)).toBeTruthy();
    expect(resolveBundledImage('https://a.com/x.jpg')).toBe('https://a.com/x.jpg');
    expect(resolveBundledImage(undefined)).toBeUndefined();
  });
});

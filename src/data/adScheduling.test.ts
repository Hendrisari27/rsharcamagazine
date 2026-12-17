import {describe, expect, it} from 'vitest';
import {buildReaderPages, countAutoSlots} from './adScheduling';
import type {MagazinePage} from './magazineEdition';

const page = (id: string, layout: string, ad?: Partial<NonNullable<MagazinePage['ad']>>): MagazinePage =>
  ({
    id,
    layout,
    pageNumber: 0,
    section: '',
    readTime: '',
    title: id,
    subtitle: '',
    ad: ad ? {advertiser: id, ...ad} : undefined,
  }) as MagazinePage;

const content = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => page(id, 'feature-story'));
const autoAds = [
  page('ad1', 'advertisement', {auto: true}),
  page('ad2', 'advertisement', {auto: true}),
  page('ad3', 'advertisement', {auto: true}),
];
const edition = [
  page('cover', 'cover'),
  page('toc', 'toc'),
  ...content,
  ...autoAds,
  page('back', 'back-cover'),
];
const ids = (pages: MagazinePage[]) => pages.map((p) => p.id).join(' ');
const NOW = new Date('2026-12-17T12:00:00');

describe('buildReaderPages', () => {
  it('iklan otomatis tampil di posisi tersimpan bila fitur mati', () => {
    expect(ids(buildReaderPages(edition, 0, NOW))).toBe('cover toc a b c d e f ad1 ad2 ad3 back');
  });

  it('menyisipkan iklan bergilir setelah tiap N halaman konten', () => {
    expect(ids(buildReaderPages(edition, 2, NOW, 0))).toBe('cover toc a b ad1 c d ad2 e f back');
  });

  it('titik awal rotasi menggeser iklan pertama dan semua iklan mendapat giliran', () => {
    expect(ids(buildReaderPages(edition, 2, NOW, 1))).toBe('cover toc a b ad2 c d ad3 e f back');
    const seen = new Set<string>();
    for (let seed = 0; seed < 3; seed++) {
      buildReaderPages(edition, 2, NOW, seed).forEach((p) => p.id.startsWith('ad') && seen.add(p.id));
    }
    expect([...seen].sort()).toEqual(['ad1', 'ad2', 'ad3']);
  });

  it('iklan tidak hilang bila edisi terlalu pendek untuk satu slot', () => {
    expect(ids(buildReaderPages(edition, 10, NOW, 5))).toBe('cover toc a b c d e f ad1 ad2 ad3 back');
  });

  it('tidak menyisipkan iklan tepat sebelum sampul belakang', () => {
    const result = buildReaderPages(edition, 6, NOW);
    expect(ids(result)).toBe('cover toc a b c d e f ad1 ad2 ad3 back');
  });

  it('menyembunyikan iklan nonaktif dan di luar jadwal', () => {
    const all = [
      page('cover', 'cover'),
      page('a', 'feature-story'),
      page('off', 'advertisement', {enabled: false}),
      page('old', 'advertisement', {endDate: '2020-01-01'}),
      page('soon', 'advertisement', {startDate: '2030-01-01'}),
      page('live', 'advertisement', {startDate: '2020-01-01', endDate: '2030-01-01'}),
      page('back', 'back-cover'),
    ];
    expect(ids(buildReaderPages(all, 0, NOW))).toBe('cover a live back');
  });

  it('menyusun ulang nomor halaman tanpa celah', () => {
    const result = buildReaderPages(edition, 2, NOW, 1);
    expect(result.every((p, i) => p.pageNumber === i + 1)).toBe(true);
  });

  it('memberi id unik pada salinan iklan yang dipakai berulang', () => {
    const result = buildReaderPages(
      [page('cover', 'cover'), ...content, page('only', 'advertisement', {auto: true}), page('back', 'back-cover')],
      2,
      NOW,
    );
    const resultIds = result.map((p) => p.id);
    expect(new Set(resultIds).size).toBe(resultIds.length);
    // Slot setelah halaman b dan d; slot setelah f dilewati karena sampul belakang menyusul
    expect(resultIds.filter((id) => id.startsWith('only'))).toEqual(['only', 'only~1']);
  });
});

describe('countAutoSlots', () => {
  it('menghitung slot sisip otomatis', () => {
    expect(countAutoSlots(edition, 2, NOW)).toBe(2);
    expect(countAutoSlots(edition, 3, NOW)).toBe(1);
    expect(countAutoSlots(edition, 10, NOW)).toBe(0);
    expect(countAutoSlots(edition, 0, NOW)).toBe(0);
  });
});

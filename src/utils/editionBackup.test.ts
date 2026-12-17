import {describe, expect, it, vi} from 'vitest';
import type {MagazinePage} from '../data/magazineEdition';
import {createBackupBlob, restoreFromBackupFile, summarizeData} from './editionBackup';
import {readAllDataForBackup, replaceAllData} from './magazineDb';

// Tidak ada tab lain pada pengujian; hindari membuka BroadcastChannel sungguhan
vi.mock('./syncChannel', () => ({
  notifyDataChanged: vi.fn(),
  subscribeDataChanged: vi.fn(() => () => undefined),
}));

const page = (id: string, extra: Record<string, unknown> = {}) =>
  ({
    id,
    layout: 'feature-story',
    title: id,
    pageNumber: 1,
    section: 'S',
    readTime: '1',
    subtitle: '',
    ...extra,
  }) as MagazinePage;

const PNG_BYTES = [137, 80, 78, 71, 1, 2, 3];
const png = () => new Blob([new Uint8Array(PNG_BYTES)], {type: 'image/png'});
const asFile = (body: unknown, name = 'cadangan.json') =>
  new File([typeof body === 'string' ? body : JSON.stringify(body)], name);
const backupDoc = (overrides: Record<string, unknown> = {}) => ({
  format: 'harmoni-hermina-backup',
  version: 1,
  pages: null,
  media: [],
  banners: [],
  ...overrides,
});

async function seed() {
  await replaceAllData({
    pages: [
      page('cover', {layout: 'cover'}),
      page('a', {imageMediaId: 'img-1700000000000-abc'}),
      page('ad1', {
        layout: 'advertisement',
        ad: {advertiser: 'X', ctaUrl: 'https://x.com', auto: true, startDate: '2026-01-01', endDate: '2026-12-31'},
      }),
    ],
    media: [
      {id: 'img-1700000000000-abc', blob: png(), name: 'a.png', mimeType: 'image/png', createdAt: '2026-01-01'},
    ],
    banners: [
      {id: 'b1', advertiser: 'PT A', linkUrl: 'https://a.com', imageAlt: '', imageBlob: png(), enabled: true, createdAt: '2026-01-01'},
      {id: 'b2', advertiser: 'PT B', linkUrl: '', imageAlt: '', imageUrl: 'https://img.example/x.jpg', enabled: false, createdAt: '2026-01-02'},
    ],
  });
  localStorage.setItem('hermina_ad_settings_v1', JSON.stringify({autoEvery: 3}));
}

describe('cadangan: ekspor lalu pulihkan', () => {
  it('mengembalikan halaman, media, banner, jadwal iklan, dan pengaturan', async () => {
    await seed();
    const summary = await summarizeData();
    expect(summary).toMatchObject({pages: 3, banners: 2, media: 2});

    const text = await (await createBackupBlob()).text();
    expect(() => JSON.parse(text)).not.toThrow();

    // Kosongkan data, lalu pulihkan dari cadangan
    await replaceAllData({pages: null, media: [], banners: []});
    localStorage.setItem('hermina_ad_settings_v1', JSON.stringify({autoEvery: 0}));
    const restored = await restoreFromBackupFile(asFile(text));
    expect(restored).toMatchObject({pages: 3, media: 1, banners: 2});

    const snap = await readAllDataForBackup();
    expect(snap.pages!.map((p) => p.id)).toEqual(['cover', 'a', 'ad1']);
    expect(Buffer.from(await snap.media[0].blob.arrayBuffer())).toEqual(Buffer.from(PNG_BYTES));
    expect(snap.media[0].blob.type).toBe('image/png');
    expect(snap.banners.find((b) => b.id === 'b1')?.imageBlob).toBeInstanceOf(Blob);
    expect(snap.banners.find((b) => b.id === 'b2')).toMatchObject({
      imageUrl: 'https://img.example/x.jpg',
      enabled: false,
    });
    expect(snap.pages!.find((p) => p.id === 'ad1')!.ad).toMatchObject({
      auto: true,
      startDate: '2026-01-01',
      endDate: '2026-12-31',
    });
    expect(JSON.parse(localStorage.getItem('hermina_ad_settings_v1')!)).toEqual({autoEvery: 3});
  });
});

describe('cadangan: masukan tidak tepercaya', () => {
  it.each([
    ['bukan JSON', '{{{', /bukan JSON/],
    ['format salah', {format: 'lain', version: 1}, /bukan berkas cadangan/],
    ['versi tidak didukung', {format: 'harmoni-hermina-backup', version: 99}, /tidak didukung/],
    ['media bertipe html', backupDoc({media: [{id: 'img-1-a', mimeType: 'text/html', data: 'PGI+aGk8L2I+'}]}), /Tipe media/],
    ['id media berbahaya', backupDoc({media: [{id: '../../x', mimeType: 'image/png', data: 'AAAA'}]}), /Id media/],
  ])('menolak: %s', async (_name, body, message) => {
    await expect(restoreFromBackupFile(asFile(body))).rejects.toThrow(message);
  });

  it('data yang ada tidak berubah bila pemulihan ditolak', async () => {
    await seed();
    await expect(restoreFromBackupFile(asFile('{{{'))).rejects.toThrow();
    expect((await readAllDataForBackup()).pages).toHaveLength(3);
  });

  it('membersihkan URL berbahaya, rujukan media yatim, dan halaman ganda', async () => {
    const doc = backupDoc({
      pages: [
        page('p1', {image: 'javascript:alert(1)', videoUrl: 'http://insecure/v.mp4', paragraphs: 'bukan array' as never, imageMediaId: 'tidak-ada'}),
        page('p2', {layout: 'advertisement', ad: {advertiser: 'Z', ctaUrl: 'javascript:alert(1)', startDate: '2026-12-31', endDate: '2026-01-01'}}),
        page('p1'),
      ],
      banners: [{id: 'bx', advertiser: 'Q', linkUrl: 'javascript:x', imageUrl: 'http://x/y.png', enabled: true, createdAt: ''}],
    });
    await restoreFromBackupFile(asFile(doc));
    const snap = await readAllDataForBackup();

    expect(snap.pages).toHaveLength(2);
    const p1 = snap.pages!.find((p) => p.id === 'p1')!;
    expect(p1.image).toBeUndefined();
    expect(p1.videoUrl).toBeUndefined();
    expect(p1.paragraphs).toBeUndefined();
    expect(p1.imageMediaId).toBeUndefined();
    const ad = snap.pages!.find((p) => p.id === 'p2')!.ad!;
    expect(ad.ctaUrl).toBeUndefined();
    expect(ad.startDate).toBeUndefined();
    expect(ad.endDate).toBeUndefined();
    expect(snap.banners[0].linkUrl).toBe('');
    expect(snap.banners[0].imageUrl).toBeUndefined();
  });
});

import {describe, expect, it} from 'vitest';
import type {MagazinePage} from '../data/magazineEdition';
import {
  deleteMediaBlobsFromDb,
  listMediaKeysFromDb,
  loadBannersFromDb,
  loadEditionPagesFromDb,
  loadMediaUrlsFromDb,
  replaceAllData,
  saveBannerToDb,
  saveEditionPagesToDb,
  saveMediaBlobToDb,
} from './magazineDb';

const page = (id: string, extra: Partial<MagazinePage> = {}) =>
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

/** Menulis nilai mentah ke penyimpanan halaman, melewati validasi, untuk mensimulasikan data rusak. */
async function putRawEdition(value: unknown): Promise<void> {
  // Pastikan database dan object store sudah dibuat oleh kode yang diuji
  await loadEditionPagesFromDb();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('hermina_arcamanik_magazine_db');
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('edition_pages', 'readwrite');
      tx.objectStore('edition_pages').put(value, 'active_edition_v1');
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}

describe('halaman edisi', () => {
  it('database kosong dibaca sebagai ok tanpa halaman, bukan error', async () => {
    expect(await loadEditionPagesFromDb()).toEqual({status: 'ok', pages: null});
  });

  it('menyimpan dan memuat halaman, serta membuang blob: URL basi', async () => {
    await saveEditionPagesToDb([
      page('a', {image: 'blob:http://x/1', videoUrl: 'blob:http://x/2'}),
      page('b', {image: 'https://ok.example/x.jpg'}),
    ]);
    const result = await loadEditionPagesFromDb();
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.pages).toHaveLength(2);
    expect(result.pages![0].image).toBeUndefined();
    expect(result.pages![0].videoUrl).toBeUndefined();
    expect(result.pages![1].image).toBe('https://ok.example/x.jpg');
  });

  it('menyaring entri rusak dan tetap memuat yang valid', async () => {
    await putRawEdition([page('a'), {id: '', layout: 'x', title: 1}, null, 'abc']);
    const result = await loadEditionPagesFromDb();
    expect(result).toMatchObject({status: 'ok'});
    if (result.status === 'ok') expect(result.pages!.map((p) => p.id)).toEqual(['a']);
  });

  it('data ada tetapi tidak satu pun valid dilaporkan sebagai error agar tidak tertimpa', async () => {
    await putRawEdition([{bad: true}, null]);
    expect(await loadEditionPagesFromDb()).toEqual({status: 'error'});
    await putRawEdition('bukan array');
    expect(await loadEditionPagesFromDb()).toEqual({status: 'error'});
  });
});

describe('media', () => {
  const blob = () => new Blob(['x'], {type: 'image/png'});

  it('memuat hanya media yang diminta dan melewati yang sudah punya URL', async () => {
    await saveMediaBlobToDb('img-1-a', blob(), 'a');
    await saveMediaBlobToDb('img-2-b', blob(), 'b');
    await saveMediaBlobToDb('vid-3-c', blob(), 'c');

    expect((await listMediaKeysFromDb()).sort()).toEqual(['img-1-a', 'img-2-b', 'vid-3-c']);
    expect(Object.keys((await loadMediaUrlsFromDb(['img-1-a', 'vid-3-c'])) ?? {}).sort()).toEqual([
      'img-1-a',
      'vid-3-c',
    ]);
    expect(
      Object.keys((await loadMediaUrlsFromDb(['img-1-a', 'img-2-b'], {'img-1-a': 'blob:x'})) ?? {}),
    ).toEqual(['img-2-b']);
    expect(await loadMediaUrlsFromDb([], {})).toEqual({});
    expect(await loadMediaUrlsFromDb(['tidak-ada'])).toEqual({});
  });

  it('menghapus media berdasarkan id', async () => {
    await saveMediaBlobToDb('img-1-a', blob(), 'a');
    await deleteMediaBlobsFromDb(['img-1-a']);
    expect(await listMediaKeysFromDb()).toEqual([]);
  });
});

describe('banner dan penggantian data', () => {
  it('menyimpan dan membaca banner', async () => {
    await saveBannerToDb({
      id: 'b1',
      advertiser: 'X',
      linkUrl: '',
      imageAlt: '',
      enabled: true,
      createdAt: '2026-01-01',
    });
    expect((await loadBannersFromDb()).map((b) => b.id)).toEqual(['b1']);
  });

  it('replaceAllData mengganti semuanya dalam satu transaksi', async () => {
    await saveEditionPagesToDb([page('lama')]);
    await saveMediaBlobToDb('img-1-a', new Blob(['x'], {type: 'image/png'}), 'a');
    await replaceAllData({pages: [page('baru')], media: [], banners: []});

    const result = await loadEditionPagesFromDb();
    if (result.status === 'ok') expect(result.pages!.map((p) => p.id)).toEqual(['baru']);
    expect(await listMediaKeysFromDb()).toEqual([]);
  });
});

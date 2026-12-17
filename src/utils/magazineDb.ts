import {MagazinePage, PAGE_LAYOUTS} from '../data/magazineEdition';

const DB_NAME = 'hermina_arcamanik_magazine_db';
const DB_VERSION = 2;
const STORE_PAGES = 'edition_pages';
const STORE_MEDIA = 'media_blobs';
const STORE_BANNERS = 'banner_ads';
const EDITION_KEY = 'active_edition_v1';
const OPEN_TIMEOUT_MS = 8000;

export interface StoredMediaRecord {
  id: string;
  blob: Blob;
  name: string;
  mimeType: string;
  createdAt: string;
}

/** Hasil membaca edisi. `error` berarti data tidak bisa dibaca, BUKAN bahwa data kosong. */
export type EditionLoadResult =
  | {status: 'ok'; pages: MagazinePage[] | null}
  | {status: 'error'};

function openMagazineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di peramban ini.'));
      return;
    }

    let settled = false;
    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      fn();
    };

    // Pembaruan versi bisa tertahan tanpa batas bila tab lain masih memegang koneksi lama
    const timer = window.setTimeout(
      () =>
        settle(() =>
          reject(
            new Error('Database sedang dipakai tab lain. Tutup tab lain lalu muat ulang halaman.'),
          ),
        ),
      OPEN_TIMEOUT_MS,
    );

    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PAGES)) {
        db.createObjectStore(STORE_PAGES);
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_BANNERS)) {
        db.createObjectStore(STORE_BANNERS, {keyPath: 'id'});
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      // Beri jalan bila tab lain meminta pembaruan versi
      db.onversionchange = () => db.close();
      if (settled) {
        db.close();
        return;
      }
      settle(() => resolve(db));
    };
    request.onerror = () =>
      settle(() => reject(request.error || new Error('Gagal membuka IndexedDB.')));
    request.onblocked = () => {
      // Menunggu tab lain menutup koneksi; batas waktu di atas yang menentukan gagal atau tidak
    };
  });
}

/**
 * Menjalankan satu transaksi. Promise selesai saat transaksi selesai (oncomplete) dan
 * ditolak saat error maupun abort (misalnya kuota penyimpanan penuh).
 */
async function runTx<T = undefined>(
  stores: string | string[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await openMagazineDb();
  return new Promise<T | undefined>((resolve, reject) => {
    let result: T | undefined;
    try {
      const tx = db.transaction(stores, mode);
      const request = work(tx);
      if (request) {
        request.onsuccess = () => {
          result = request.result;
        };
      }
      tx.oncomplete = () => {
        db.close();
        resolve(result);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Transaksi database gagal.'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error ?? new Error('Transaksi database dibatalkan.'));
      };
    } catch (error) {
      db.close();
      reject(error);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Halaman edisi
// ---------------------------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Memastikan entri halaman tersimpan layak dirender; mengembalikan null bila tidak valid. */
export function normalizeStoredPage(value: unknown): MagazinePage | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || !value.id) return null;
  if (typeof value.title !== 'string') return null;
  if (!(PAGE_LAYOUTS as readonly unknown[]).includes(value.layout)) return null;
  const page = value as unknown as MagazinePage;
  return {
    ...page,
    pageNumber: typeof value.pageNumber === 'number' ? value.pageNumber : 0,
    section: typeof value.section === 'string' ? value.section : '',
    readTime: typeof value.readTime === 'string' ? value.readTime : '',
    subtitle: typeof value.subtitle === 'string' ? value.subtitle : '',
  };
}

/** Membuang blob: URL basi agar tidak tersimpan; media dirujuk lewat id dan dipulihkan saat dimuat. */
function toStorablePage(page: MagazinePage): MagazinePage {
  const stored = {...page};
  if (stored.image?.startsWith('blob:')) delete stored.image;
  if (stored.videoUrl?.startsWith('blob:')) delete stored.videoUrl;
  return stored;
}

export async function saveEditionPagesToDb(pages: MagazinePage[]): Promise<void> {
  await runTx(STORE_PAGES, 'readwrite', (tx) => {
    tx.objectStore(STORE_PAGES).put(pages.map(toStorablePage), EDITION_KEY);
  });
}

export async function loadEditionPagesFromDb(): Promise<EditionLoadResult> {
  try {
    const raw = await runTx<unknown>(STORE_PAGES, 'readonly', (tx) =>
      tx.objectStore(STORE_PAGES).get(EDITION_KEY),
    );
    if (raw === undefined || raw === null) return {status: 'ok', pages: null};
    if (!Array.isArray(raw)) return {status: 'error'};

    const pages = raw
      .map(normalizeStoredPage)
      .filter((p): p is MagazinePage => p !== null);
    // Ada data tetapi tidak satu pun valid: jangan dianggap kosong agar tidak tertimpa
    if (raw.length > 0 && pages.length === 0) return {status: 'error'};
    return {status: 'ok', pages: pages.length > 0 ? pages : null};
  } catch {
    return {status: 'error'};
  }
}

// ---------------------------------------------------------------------------------------------
// Media
// ---------------------------------------------------------------------------------------------

export async function saveMediaBlobToDb(id: string, file: Blob, name: string): Promise<void> {
  const record: StoredMediaRecord = {
    id,
    blob: file,
    name,
    mimeType: file.type || 'application/octet-stream',
    createdAt: new Date().toISOString(),
  };
  await runTx(STORE_MEDIA, 'readwrite', (tx) => {
    tx.objectStore(STORE_MEDIA).put(record);
  });
}

/**
 * Memuat media yang dirujuk halaman saja (bukan seluruh isi database) dan membuat object URL
 * untuk id yang belum ada di `existing`. Mengembalikan hanya URL baru, atau null bila gagal
 * dibaca (berbeda dari `{}` yang berarti tidak ada yang perlu dimuat).
 */
export async function loadMediaUrlsFromDb(
  ids: string[],
  existing: Record<string, string> = {},
): Promise<Record<string, string> | null> {
  const missing = [...new Set(ids)].filter((id) => !existing[id]);
  if (missing.length === 0) return {};
  try {
    const records: (StoredMediaRecord | undefined)[] = [];
    await runTx(STORE_MEDIA, 'readonly', (tx) => {
      const store = tx.objectStore(STORE_MEDIA);
      missing.forEach((id) => {
        const req = store.get(id);
        req.onsuccess = () => {
          records.push(req.result as StoredMediaRecord | undefined);
        };
      });
    });
    const map: Record<string, string> = {};
    for (const rec of records) {
      if (rec?.id && rec?.blob instanceof Blob) {
        map[rec.id] = URL.createObjectURL(rec.blob);
      }
    }
    return map;
  } catch {
    return null;
  }
}

/** Daftar id media di database tanpa memuat isinya. */
export async function listMediaKeysFromDb(): Promise<string[]> {
  try {
    const keys = await runTx<IDBValidKey[]>(STORE_MEDIA, 'readonly', (tx) =>
      tx.objectStore(STORE_MEDIA).getAllKeys(),
    );
    return (keys ?? []).filter((k): k is string => typeof k === 'string');
  } catch {
    return [];
  }
}
export async function deleteMediaBlobsFromDb(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await runTx(STORE_MEDIA, 'readwrite', (tx) => {
      const store = tx.objectStore(STORE_MEDIA);
      ids.forEach((id) => store.delete(id));
    });
  } catch {
    // Pembersihan gagal tidak boleh menggagalkan penyimpanan; blob yatim akan dibersihkan pada simpan berikutnya.
  }
}

export async function clearEditionDb(): Promise<void> {
  await runTx([STORE_PAGES, STORE_MEDIA], 'readwrite', (tx) => {
    tx.objectStore(STORE_PAGES).clear();
    tx.objectStore(STORE_MEDIA).clear();
  });
}

// ---------------------------------------------------------------------------------------------
// Banner iklan
// ---------------------------------------------------------------------------------------------

/** Iklan banner yang tersimpan. Gambar berupa URL https atau Blob unggahan. */
export interface StoredBannerAd {
  id: string;
  advertiser: string;
  linkUrl: string;
  imageAlt: string;
  imageUrl?: string;
  imageBlob?: Blob;
  enabled: boolean;
  startDate?: string;
  endDate?: string;
  createdAt: string;
}

export function normalizeStoredBanner(value: unknown): StoredBannerAd | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || !value.id) return null;
  if (typeof value.advertiser !== 'string') return null;
  return {
    id: value.id,
    advertiser: value.advertiser,
    linkUrl: typeof value.linkUrl === 'string' ? value.linkUrl : '',
    imageAlt: typeof value.imageAlt === 'string' ? value.imageAlt : '',
    imageUrl: typeof value.imageUrl === 'string' ? value.imageUrl : undefined,
    imageBlob: value.imageBlob instanceof Blob ? value.imageBlob : undefined,
    enabled: value.enabled !== false,
    startDate: typeof value.startDate === 'string' ? value.startDate : undefined,
    endDate: typeof value.endDate === 'string' ? value.endDate : undefined,
    createdAt: typeof value.createdAt === 'string' ? value.createdAt : '',
  };
}

export async function loadBannersFromDb(): Promise<StoredBannerAd[]> {
  try {
    const raw = (await runTx<unknown[]>(STORE_BANNERS, 'readonly', (tx) =>
      tx.objectStore(STORE_BANNERS).getAll(),
    )) ?? [];
    return raw.map(normalizeStoredBanner).filter((b): b is StoredBannerAd => b !== null);
  } catch {
    return [];
  }
}

export async function saveBannerToDb(banner: StoredBannerAd): Promise<void> {
  await runTx(STORE_BANNERS, 'readwrite', (tx) => {
    tx.objectStore(STORE_BANNERS).put(banner);
  });
}

export async function deleteBannerFromDb(id: string): Promise<void> {
  await runTx(STORE_BANNERS, 'readwrite', (tx) => {
    tx.objectStore(STORE_BANNERS).delete(id);
  });
}

// ---------------------------------------------------------------------------------------------
// Cadangan: baca seluruh data dan ganti seluruh data secara atomik
// ---------------------------------------------------------------------------------------------

export interface FullDataSnapshot {
  pages: MagazinePage[] | null;
  media: StoredMediaRecord[];
  banners: StoredBannerAd[];
}

export async function readAllDataForBackup(): Promise<FullDataSnapshot> {
  let rawPages: unknown;
  let rawMedia: unknown[] = [];
  let rawBanners: unknown[] = [];
  await runTx([STORE_PAGES, STORE_MEDIA, STORE_BANNERS], 'readonly', (tx) => {
    const pagesReq = tx.objectStore(STORE_PAGES).get(EDITION_KEY);
    pagesReq.onsuccess = () => {
      rawPages = pagesReq.result;
    };
    const mediaReq = tx.objectStore(STORE_MEDIA).getAll();
    mediaReq.onsuccess = () => {
      rawMedia = mediaReq.result as unknown[];
    };
    const bannersReq = tx.objectStore(STORE_BANNERS).getAll();
    bannersReq.onsuccess = () => {
      rawBanners = bannersReq.result as unknown[];
    };
  });

  const pages = Array.isArray(rawPages)
    ? rawPages.map(normalizeStoredPage).filter((p): p is MagazinePage => p !== null)
    : [];
  return {
    pages: pages.length > 0 ? pages : null,
    media: rawMedia.filter(
      (m): m is StoredMediaRecord =>
        isRecord(m) && typeof m.id === 'string' && m.blob instanceof Blob,
    ),
    banners: rawBanners.map(normalizeStoredBanner).filter((b): b is StoredBannerAd => b !== null),
  };
}

/** Mengganti seluruh data dalam satu transaksi: berhasil seluruhnya atau tidak sama sekali. */
export async function replaceAllData(snapshot: FullDataSnapshot): Promise<void> {
  await runTx([STORE_PAGES, STORE_MEDIA, STORE_BANNERS], 'readwrite', (tx) => {
    const pagesStore = tx.objectStore(STORE_PAGES);
    const mediaStore = tx.objectStore(STORE_MEDIA);
    const bannersStore = tx.objectStore(STORE_BANNERS);
    pagesStore.clear();
    mediaStore.clear();
    bannersStore.clear();
    if (snapshot.pages) {
      pagesStore.put(snapshot.pages.map(toStorablePage), EDITION_KEY);
    }
    snapshot.media.forEach((m) => mediaStore.put(m));
    snapshot.banners.forEach((b) => bannersStore.put(b));
  });
}
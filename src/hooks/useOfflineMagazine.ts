import {useCallback, useEffect, useRef, useState} from 'react';
import {MAGAZINE_IMAGES, resolveBundledImage} from '../data/magazineEdition';
import {useOnlineStatus} from './useOnlineStatus';

/**
 * Status baca offline diturunkan dari cache precache Workbox, yang diisi service worker saat
 * aplikasi dipasang. Tidak ada cache terpisah lagi: sebelumnya gambar yang sama disimpan dua kali.
 * Hanya waktu verifikasi pertama yang disimpan, agar bisa ditampilkan di modal.
 */
const OFFLINE_META_KEY = 'hermina_arcamanik_offline_edition_v1';
const LEGACY_CACHE_NAME = 'hermina-arcamanik-magazine-v1';

// Path gambar hasil bundling (ber-hash di produksi), bukan kunci path sumber.
const BUNDLED_IMAGE_PATHS = MAGAZINE_IMAGES.map((key) => resolveBundledImage(key) as string);

interface OfflineMetaState {
  isDownloaded: boolean;
  downloadedAt: string | null;
  cachedAssetsCount: number;
  totalAssetsCount: number;
}

const EMPTY_META: OfflineMetaState = {
  isDownloaded: false,
  downloadedAt: null,
  cachedAssetsCount: 0,
  totalAssetsCount: BUNDLED_IMAGE_PATHS.length,
};

function readDownloadedAt(): string | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(OFFLINE_META_KEY) || 'null') as {
      downloadedAt?: unknown;
    } | null;
    return typeof parsed?.downloadedAt === 'string' ? parsed.downloadedAt : null;
  } catch {
    return null;
  }
}

function writeDownloadedAt(value: string | null): void {
  try {
    if (value) localStorage.setItem(OFFLINE_META_KEY, JSON.stringify({downloadedAt: value}));
    else localStorage.removeItem(OFFLINE_META_KEY);
  } catch {
    // Penyimpanan penuh atau diblokir: status tetap benar, hanya tanggalnya yang tidak tersimpan
  }
}

/** Menghitung gambar bawaan yang sudah ada di cache precache Workbox. */
async function countPrecachedImages(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  const names = (await caches.keys()).filter((name) => name.includes('precache'));
  const found = new Set<string>();
  for (const name of names) {
    const cache = await caches.open(name);
    for (const request of await cache.keys()) {
      found.add(new URL(request.url).pathname);
    }
  }
  return BUNDLED_IMAGE_PATHS.filter((path) => found.has(new URL(path, location.origin).pathname))
    .length;
}

async function readMeta(): Promise<OfflineMetaState> {
  const cached = await countPrecachedImages();
  const isDownloaded = cached === BUNDLED_IMAGE_PATHS.length && cached > 0;
  let downloadedAt = readDownloadedAt();
  if (isDownloaded && !downloadedAt) {
    downloadedAt = new Date().toISOString();
    writeDownloadedAt(downloadedAt);
  }
  return {
    isDownloaded,
    downloadedAt: isDownloaded ? downloadedAt : null,
    cachedAssetsCount: cached,
    totalAssetsCount: BUNDLED_IMAGE_PATHS.length,
  };
}

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

export function useOfflineMagazine() {
  const networkOnline = useOnlineStatus();
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [offlineMeta, setOfflineMeta] = useState<OfflineMetaState>(EMPTY_META);
  const [offlineNote, setOfflineNote] = useState('');
  const mountedRef = useRef(true);

  const isEffectivelyOffline = !networkOnline || simulatedOffline;

  useEffect(() => {
    mountedRef.current = true;
    // Singkirkan cache manual versi lama (gambar yang sama sudah ada di precache)
    if (typeof caches !== 'undefined') void caches.delete(LEGACY_CACHE_NAME).catch(() => false);
    readMeta()
      .then((meta) => {
        if (mountedRef.current) setOfflineMeta(meta);
      })
      .catch(() => undefined);
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** Meminta service worker memeriksa pembaruan, lalu memverifikasi isi cache offline. */
  const downloadForOffline = useCallback(async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadProgress(10);
    setOfflineNote('');
    try {
      if (!('serviceWorker' in navigator)) {
        setOfflineNote('Peramban ini tidak mendukung penyimpanan offline.');
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration) {
        setOfflineNote(
          'Penyimpanan offline hanya aktif pada versi terpasang (hasil build). Pada mode pengembangan fitur ini tidak tersedia.',
        );
        return;
      }
      await registration.update().catch(() => undefined);
      setDownloadProgress(40);

      // Pemasangan service worker berjalan di latar belakang; beri waktu beberapa detik
      let meta = await readMeta();
      for (let attempt = 0; attempt < 6 && !meta.isDownloaded; attempt++) {
        await wait(1000);
        setDownloadProgress(40 + (attempt + 1) * 10);
        meta = await readMeta();
      }
      if (mountedRef.current) setOfflineMeta(meta);
      if (!meta.isDownloaded) {
        setOfflineNote(
          'Aset belum selesai tersimpan. Pastikan perangkat terhubung ke internet, lalu coba lagi.',
        );
      }
    } finally {
      setDownloadProgress(100);
      if (mountedRef.current) setIsDownloading(false);
    }
  }, [isDownloading]);

  /** Menghapus cache aplikasi dan mencabut service worker. Terpasang ulang saat halaman dimuat ulang. */
  const clearOfflineCache = useCallback(async () => {
    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((r) => r.unregister()));
      }
      if (typeof caches !== 'undefined') {
        const names = await caches.keys();
        await Promise.all(names.map((name) => caches.delete(name)));
      }
      writeDownloadedAt(null);
      if (mountedRef.current) {
        setOfflineMeta(EMPTY_META);
        setDownloadProgress(0);
        setOfflineNote(
          'Data offline dihapus. Aplikasi akan terpasang ulang otomatis saat halaman dimuat ulang.',
        );
      }
    } catch {
      if (mountedRef.current) setOfflineNote('Gagal menghapus data offline.');
    }
  }, []);

  return {
    networkOnline,
    simulatedOffline,
    setSimulatedOffline,
    isEffectivelyOffline,
    isDownloading,
    downloadProgress,
    offlineMeta,
    offlineNote,
    downloadForOffline,
    clearOfflineCache,
  };
}

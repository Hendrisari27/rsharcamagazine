import {useCallback, useEffect, useRef, useState} from 'react';
import {AdSchedule, getScheduleStatus} from '../data/ads';
import {
  StoredBannerAd,
  deleteBannerFromDb,
  loadBannersFromDb,
  saveBannerToDb,
} from '../utils/magazineDb';
import {notifyDataChanged, subscribeDataChanged} from '../utils/syncChannel';

export interface BannerAd extends AdSchedule {
  id: string;
  advertiser: string;
  linkUrl: string;
  imageAlt: string;
  /** URL gambar siap pakai (https atau object URL dari unggahan). */
  imageSrc: string;
  hasUploadedImage: boolean;
  enabled: boolean;
  createdAt: string;
}

export interface BannerInput {
  id?: string;
  advertiser: string;
  linkUrl: string;
  imageAlt: string;
  imageUrl: string;
  imageFile: File | null;
  /** Saat mengedit tanpa mengganti gambar unggahan, pertahankan yang lama. */
  keepExistingBlob: boolean;
  enabled: boolean;
  startDate?: string;
  endDate?: string;
}

export function isBannerLive(banner: BannerAd, now: Date = new Date()): boolean {
  return banner.enabled && getScheduleStatus(banner, now) === 'active';
}

export function useBannerAds() {
  const [banners, setBanners] = useState<BannerAd[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // Salinan terbaru data tersimpan; operasi async membaca ini, bukan closure render yang bisa basi
  const storedRef = useRef<StoredBannerAd[]>([]);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  // Object URL per Blob, dipakai ulang agar gambar tidak dimuat ulang pada setiap perubahan
  const urlByBlobRef = useRef<Map<Blob, string>>(new Map());

  const runExclusive = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const result = queueRef.current.then(task, task);
    queueRef.current = result.catch(() => undefined);
    return result;
  }, []);

  const rebuild = useCallback((records: StoredBannerAd[]) => {
    storedRef.current = records;

    const nextUrls = new Map<Blob, string>();
    const list = [...records]
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map<BannerAd>((r) => {
        let imageSrc = r.imageUrl ?? '';
        if (r.imageBlob) {
          imageSrc =
            urlByBlobRef.current.get(r.imageBlob) ?? URL.createObjectURL(r.imageBlob);
          nextUrls.set(r.imageBlob, imageSrc);
        }
        return {
          id: r.id,
          advertiser: r.advertiser,
          linkUrl: r.linkUrl,
          imageAlt: r.imageAlt,
          imageSrc,
          hasUploadedImage: Boolean(r.imageBlob),
          enabled: r.enabled,
          startDate: r.startDate,
          endDate: r.endDate,
          createdAt: r.createdAt,
        };
      });

    // Cabut hanya URL milik gambar yang sudah tidak dipakai
    urlByBlobRef.current.forEach((url, blob) => {
      if (!nextUrls.has(blob)) URL.revokeObjectURL(url);
    });
    urlByBlobRef.current = nextUrls;
    setBanners(list);
  }, []);

  useEffect(() => {
    let active = true;
    const load = () =>
      runExclusive(async () => {
        const records = await loadBannersFromDb();
        if (!active) return;
        rebuild(records);
        setIsLoaded(true);
      });
    void load();
    // Tab lain mengubah banner: muat ulang
    const unsubscribe = subscribeDataChanged('banners', () => void load());
    return () => {
      active = false;
      unsubscribe();
      urlByBlobRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlByBlobRef.current = new Map();
    };
  }, [rebuild, runExclusive]);

  const saveBanner = useCallback(
    (input: BannerInput): Promise<void> =>
      runExclusive(async () => {
        const stored = storedRef.current;
        const existing = input.id ? stored.find((r) => r.id === input.id) : undefined;
        const record: StoredBannerAd = {
          id: input.id ?? `banner-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          advertiser: input.advertiser.trim(),
          linkUrl: input.linkUrl.trim(),
          imageAlt: input.imageAlt.trim(),
          enabled: input.enabled,
          startDate: input.startDate || undefined,
          endDate: input.endDate || undefined,
          createdAt: existing?.createdAt ?? new Date().toISOString(),
        };
        if (input.imageFile) {
          record.imageBlob = input.imageFile;
        } else if (input.keepExistingBlob && existing?.imageBlob) {
          record.imageBlob = existing.imageBlob;
        } else {
          record.imageUrl = input.imageUrl.trim();
        }
        await saveBannerToDb(record);
        notifyDataChanged('banners');
        rebuild(
          existing ? stored.map((r) => (r.id === record.id ? record : r)) : [...stored, record],
        );
      }),
    [runExclusive, rebuild],
  );

  const deleteBanner = useCallback(
    (id: string): Promise<void> =>
      runExclusive(async () => {
        await deleteBannerFromDb(id);
        notifyDataChanged('banners');
        rebuild(storedRef.current.filter((r) => r.id !== id));
      }),
    [runExclusive, rebuild],
  );

  const setBannerEnabled = useCallback(
    (id: string, enabled: boolean): Promise<void> =>
      runExclusive(async () => {
        const stored = storedRef.current;
        const target = stored.find((r) => r.id === id);
        if (!target) return;
        const next = {...target, enabled};
        await saveBannerToDb(next);
        notifyDataChanged('banners');
        rebuild(stored.map((r) => (r.id === id ? next : r)));
      }),
    [runExclusive, rebuild],
  );

  return {banners, isLoaded, saveBanner, deleteBanner, setBannerEnabled};
}

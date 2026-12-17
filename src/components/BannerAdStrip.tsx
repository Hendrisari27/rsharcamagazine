import React, {useEffect, useMemo, useState} from 'react';
import {BannerAd, isBannerLive} from '../hooks/useBannerAds';
import {sanitizeLinkUrl} from '../utils/urlSafety';

interface BannerAdStripProps {
  banners: BannerAd[];
  /**
   * Penghitung rotasi dari induk (bertambah tiap pergantian halaman). Strip dipasang ulang pada
   * tiap halaman, jadi giliran banner tidak boleh bergantung pada state lokal saja.
   */
  rotation: number;
  /** Id banner yang gambarnya gagal dimuat; disimpan di induk agar tidak dicoba ulang tiap halaman. */
  failedIds: ReadonlySet<string>;
  onImageFailed: (id: string) => void;
}

const ROTATE_MS = 8000;
// Gambar dengan rasio lebar/tinggi di atas ini dianggap banner lebar dan diisi penuh ke tepi halaman
const WIDE_RATIO = 2.2;
// Rasio gambar yang sudah diketahui, dibagi antar pemasangan agar tata letak tidak melompat
const ratioCache = new Map<string, number>();

/**
 * Banner iklan di dalam halaman majalah. Gambar mengisi seluruh lebar area halaman dan tinggi
 * menyesuaikan otomatis. Gambar non-lebar (misalnya potret) ditampilkan utuh di tengah dengan
 * tinggi dibatasi agar tidak menutupi halaman.
 */
export const BannerAdStrip: React.FC<BannerAdStripProps> = ({
  banners,
  rotation,
  failedIds,
  onImageFailed,
}) => {
  // Perbarui "sekarang" tiap menit agar jadwal tayang berlaku tanpa memuat ulang halaman
  const [now, setNow] = useState(() => new Date());
  const [ticks, setTicks] = useState(0);
  const [, bumpRatio] = useState(0);
  // Rotasi berhenti saat pembaca mengarahkan kursor atau memfokuskan banner (WCAG 2.2.2)
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const live = useMemo(
    () => banners.filter((b) => isBannerLive(b, now) && b.imageSrc && !failedIds.has(b.id)),
    [banners, now, failedIds],
  );

  useEffect(() => {
    if (live.length < 2 || isPaused || prefersReducedMotion) return;
    const timer = window.setInterval(() => setTicks((t) => t + 1), ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [live.length, isPaused, prefersReducedMotion]);

  if (live.length === 0) return null;

  const banner = live[(rotation + ticks) % live.length];
  const href = sanitizeLinkUrl(banner.linkUrl) || '';
  const ratio = ratioCache.get(banner.id);
  const isWide = ratio === undefined || ratio >= WIDE_RATIO;

  const image = (
    <img
      src={banner.imageSrc}
      alt={banner.imageAlt || `Iklan ${banner.advertiser}`}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onLoad={(e) => {
        const {naturalWidth, naturalHeight} = e.currentTarget;
        if (naturalWidth > 0 && naturalHeight > 0) {
          ratioCache.set(banner.id, naturalWidth / naturalHeight);
          bumpRatio((n) => n + 1);
        }
      }}
      onError={() => onImageFailed(banner.id)}
      className={
        isWide
          ? 'block h-auto w-full'
          : 'mx-auto block max-h-[26vh] w-auto max-w-full object-contain'
      }
    />
  );

  return (
    <aside
      aria-label={`Iklan dari ${banner.advertiser}`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className={`relative shrink-0 border-t border-stone-300 ${isWide ? '' : 'bg-stone-100 py-2'}`}
    >
      <span className="pointer-events-none absolute left-2 top-2 z-10 rounded bg-white/90 px-1.5 py-0.5 text-xs font-semibold uppercase tracking-widest text-stone-700 shadow-sm">
        Iklan
      </span>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className="block focus-visible:outline-2 focus-visible:outline-[#14532D]"
        >
          {image}
          <span className="sr-only">(membuka situs {banner.advertiser} di tab baru)</span>
        </a>
      ) : (
        image
      )}
    </aside>
  );
};

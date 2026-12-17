import {getScheduleStatus} from './ads';
import type {MagazinePage} from './magazineEdition';

const isAdPage = (p: MagazinePage) => p.layout === 'advertisement';

const isContentPage = (p: MagazinePage) =>
  p.layout !== 'cover' && p.layout !== 'toc' && p.layout !== 'back-cover' && !isAdPage(p);

/** Halaman iklan tayang bila aktif dan berada dalam jadwal. */
export function isAdPageLive(page: MagazinePage, now: Date = new Date()): boolean {
  return page.ad?.enabled !== false && getScheduleStatus(page.ad, now) === 'active';
}

/** Id halaman iklan beserta statusnya; berubah hanya bila ada iklan yang mulai/berhenti tayang. */
export function adLiveStateKey(pages: MagazinePage[], now: Date): string {
  return pages
    .filter(isAdPage)
    .map((p) => `${p.id}:${isAdPageLive(p, now) ? 1 : 0}`)
    .join('|');
}

/** Indeks (pada daftar `base`) setelah halaman mana sebuah iklan otomatis disisipkan. */
function findAutoSlotIndexes(base: MagazinePage[], autoEvery: number): number[] {
  const indexes: number[] = [];
  let contentCount = 0;
  base.forEach((page, i) => {
    if (!isContentPage(page)) return;
    contentCount += 1;
    const next = base[i + 1];
    if (contentCount % autoEvery === 0 && next && next.layout !== 'back-cover') {
      indexes.push(i);
    }
  });
  return indexes;
}

/** Jumlah slot sisip otomatis yang tersedia pada edisi ini (0 bila otomatis mati). */
export function countAutoSlots(
  allPages: MagazinePage[],
  autoEvery: number,
  now: Date = new Date(),
): number {
  if (autoEvery <= 0) return 0;
  const base = allPages.filter(
    (p) => !isAdPage(p) || (isAdPageLive(p, now) && !p.ad?.auto),
  );
  return findAutoSlotIndexes(base, autoEvery).length;
}

/**
 * Menyusun halaman untuk pembaca:
 * 1. halaman iklan nonaktif atau di luar jadwal disembunyikan;
 * 2. bila `autoEvery` > 0, iklan bertanda "otomatis" ditarik dari posisinya lalu disisipkan
 *    bergilir setelah setiap `autoEvery` halaman konten (tidak tepat sebelum sampul belakang).
 *    `rotationSeed` menggeser iklan pertama yang dipakai, supaya semua iklan mendapat giliran
 *    lintas kunjungan walau slot lebih sedikit daripada iklan;
 * 3. nomor halaman disusun ulang.
 * Bila `autoEvery` = 0, atau edisi terlalu pendek untuk memuat satu slot pun, iklan otomatis
 * tampil di posisi tersimpannya agar tidak hilang diam-diam.
 */
export function buildReaderPages(
  allPages: MagazinePage[],
  autoEvery: number,
  now: Date = new Date(),
  rotationSeed = 0,
): MagazinePage[] {
  const visible = allPages.filter((p) => !isAdPage(p) || isAdPageLive(p, now));

  let result = visible;
  if (autoEvery > 0) {
    const pool = visible.filter((p) => isAdPage(p) && p.ad?.auto);
    const base = visible.filter((p) => !(isAdPage(p) && p.ad?.auto));
    const slotIndexes = findAutoSlotIndexes(base, autoEvery);

    if (pool.length > 0 && slotIndexes.length > 0) {
      const insertAfter = new Set(slotIndexes);
      const start = ((rotationSeed % pool.length) + pool.length) % pool.length;
      const merged: MagazinePage[] = [];
      let slot = 0;
      base.forEach((page, i) => {
        merged.push(page);
        if (!insertAfter.has(i)) return;
        const ad = pool[(start + slot) % pool.length];
        // Id harus unik bila iklan yang sama dipakai lebih dari sekali
        merged.push(slot < pool.length ? ad : {...ad, id: `${ad.id}~${slot}`});
        slot += 1;
      });
      result = merged;
    }
  }

  return result.map((p, index) => (p.pageNumber === index + 1 ? p : {...p, pageNumber: index + 1}));
}

const SETTINGS_KEY = 'hermina_ad_settings_v1';
export const AD_SETTINGS_STORAGE_KEY = SETTINGS_KEY;
export const MAX_AUTO_EVERY = 10;

export interface AdSettings {
  /** 0 = sisip otomatis mati. */
  autoEvery: number;
}

export function readAdSettings(): AdSettings {
  try {
    const parsed = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as Partial<AdSettings>;
    const n = Number(parsed.autoEvery);
    return {autoEvery: Number.isInteger(n) && n >= 0 && n <= MAX_AUTO_EVERY ? n : 0};
  } catch {
    return {autoEvery: 0};
  }
}

export function writeAdSettings(settings: AdSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

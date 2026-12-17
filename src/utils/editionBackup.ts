import {validateSchedule} from '../data/ads';
import {MAX_AUTO_EVERY, readAdSettings, writeAdSettings} from '../data/adScheduling';
import type {MagazinePage} from '../data/magazineEdition';
import {
  FullDataSnapshot,
  StoredBannerAd,
  StoredMediaRecord,
  normalizeStoredBanner,
  normalizeStoredPage,
  readAllDataForBackup,
  replaceAllData,
} from './magazineDb';
import {notifyDataChanged} from './syncChannel';
import {sanitizeLinkUrl, sanitizeMediaUrl, validateMediaBlobInfo} from './urlSafety';

/**
 * Cadangan edisi: satu berkas JSON berisi halaman, media (base64), banner, dan pengaturan iklan.
 * Berkas cadangan diperlakukan sebagai masukan tak tepercaya saat dipulihkan.
 */
const BACKUP_FORMAT = 'harmoni-hermina-backup';
const BACKUP_VERSION = 1;
const MAX_BACKUP_FILE_BYTES = 600 * 1024 * 1024;
const MAX_ITEMS = 500;
const ID_PATTERN = /^[A-Za-z0-9_~-]{1,100}$/;

// ---------------------------------------------------------------------------------------------
// Ekspor
// ---------------------------------------------------------------------------------------------

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca media.'));
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.readAsDataURL(blob);
  });
}

export interface BackupSummary {
  pages: number;
  media: number;
  banners: number;
  mediaBytes: number;
}

/** Ringkasan isi yang akan dicadangkan, dipakai untuk menampilkan ukuran sebelum ekspor. */
export async function summarizeData(): Promise<BackupSummary> {
  const snap = await readAllDataForBackup();
  const bannerBlobs = snap.banners.filter((b) => b.imageBlob);
  return {
    pages: snap.pages?.length ?? 0,
    media: snap.media.length + bannerBlobs.length,
    banners: snap.banners.length,
    mediaBytes:
      snap.media.reduce((sum, m) => sum + m.blob.size, 0) +
      bannerBlobs.reduce((sum, b) => sum + (b.imageBlob?.size ?? 0), 0),
  };
}

export async function createBackupBlob(): Promise<Blob> {
  const snap = await readAllDataForBackup();
  const parts: string[] = [];
  parts.push(
    `{"format":${JSON.stringify(BACKUP_FORMAT)},"version":${BACKUP_VERSION},` +
      `"exportedAt":${JSON.stringify(new Date().toISOString())},` +
      `"pages":${JSON.stringify(snap.pages)},` +
      `"adSettings":${JSON.stringify(readAdSettings())},"media":[`,
  );

  for (let i = 0; i < snap.media.length; i++) {
    const m = snap.media[i];
    const data = await blobToBase64(m.blob);
    parts.push(
      `${i > 0 ? ',' : ''}{"id":${JSON.stringify(m.id)},"name":${JSON.stringify(m.name)},` +
        `"mimeType":${JSON.stringify(m.mimeType || m.blob.type)},` +
        `"createdAt":${JSON.stringify(m.createdAt)},"data":"`,
      data,
      '"}',
    );
  }

  parts.push('],"banners":[');
  for (let i = 0; i < snap.banners.length; i++) {
    const {imageBlob, ...rest} = snap.banners[i];
    const extra = imageBlob
      ? `,"imageMimeType":${JSON.stringify(imageBlob.type)},"imageData":"`
      : '';
    parts.push(`${i > 0 ? ',' : ''}${JSON.stringify(rest).slice(0, -1)}${extra}`);
    if (imageBlob) parts.push(await blobToBase64(imageBlob), '"');
    parts.push('}');
  }
  parts.push(']}');
  return new Blob(parts, {type: 'application/json'});
}

export function backupFileName(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `harmoni-hermina-cadangan-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

// ---------------------------------------------------------------------------------------------
// Pemulihan
// ---------------------------------------------------------------------------------------------

export class BackupError extends Error {}

function base64ToBlob(data: unknown, mimeType: unknown): Blob {
  if (typeof data !== 'string' || typeof mimeType !== 'string') {
    throw new BackupError('Data media pada cadangan tidak lengkap.');
  }
  const approxSize = Math.floor((data.length * 3) / 4);
  const infoError = validateMediaBlobInfo(mimeType, approxSize);
  if (infoError) throw new BackupError(infoError);

  let binary: string;
  try {
    binary = atob(data);
  } catch {
    throw new BackupError('Data media pada cadangan rusak.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], {type: mimeType});
}

function asStringArray(value: unknown): string[] | undefined {
  return Array.isArray(value) && value.every((v) => typeof v === 'string')
    ? (value as string[])
    : undefined;
}

function asObjectArray<T>(value: unknown): T[] | undefined {
  return Array.isArray(value) && value.every((v) => typeof v === 'object' && v !== null)
    ? (value as T[])
    : undefined;
}

/** Membersihkan halaman dari cadangan: struktur, URL, dan rujukan media. */
function sanitizeImportedPage(page: MagazinePage, mediaIds: Set<string>): MagazinePage {
  const clean: MagazinePage = {...page};

  const image = sanitizeMediaUrl(page.image);
  clean.image = image && !image.startsWith('blob:') ? image : undefined;
  const video = sanitizeMediaUrl(page.videoUrl);
  clean.videoUrl = video && !video.startsWith('blob:') ? video : undefined;

  clean.imageMediaId =
    typeof page.imageMediaId === 'string' && mediaIds.has(page.imageMediaId)
      ? page.imageMediaId
      : undefined;
  clean.videoMediaId =
    typeof page.videoMediaId === 'string' && mediaIds.has(page.videoMediaId)
      ? page.videoMediaId
      : undefined;

  clean.paragraphs = asStringArray(page.paragraphs);
  clean.highlights = asObjectArray(page.highlights);
  clean.recipes = asObjectArray(page.recipes);
  clean.milestones = asObjectArray(page.milestones);
  clean.services = asObjectArray(page.services);

  if (page.ad && typeof page.ad === 'object') {
    const ctaUrl = sanitizeLinkUrl(page.ad.ctaUrl);
    const scheduleOk = !validateSchedule({startDate: page.ad.startDate, endDate: page.ad.endDate});
    clean.ad = {
      advertiser: typeof page.ad.advertiser === 'string' ? page.ad.advertiser : 'Mitra Iklan',
      enabled: page.ad.enabled !== false,
      auto: page.ad.auto === true,
      ctaLabel: typeof page.ad.ctaLabel === 'string' ? page.ad.ctaLabel : undefined,
      ctaUrl: ctaUrl || undefined,
      startDate: scheduleOk && typeof page.ad.startDate === 'string' ? page.ad.startDate : undefined,
      endDate: scheduleOk && typeof page.ad.endDate === 'string' ? page.ad.endDate : undefined,
    };
  } else {
    clean.ad = undefined;
  }
  return clean;
}

function parseBackup(text: string): FullDataSnapshot & {autoEvery: number} {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('Berkas bukan JSON yang valid.');
  }
  if (typeof raw !== 'object' || raw === null) throw new BackupError('Format cadangan tidak dikenal.');
  const doc = raw as Record<string, unknown>;
  if (doc.format !== BACKUP_FORMAT) throw new BackupError('Ini bukan berkas cadangan Harmoni Hermina.');
  if (doc.version !== BACKUP_VERSION) {
    throw new BackupError(`Versi cadangan ${String(doc.version)} tidak didukung.`);
  }

  // Media
  const rawMedia = Array.isArray(doc.media) ? doc.media : [];
  if (rawMedia.length > MAX_ITEMS) throw new BackupError('Jumlah media pada cadangan terlalu banyak.');
  const media: StoredMediaRecord[] = rawMedia.map((m) => {
    const item = (m ?? {}) as Record<string, unknown>;
    if (typeof item.id !== 'string' || !ID_PATTERN.test(item.id)) {
      throw new BackupError('Id media pada cadangan tidak valid.');
    }
    return {
      id: item.id,
      blob: base64ToBlob(item.data, item.mimeType),
      name: typeof item.name === 'string' ? item.name.slice(0, 200) : item.id,
      mimeType: String(item.mimeType),
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    };
  });
  const mediaIds = new Set(media.map((m) => m.id));

  // Halaman
  let pages: MagazinePage[] | null = null;
  if (doc.pages !== null && doc.pages !== undefined) {
    if (!Array.isArray(doc.pages)) throw new BackupError('Data halaman pada cadangan tidak valid.');
    if (doc.pages.length > MAX_ITEMS) throw new BackupError('Jumlah halaman pada cadangan terlalu banyak.');
    const normalized = doc.pages
      .map(normalizeStoredPage)
      .filter((p): p is MagazinePage => p !== null);
    if (doc.pages.length > 0 && normalized.length === 0) {
      throw new BackupError('Tidak ada halaman valid pada cadangan.');
    }
    const ids = new Set<string>();
    pages = normalized
      .filter((p) => (ids.has(p.id) ? false : (ids.add(p.id), true)))
      .map((p, i) => ({...sanitizeImportedPage(p, mediaIds), pageNumber: i + 1}));
    if (pages.length === 0) pages = null;
  }

  // Banner
  const rawBanners = Array.isArray(doc.banners) ? doc.banners : [];
  if (rawBanners.length > MAX_ITEMS) throw new BackupError('Jumlah banner pada cadangan terlalu banyak.');
  const banners: StoredBannerAd[] = [];
  for (const b of rawBanners) {
    const base = normalizeStoredBanner(b);
    if (!base || !ID_PATTERN.test(base.id)) continue;
    const item = b as Record<string, unknown>;
    const scheduleOk = !validateSchedule({startDate: base.startDate, endDate: base.endDate});
    const imageUrl = sanitizeLinkUrl(base.imageUrl);
    banners.push({
      ...base,
      linkUrl: sanitizeLinkUrl(base.linkUrl) || '',
      imageUrl: imageUrl || undefined,
      imageBlob:
        typeof item.imageData === 'string'
          ? base64ToBlob(item.imageData, item.imageMimeType)
          : undefined,
      startDate: scheduleOk ? base.startDate : undefined,
      endDate: scheduleOk ? base.endDate : undefined,
    });
  }

  const autoRaw = Number((doc.adSettings as {autoEvery?: unknown} | undefined)?.autoEvery);
  const autoEvery =
    Number.isInteger(autoRaw) && autoRaw >= 0 && autoRaw <= MAX_AUTO_EVERY ? autoRaw : 0;

  return {pages, media, banners, autoEvery};
}

/** Memulihkan seluruh data dari berkas cadangan. Mengganti data yang ada secara atomik. */
export async function restoreFromBackupFile(file: File): Promise<BackupSummary> {
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    throw new BackupError('Berkas cadangan terlalu besar (maksimum 600 MB).');
  }
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new BackupError('Berkas tidak dapat dibaca. Mungkin terlalu besar untuk perangkat ini.');
  }

  const {autoEvery, ...snapshot} = parseBackup(text);
  await replaceAllData(snapshot);
  writeAdSettings({autoEvery});
  notifyDataChanged('edition');
  notifyDataChanged('banners');

  return {
    pages: snapshot.pages?.length ?? 0,
    media: snapshot.media.length,
    banners: snapshot.banners.length,
    mediaBytes: snapshot.media.reduce((sum, m) => sum + m.blob.size, 0),
  };
}

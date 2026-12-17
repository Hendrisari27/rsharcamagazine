export interface StorageInfo {
  /** null bila peramban tidak mendukung pemeriksaan. */
  persisted: boolean | null;
  usage?: number;
  quota?: number;
}

/**
 * Meminta peramban menjaga data situs agar tidak dihapus saat penyimpanan menipis.
 * Peramban bebas menolak (Chrome memutuskan berdasar tingkat keterlibatan pengguna).
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function getStorageInfo(): Promise<StorageInfo> {
  const info: StorageInfo = {persisted: null};
  try {
    if (navigator.storage?.persisted) info.persisted = await navigator.storage.persisted();
    if (navigator.storage?.estimate) {
      const estimate = await navigator.storage.estimate();
      info.usage = estimate.usage;
      info.quota = estimate.quota;
    }
  } catch {
    // Dukungan terbatas pada sebagian peramban
  }
  return info;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

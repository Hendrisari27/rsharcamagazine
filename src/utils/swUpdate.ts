import {registerSW} from 'virtual:pwa-register';

/**
 * Pendaftaran service worker dengan pembaruan "tanya dulu": versi baru menunggu sampai pengguna
 * memilih memuat ulang, sehingga bacaan atau isian di panel pengelola tidak terputus.
 */
export type UpdateStatus = 'idle' | 'update-available' | 'offline-ready';

let status: UpdateStatus = 'idle';
let applyUpdate: ((reloadPage?: boolean) => Promise<void>) | undefined;
const listeners = new Set<(s: UpdateStatus) => void>();

function setStatus(next: UpdateStatus): void {
  status = next;
  listeners.forEach((cb) => cb(status));
}

export function initServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  applyUpdate = registerSW({
    immediate: true,
    onNeedRefresh() {
      setStatus('update-available');
    },
    onOfflineReady() {
      setStatus('offline-ready');
    },
  });
}

export function getUpdateStatus(): UpdateStatus {
  return status;
}

export function subscribeUpdateStatus(callback: (s: UpdateStatus) => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

/** Mengaktifkan versi baru dan memuat ulang halaman. */
export function reloadForUpdate(): void {
  void applyUpdate?.(true);
}

export function dismissUpdateNotice(): void {
  setStatus('idle');
}

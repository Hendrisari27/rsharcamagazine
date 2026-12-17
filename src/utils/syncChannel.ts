/**
 * Pemberitahuan antar tab: saat satu tab mengubah data, tab lain memuat ulang dari IndexedDB.
 * BroadcastChannel tidak mengirim pesan ke objek pengirimnya sendiri, jadi tab yang menyimpan
 * tidak memicu pemuatan ulang untuk dirinya.
 */
export type SyncKind = 'edition' | 'banners';

const CHANNEL_NAME = 'hermina-arcamanik-sync';

let channel: BroadcastChannel | null | undefined;
const listeners = new Map<SyncKind, Set<() => void>>();

function getChannel(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  if (typeof BroadcastChannel === 'undefined') {
    channel = null;
    return channel;
  }
  channel = new BroadcastChannel(CHANNEL_NAME);
  channel.onmessage = (event: MessageEvent<unknown>) => {
    const kind = (event.data as {kind?: SyncKind} | null)?.kind;
    if (kind) listeners.get(kind)?.forEach((cb) => cb());
  };
  return channel;
}

export function notifyDataChanged(kind: SyncKind): void {
  try {
    getChannel()?.postMessage({kind});
  } catch {
    // Tab lain tidak terjangkau; data tetap tersimpan
  }
}

/** Mendaftar untuk perubahan dari tab lain. Mengembalikan fungsi berhenti berlangganan. */
export function subscribeDataChanged(kind: SyncKind, callback: () => void): () => void {
  getChannel();
  let set = listeners.get(kind);
  if (!set) {
    set = new Set();
    listeners.set(kind, set);
  }
  set.add(callback);
  return () => {
    set?.delete(callback);
  };
}

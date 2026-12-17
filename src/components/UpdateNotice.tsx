import React, {useEffect, useState} from 'react';
import {
  UpdateStatus,
  dismissUpdateNotice,
  getUpdateStatus,
  reloadForUpdate,
  subscribeUpdateStatus,
} from '../utils/swUpdate';

/** Pemberitahuan kecil saat versi baru tersedia atau aplikasi siap dipakai offline. */
export const UpdateNotice: React.FC = () => {
  const [status, setStatus] = useState<UpdateStatus>(() => getUpdateStatus());

  useEffect(() => subscribeUpdateStatus(setStatus), []);

  // Pemberitahuan "siap offline" hilang sendiri; ajakan memperbarui menunggu pilihan pengguna
  useEffect(() => {
    if (status !== 'offline-ready') return;
    const timer = window.setTimeout(dismissUpdateNotice, 6000);
    return () => window.clearTimeout(timer);
  }, [status]);

  if (status === 'idle') return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-3 left-3 z-[60] max-w-xs rounded-lg border border-stone-300 bg-white p-3 text-xs text-stone-800 shadow-lg"
    >
      {status === 'update-available' ? (
        <>
          <p className="font-semibold">Versi baru tersedia.</p>
          <p className="mt-0.5 text-stone-600">
            Muat ulang untuk memakainya. Isian yang belum disimpan akan hilang.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={reloadForUpdate}
              className="rounded-md bg-[#14532D] px-3 py-1.5 font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] cursor-pointer"
            >
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={dismissUpdateNotice}
              className="rounded-md border border-stone-300 px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              Nanti
            </button>
          </div>
        </>
      ) : (
        <p className="font-semibold">Aplikasi siap dipakai tanpa internet.</p>
      )}
    </div>
  );
};

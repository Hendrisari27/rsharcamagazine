import React, {useCallback, useRef, useState} from 'react';
import {useDialogA11y} from '../hooks/useDialogA11y';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Aksi merusak (hapus/reset): tombol konfirmasi berwarna merah. */
  danger?: boolean;
}

interface ConfirmDialogProps extends ConfirmOptions {
  onResolve: (confirmed: boolean) => void;
}

const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  title,
  message,
  confirmLabel = 'Ya, Lanjutkan',
  cancelLabel = 'Batal',
  danger = false,
  onResolve,
}) => {
  const dialogRef = useDialogA11y(true, () => onResolve(false));
  const titleId = 'confirm-dialog-title';
  const messageId = 'confirm-dialog-message';

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onResolve(false);
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        className="w-full max-w-sm rounded-xl border border-stone-200 bg-[#FBF9F5] p-5 shadow-2xl outline-none"
      >
        <h2 id={titleId} className="font-editorial text-lg font-semibold text-stone-900">
          {title}
        </h2>
        <p id={messageId} className="mt-2 text-sm leading-relaxed text-stone-700">
          {message}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          {/* Batal berada pertama agar menjadi fokus awal: aksi merusak tidak terpicu tak sengaja */}
          <button
            type="button"
            onClick={() => onResolve(false)}
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => onResolve(true)}
            className={`rounded-lg px-4 py-2 text-xs font-semibold text-white cursor-pointer ${
              danger ? 'bg-red-700 hover:bg-red-800' : 'bg-[#14532D] hover:bg-[#0F3F22]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Pengganti `window.confirm` yang bergaya dan aksesibel.
 *
 *   const {confirm, confirmDialog} = useConfirm();
 *   if (await confirm({title: 'Hapus?', message: '...', danger: true})) { ... }
 *   return <>{...}{confirmDialog}</>;
 *
 * `confirmDialog` harus dirender di dalam komponen pemakai (bukan di tempat lain) agar konten
 * di belakangnya, termasuk dialog induk, otomatis dinonaktifkan selama konfirmasi terbuka.
 */
export function useConfirm() {
  const [pending, setPending] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    // Permintaan baru saat yang lama masih terbuka dianggap membatalkan yang lama
    resolverRef.current?.(false);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setPending(options);
    });
  }, []);

  const handleResolve = useCallback((confirmed: boolean) => {
    resolverRef.current?.(confirmed);
    resolverRef.current = null;
    setPending(null);
  }, []);

  const confirmDialog = pending ? <ConfirmDialog {...pending} onResolve={handleResolve} /> : null;

  return {confirm, confirmDialog};
}

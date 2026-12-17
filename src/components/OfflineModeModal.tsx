import React from 'react';
import {CheckCircle2, CloudDownload, Trash2, Wifi, WifiOff, X} from 'lucide-react';
import {useDialogA11y} from '../hooks/useDialogA11y';
import {useConfirm} from './ConfirmDialog';
import {PWAInstallButton} from './PWAInstallButton';

interface OfflineModeModalProps {
  isOpen: boolean;
  totalPages: number;
  onClose: () => void;
  networkOnline: boolean;
  simulatedOffline: boolean;
  onToggleSimulatedOffline: (val: boolean) => void;
  isDownloading: boolean;
  downloadProgress: number;
  offlineMeta: {
    isDownloaded: boolean;
    downloadedAt: string | null;
    cachedAssetsCount: number;
    totalAssetsCount: number;
  };
  onDownloadOffline: () => void;
  onClearOffline: () => void;
  /** Pesan hasil aksi terakhir (mis. aset belum selesai tersimpan). */
  note?: string;
}

export const OfflineModeModal: React.FC<OfflineModeModalProps> = ({
  isOpen,
  totalPages,
  onClose,
  networkOnline,
  simulatedOffline,
  onToggleSimulatedOffline,
  isDownloading,
  downloadProgress,
  offlineMeta,
  onDownloadOffline,
  onClearOffline,
  note,
}) => {
  const dialogRef = useDialogA11y(isOpen, onClose);
  const {confirm, confirmDialog} = useConfirm();

  if (!isOpen) return null;

  const isOfflineActive = !networkOnline || simulatedOffline;
  const formattedDownloadDate = offlineMeta.downloadedAt
    ? new Date(offlineMeta.downloadedAt).toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-lg rounded-xl border border-stone-200 bg-[#FBF9F5] p-6 shadow-2xl outline-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby="offline-modal-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
          <div>
            <h2
              id="offline-modal-title"
              className="font-editorial text-2xl font-semibold text-stone-900"
            >
              Mode Baca Offline
            </h2>
            <p className="mt-1 text-xs text-stone-600">
              Simpan seluruh halaman &amp; foto Harmoni Hermina agar tetap terbuka tanpa internet.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan mode offline"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200/70 hover:text-stone-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Connectivity Status */}
        <div className="mt-5 flex items-center justify-between gap-4 rounded-lg border border-stone-200 bg-white p-4">
          <div className="flex items-center gap-3">
            {isOfflineActive ? (
              <WifiOff className="h-5 w-5 text-amber-700 shrink-0" aria-hidden="true" />
            ) : (
              <Wifi className="h-5 w-5 text-[#14532D] shrink-0" aria-hidden="true" />
            )}
            <div>
              <div className="text-sm font-semibold text-stone-900">
                {isOfflineActive ? 'Mode Offline Aktif' : 'Terhubung ke Jaringan'}
              </div>
              <div className="text-xs text-stone-500">
                {!networkOnline
                  ? 'Perangkat sedang tidak memiliki koneksi internet — membaca dari arsip lokal.'
                  : simulatedOffline
                    ? 'Pratinjau offline diaktifkan untuk menguji pembacaan tanpa jaringan.'
                    : 'Jaringan tersedia untuk mengunduh pembaruan edisi.'}
              </div>
            </div>
          </div>
        </div>

        {/* Offline Edition Storage Card */}
        <div className="mt-4 rounded-lg border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-stone-900">
                Arsip Edisi 04 · RS Hermina Arcamanik
              </div>
              <div className="mt-0.5 text-xs text-stone-600 tabular-nums">
                {offlineMeta.isDownloaded
                  ? `Tersimpan: ${totalPages} Halaman & ${offlineMeta.cachedAssetsCount}/${offlineMeta.totalAssetsCount} Foto Editorial`
                  : 'Belum tersimpan lengkap di penyimpanan offline perangkat'}
              </div>
            </div>
            {offlineMeta.isDownloaded && (
              <CheckCircle2 className="h-5 w-5 text-[#14532D] shrink-0" aria-hidden="true" />
            )}
          </div>

          {isDownloading && (
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs text-stone-600 mb-1 tabular-nums">
                <span>Memeriksa aset offline...</span>
                <span>{downloadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200">
                <div
                  className="h-full bg-[#14532D] transition-all duration-200"
                  style={{width: `${downloadProgress}%`}}
                />
              </div>
            </div>
          )}

          {formattedDownloadDate && !isDownloading && (
            <p className="mt-2 text-xs text-stone-600 tabular-nums">
              Terakhir disinkronkan: {formattedDownloadDate}
            </p>
          )}

          {note && (
            <p role="status" className="mt-3 text-xs text-stone-700">
              {note}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isDownloading}
              onClick={onDownloadOffline}
              className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <CloudDownload className="h-4 w-4" aria-hidden="true" />
              <span>
                {isDownloading
                  ? 'Mengunduh...'
                  : offlineMeta.isDownloaded
                    ? 'Perbarui Arsip Offline'
                    : 'Unduh Edisi Offline'}
              </span>
            </button>

            {offlineMeta.isDownloaded && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirm({
                    title: 'Hapus data offline?',
                    message:
                      'Cache aplikasi di perangkat ini akan dihapus. Majalah baru bisa dibaca offline lagi setelah aplikasi dimuat ulang dan terpasang kembali.',
                    confirmLabel: 'Hapus',
                    danger: true,
                  });
                  if (ok) onClearOffline();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hapus Cache</span>
              </button>
            )}

            <PWAInstallButton />
          </div>
        </div>

        {/* Simulated Offline Preview Toggle */}
        <div className="mt-4 flex items-center justify-between gap-4 border-t border-stone-200 pt-4">
          <div>
            <div className="text-xs font-semibold text-stone-900">
              Uji Tampilan Mode Offline
            </div>
            <p className="text-xs text-stone-500">
              Aktifkan untuk melihat pengalaman pembacaan saat perangkat tanpa sinyal.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="Simulasikan mode offline"
            aria-checked={simulatedOffline}
            onClick={() => onToggleSimulatedOffline(!simulatedOffline)}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              simulatedOffline ? 'bg-[#14532D]' : 'bg-stone-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                simulatedOffline ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
};

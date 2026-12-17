import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Download, HardDrive, Upload} from 'lucide-react';
import {useConfirm} from './ConfirmDialog';
import {
  BackupError,
  BackupSummary,
  backupFileName,
  createBackupBlob,
  restoreFromBackupFile,
  summarizeData,
} from '../utils/editionBackup';
import {
  StorageInfo,
  formatBytes,
  getStorageInfo,
  requestPersistentStorage,
} from '../utils/storageInfo';

const LARGE_BACKUP_BYTES = 150 * 1024 * 1024;

/** Cadangan edisi (ekspor/impor) dan status penyimpanan peramban. */
export const BackupPanel: React.FC = () => {
  const {confirm, confirmDialog} = useConfirm();
  const [summary, setSummary] = useState<BackupSummary | null>(null);
  const [storage, setStorage] = useState<StorageInfo>({persisted: null});
  const [busy, setBusy] = useState<'export' | 'import' | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSummary(await summarizeData());
    } catch {
      setSummary(null);
    }
    setStorage(await getStorageInfo());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleExport = async () => {
    setMessage('');
    setError('');
    if (summary && summary.mediaBytes > LARGE_BACKUP_BYTES) {
      const ok = await confirm({
        title: 'Cadangan berukuran besar',
        message: `Media berukuran ${formatBytes(summary.mediaBytes)}. Cadangan akan besar dan butuh waktu serta memori.`,
        confirmLabel: 'Lanjutkan',
      });
      if (!ok) return;
    }    setBusy('export');
    try {
      const blob = await createBackupBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = backupFileName();
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMessage(`Cadangan diunduh (${formatBytes(blob.size)}).`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal membuat cadangan. Coba lagi atau kurangi media.',
      );
    } finally {
      setBusy(null);
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMessage('');
    setError('');

    const ok = await confirm({
      title: 'Pulihkan dari cadangan?',
      message: `Seluruh halaman, media, banner, dan pengaturan iklan yang ada sekarang akan DIGANTI dengan isi "${file.name}". Sebaiknya unduh cadangan terbaru dulu.`,
      confirmLabel: 'Pulihkan',
      danger: true,
    });
    if (!ok) return;
    setBusy('import');
    try {
      const restored = await restoreFromBackupFile(file);
      setMessage(
        `Pemulihan berhasil: ${restored.pages} halaman, ${restored.media} media, ${restored.banners} banner. Memuat ulang…`,
      );
      window.setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      setError(
        err instanceof BackupError
          ? err.message
          : 'Pemulihan gagal. Data yang ada tidak diubah.',
      );
      setBusy(null);
    }
  };

  const handlePersist = async () => {
    await requestPersistentStorage();
    setStorage(await getStorageInfo());
  };

  return (
    <section
      aria-label="Cadangan dan penyimpanan"
      className="space-y-4 rounded-lg border border-stone-200 bg-white p-4"
    >
      <div>
        <h2 className="text-sm font-semibold text-stone-900">Cadangan Edisi</h2>
        <p className="text-xs text-stone-600">
          Semua konten pengelola hanya tersimpan di peramban ini. Unduh cadangan secara berkala
          agar konten tidak hilang bila data peramban terhapus.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={busy !== null}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] disabled:opacity-50 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{busy === 'export' ? 'Menyiapkan…' : 'Unduh Cadangan'}</span>
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy !== null}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#14532D] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#14532D]/5 disabled:opacity-50 cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{busy === 'import' ? 'Memulihkan…' : 'Pulihkan dari Cadangan'}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={(e) => void handleImport(e)}
          className="hidden"
          aria-label="Pilih berkas cadangan"
        />
      </div>

      {summary && (
        <p className="text-xs text-stone-600 tabular-nums">
          Isi saat ini: {summary.pages} halaman tersimpan, {summary.media} media (
          {formatBytes(summary.mediaBytes)}), {summary.banners} banner.
        </p>
      )}

      {message && (
        <p role="status" className="rounded-md border border-green-200 bg-green-50 px-3.5 py-2.5 text-xs font-medium text-green-900">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
          {error}
        </p>
      )}

      <div className="border-t border-stone-200 pt-4">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900">
          <HardDrive className="h-4 w-4" aria-hidden="true" />
          Penyimpanan Peramban
        </h3>
        <dl className="mt-2 space-y-1 text-xs text-stone-700">
          <div className="flex gap-2">
            <dt className="w-40 shrink-0 text-stone-600">Penyimpanan persisten</dt>
            <dd className="font-medium">
              {storage.persisted === null
                ? 'Tidak didukung peramban ini'
                : storage.persisted
                  ? 'Aktif (dilindungi dari penghapusan otomatis)'
                  : 'Belum aktif (dapat dihapus peramban saat penyimpanan menipis)'}
            </dd>
          </div>
          {storage.usage !== undefined && storage.quota !== undefined && (
            <div className="flex gap-2">
              <dt className="w-40 shrink-0 text-stone-600">Terpakai</dt>
              <dd className="font-medium tabular-nums">
                {formatBytes(storage.usage)} dari {formatBytes(storage.quota)}
              </dd>
            </div>
          )}
        </dl>
        {storage.persisted === false && (
          <button
            type="button"
            onClick={() => void handlePersist()}
            className="mt-2 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            Minta Penyimpanan Persisten
          </button>
        )}
      </div>
      {confirmDialog}
    </section>
  );
};

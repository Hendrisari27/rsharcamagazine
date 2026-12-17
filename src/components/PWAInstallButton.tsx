import React, {useState} from 'react';
import {Download, Share, X} from 'lucide-react';
import {useDialogA11y} from '../hooks/useDialogA11y';
import {usePWAInstall} from '../hooks/usePWAInstall';

const IOSInstallGuide: React.FC<{onClose: () => void}> = ({onClose}) => {
  const dialogRef = useDialogA11y(true, onClose);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ios-install-title"
        className="w-full max-w-sm rounded-xl border border-stone-200 bg-[#FBF9F5] p-6 shadow-xl outline-none"
      >
        <div className="flex items-start justify-between gap-4">
          <h3 id="ios-install-title" className="font-editorial text-xl font-semibold text-stone-900">
            Pasang di iPhone / iPad
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan instalasi"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-200/60 hover:text-stone-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-stone-700">
          <li>1. Ketuk ikon <strong>Bagikan (Share)</strong> pada bilah Safari di bawah layar.</li>
          <li>2. Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.</li>
          <li>3. Majalah Harmoni Hermina siap dibuka kapan saja termasuk saat offline.</li>
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-lg bg-[#14532D] py-2.5 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] transition-colors cursor-pointer"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
};
export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg border border-[#14532D]/30 bg-white px-3 py-1.5 text-xs font-medium text-[#14532D] hover:bg-[#14532D]/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Pasang Aplikasi
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Share className="h-3.5 w-3.5" aria-hidden="true" />
          Simpan ke Layar Utama
        </button>

        {showIOSGuide && <IOSInstallGuide onClose={() => setShowIOSGuide(false)} />}
      </>
    );
  }

  return null;
};

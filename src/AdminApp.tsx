import React, {lazy, Suspense, useEffect, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  FileText,
  KeyRound,
  LogOut,
  Megaphone,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {AdminGate} from './components/AdminGate';
import {AdPagesManager} from './components/AdPagesManager';
import {BackupPanel} from './components/BackupPanel';
import {useConfirm} from './components/ConfirmDialog';
import {BannerAdManager} from './components/BannerAdManager';
import {SCHEDULE_STATUS_LABELS, getScheduleStatus} from './data/ads';
import {useBannerAds} from './hooks/useBannerAds';
import {MagazinePage, PageLayoutType} from './data/magazineEdition';
import {useMagazineContent} from './hooks/useMagazineContent';
import {
  changeAdminPassword,
  endAdminSession,
  getAdminUsername,
  isAdminSessionActive,
} from './utils/adminAuth';
import {requestPersistentStorage} from './utils/storageInfo';

const ContentInputModal = lazy(() =>
  import('./components/ContentInputModal').then((m) => ({default: m.ContentInputModal})),
);

const LAYOUT_LABELS: Record<PageLayoutType, string> = {
  cover: 'Sampul',
  toc: 'Daftar Isi',
  'feature-photo': 'Artikel Foto',
  'feature-story': 'Artikel',
  'wellness-spread': 'Kebugaran',
  'culinary-recipes': 'Resep',
  'hospital-directory': 'Direktori',
  'multimedia-story': 'Artikel Multimedia',
  advertisement: 'Iklan',
  'back-cover': 'Sampul Belakang',
};

interface StudioState {
  isOpen: boolean;
  mode: 'create' | 'edit';
  targetPageNumber: number;
  pageType: 'article' | 'ad';
}

/** Panel pengelola: kelola halaman dan iklan majalah. */
export default function AdminApp() {
  const [isUnlocked, setIsUnlocked] = useState(() => isAdminSessionActive());

  if (!isUnlocked) {
    return <AdminGate onUnlock={() => setIsUnlocked(true)} />;
  }

  return (
    <AdminDashboard
      onLock={() => {
        endAdminSession();
        setIsUnlocked(false);
      }}
    />
  );
}

const TAB_ITEMS = [
  {value: 'pages', label: 'Halaman Majalah'},
  {value: 'ads', label: 'Iklan'},
  {value: 'backup', label: 'Cadangan'},
] as const;

function AdminDashboard({onLock}: {onLock: () => void}) {
  const {
    pages,
    isLoaded,
    loadError,
    hasCustomizations,
    addCustomPage,
    updatePageContent,
    deleteCustomPage,
    movePage,
    setAdPageEnabled,
    resetEditionToDefault,
  } = useMagazineContent();

  const [studio, setStudio] = useState<StudioState>({
    isOpen: false,
    mode: 'create',
    targetPageNumber: 1,
    pageType: 'article',
  });
  const [notice, setNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');
  const bannerAds = useBannerAds();
  const {confirm, confirmDialog} = useConfirm();
  const [tab, setTab] = useState<'pages' | 'ads' | 'backup'>('pages');
  const [isPasswordOpen, setIsPasswordOpen] = useState(false);

  // Minta peramban menjaga data situs agar konten pengelola tidak terhapus otomatis
  useEffect(() => {
    void requestPersistentStorage();
  }, []);

  const canEdit = isLoaded && !loadError;

  // Menjalankan aksi admin dan menampilkan hasilnya; kegagalan tidak boleh lolos tanpa pesan
  const run = async (action: () => Promise<unknown>, success?: string) => {
    setNotice('');
    setErrorNotice('');
    try {
      await action();
      if (success) setNotice(success);
    } catch (error) {
      setErrorNotice(error instanceof Error ? error.message : 'Operasi gagal.');
    }
  };

  const adCount = pages.filter((p) => p.layout === 'advertisement').length;
  const customCount = pages.filter((p) => p.isCustom).length;
  const articleCount = pages.length - adCount;

  const openStudio = (
    mode: 'create' | 'edit',
    pageNumber = 1,
    pageType: 'article' | 'ad' = 'article',
  ) => setStudio({isOpen: true, mode, targetPageNumber: pageNumber, pageType});

  const isPinned = (page: MagazinePage) => page.layout === 'cover' || page.layout === 'back-cover';

  const handleDelete = async (page: MagazinePage) => {
    const ok = await confirm({
      title: 'Hapus halaman?',
      message: `Halaman "${page.title}" akan dihapus. Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: 'Hapus',
      danger: true,
    });
    if (!ok) return;
    await run(() => deleteCustomPage(page.pageNumber), `Halaman "${page.title}" dihapus.`);
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: 'Kembalikan edisi bawaan?',
      message: 'Semua halaman dan media kustom akan dihapus permanen. Banner tidak terpengaruh.',
      confirmLabel: 'Kembalikan',
      danger: true,
    });
    if (!ok) return;
    await run(() => resetEditionToDefault(), 'Edisi dikembalikan ke bawaan.');
  };

  const studioPage =
    pages.find((p) => p.pageNumber === studio.targetPageNumber) ?? pages[0];

  return (
    <div className="min-h-screen bg-[#FBF9F5] text-[#1C1917]">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div>
            <p className="text-xs font-medium text-stone-500">
              Harmoni Hermina · Masuk sebagai {getAdminUsername() ?? 'admin'}
            </p>
            <h1 className="font-editorial text-2xl font-semibold text-stone-900">
              Panel Pengelola
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="#/"
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lihat Tampilan Pembaca</span>
            </a>
            <button
              type="button"
              onClick={() => setIsPasswordOpen((v) => !v)}
              aria-expanded={isPasswordOpen}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ganti Password</span>
            </button>
            <button
              type="button"
              onClick={onLock}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        {isPasswordOpen && (
          <ChangePasswordForm
            onDone={(message) => {
              setIsPasswordOpen(false);
              setNotice(message);
            }}
            onCancel={() => setIsPasswordOpen(false)}
          />
        )}

        <div
          role="tablist"
          aria-label="Bagian panel"
          className="flex gap-1 border-b border-stone-200"
          onKeyDown={(e) => {
            const order = TAB_ITEMS.map((item) => item.value);
            const index = order.indexOf(tab);
            let next = index;
            if (e.key === 'ArrowRight') next = (index + 1) % order.length;
            else if (e.key === 'ArrowLeft') next = (index - 1 + order.length) % order.length;
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = order.length - 1;
            else return;
            e.preventDefault();
            setTab(order[next]);
            document.getElementById(`tab-${order[next]}`)?.focus();
          }}
        >
          {TAB_ITEMS.map((item) => (
            <button
              key={item.value}
              id={`tab-${item.value}`}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              aria-controls={`panel-${item.value}`}
              tabIndex={tab === item.value ? 0 : -1}
              onClick={() => setTab(item.value)}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium cursor-pointer ${
                tab === item.value
                  ? 'border-[#14532D] text-[#14532D]'
                  : 'border-transparent text-stone-600 hover:text-stone-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'pages' && (
        <div role="tabpanel" id="panel-pages" aria-labelledby="tab-pages" className="space-y-5">
        <section aria-label="Ringkasan" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {label: 'Total Halaman', value: pages.length},
            {label: 'Artikel & Konten', value: articleCount},
            {label: 'Halaman Iklan', value: adCount},
            {label: 'Halaman Kustom', value: customCount},
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg border border-stone-200 bg-white p-4">
              <div className="text-2xl font-semibold tabular-nums text-stone-900">{stat.value}</div>
              <div className="mt-0.5 text-xs text-stone-600">{stat.label}</div>
            </div>
          ))}
        </section>

        <section className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => openStudio('create')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tambah Halaman</span>
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => openStudio('create', 1, 'ad')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#14532D] bg-white px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#14532D]/5 disabled:opacity-50 cursor-pointer"
          >
            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tambah Iklan</span>
          </button>
          {(hasCustomizations || loadError) && (
            <button
              type="button"
              disabled={!isLoaded}
              onClick={handleReset}
              className="ml-auto inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-red-700 disabled:opacity-50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kembalikan Edisi Bawaan</span>
            </button>
          )}
        </section>

        {loadError && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-900"
          >
            <p className="font-semibold">Data tersimpan tidak dapat dimuat.</p>
            <p className="mt-1">
              Penyimpanan dinonaktifkan agar edisi yang ada tidak tertimpa. Tutup tab lain milik
              aplikasi ini lalu muat ulang halaman. Jika tetap gagal, tombol &ldquo;Kembalikan
              Edisi Bawaan&rdquo; akan menghapus data yang rusak.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 rounded-md border border-red-300 bg-white px-3 py-1.5 font-medium text-red-900 hover:bg-red-100 cursor-pointer"
            >
              Muat Ulang
            </button>
          </div>
        )}

        {errorNotice && (
          <p
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
          >
            {errorNotice}
          </p>
        )}

        {notice && (
          <p
            role="status"
            className="rounded-md border border-green-200 bg-green-50 px-3.5 py-2.5 text-xs font-medium text-green-900"
          >
            {notice}
          </p>
        )}

        <section aria-label="Daftar halaman" className="overflow-hidden rounded-lg border border-stone-200 bg-white">
          {!isLoaded ? (
            <p className="p-6 text-sm text-stone-600">Memuat halaman…</p>
          ) : (
            <ul className="divide-y divide-stone-200">
              {pages.map((page, index) => {
                const isAd = page.layout === 'advertisement';
                const pinned = isPinned(page);
                const canMoveUp = !pinned && index > 1;
                const canMoveDown = !pinned && index < pages.length - 2;
                return (
                  <li key={page.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="w-8 shrink-0 text-xs font-semibold tabular-nums text-[#14532D]">
                      {String(page.pageNumber).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-stone-900">{page.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
                            isAd ? 'bg-amber-100 text-amber-900' : 'bg-stone-100 text-stone-700'
                          }`}
                        >
                          {isAd ? (
                            <Megaphone className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <FileText className="h-3 w-3" aria-hidden="true" />
                          )}
                          {LAYOUT_LABELS[page.layout]}
                        </span>
                        <span className="truncate">
                          {isAd ? page.ad?.advertiser : page.section}
                        </span>
                        {isAd && (
                          <span className="font-medium">
                            {SCHEDULE_STATUS_LABELS[getScheduleStatus(page.ad)]}
                            {(page.ad?.startDate || page.ad?.endDate) &&
                              ` · ${page.ad?.startDate || 'Sekarang'} → ${page.ad?.endDate || 'Tanpa batas'}`}
                          </span>
                        )}
                        {page.isCustom && <span className="text-[#14532D]">Kustom</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!canMoveUp}
                        onClick={() => void run(() => movePage(page.pageNumber, 'up'))}
                        aria-label={`Naikkan halaman ${page.pageNumber}`}
                        className="rounded-md p-1.5 text-stone-600 hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={!canMoveDown}
                        onClick={() => void run(() => movePage(page.pageNumber, 'down'))}
                        aria-label={`Turunkan halaman ${page.pageNumber}`}
                        className="rounded-md p-1.5 text-stone-600 hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => openStudio('edit', page.pageNumber)}
                        aria-label={`Sunting halaman ${page.pageNumber}`}
                        className="inline-flex items-center gap-1 rounded-md border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-[#14532D]/50 hover:text-[#14532D] cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        disabled={pinned || pages.length <= 2}
                        onClick={() => void handleDelete(page)}
                        aria-label={`Hapus halaman ${page.pageNumber}`}
                        className="rounded-md p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        </div>
        )}

        {tab === 'backup' && (
          <div role="tabpanel" id="panel-backup" aria-labelledby="tab-backup">
            <BackupPanel />
          </div>
        )}

        {tab === 'ads' && (
          <div role="tabpanel" id="panel-ads" aria-labelledby="tab-ads" className="space-y-5">
            <AdPagesManager
              pages={pages}
              isLoaded={canEdit}
              onAdd={() => openStudio('create', 1, 'ad')}
              onEdit={(pageNumber) => openStudio('edit', pageNumber)}
              onDelete={(page) => void handleDelete(page)}
              onToggle={(pageNumber, enabled) => void run(() => setAdPageEnabled(pageNumber, enabled))}
            />
            <BannerAdManager api={bannerAds} />
          </div>
        )}

        <p className="text-xs text-stone-500">
          Perubahan tersimpan di perangkat ini (IndexedDB) dan tidak otomatis muncul di perangkat
          pembaca lain. Sampul dan sampul belakang tidak dapat dipindahkan atau dihapus.
        </p>
      </main>

      <Suspense fallback={null}>
        {studio.isOpen && studioPage && (
          <ContentInputModal
            isOpen
            initialMode={studio.mode}
            initialPageType={studio.pageType}
            activePage={studioPage}
            allPages={pages}
            hasCustomizations={hasCustomizations}
            onClose={() => setStudio((prev) => ({...prev, isOpen: false}))}
            onCreatePage={addCustomPage}
            onUpdatePage={updatePageContent}
            onDeletePage={deleteCustomPage}
            onResetEdition={resetEditionToDefault}
            onJumpToPage={() => setNotice('Perubahan disimpan.')}
          />
        )}
      </Suspense>
      {confirmDialog}
    </div>
  );
}

function ChangePasswordForm({
  onDone,
  onCancel,
}: {
  onDone: (message: string) => void;
  onCancel: () => void;
}) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (next !== confirm) {
      setError('Konfirmasi password baru tidak sama.');
      return;
    }
    setIsBusy(true);
    try {
      await changeAdminPassword(current, next);
      onDone('Password berhasil diganti.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengganti password.');
    } finally {
      setIsBusy(false);
    }
  };

  const inputClass =
    'mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none';

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-stone-200 bg-white p-4"
    >
      <h2 className="text-sm font-semibold text-stone-900">Ganti Password</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="pw-current" className="block text-xs font-medium text-stone-700">
            Password Saat Ini
          </label>
          <input
            id="pw-current"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'pw-error' : undefined}
            type="password"
            autoComplete="current-password"
            required
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="pw-new" className="block text-xs font-medium text-stone-700">
            Password Baru
          </label>
          <input
            id="pw-new"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'pw-error' : undefined}
            type="password"
            autoComplete="new-password"
            required
            value={next}
            onChange={(e) => setNext(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="pw-confirm" className="block text-xs font-medium text-stone-700">
            Ulangi Password Baru
          </label>
          <input
            id="pw-confirm"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'pw-error' : undefined}
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>
      {error && (
        <p id="pw-error" role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={isBusy}
          className="rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] disabled:opacity-60 cursor-pointer"
        >
          Simpan Password
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
        >
          Batal
        </button>
      </div>
    </form>
  );
}

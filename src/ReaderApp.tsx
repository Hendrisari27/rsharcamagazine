import {lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {BannerAdStrip} from './components/BannerAdStrip';
import {MagazineReader} from './components/MagazineReader';
import {adLiveStateKey, buildReaderPages} from './data/adScheduling';
import {useAdSettings} from './hooks/useAdSettings';
import {useBannerAds} from './hooks/useBannerAds';
import {useBookmarks} from './hooks/useBookmarks';
import {useMagazineContent} from './hooks/useMagazineContent';
import {useOfflineMagazine} from './hooks/useOfflineMagazine';
import {isAdminSessionActive} from './utils/adminAuth';

const BookmarksDrawer = lazy(() =>
  import('./components/BookmarksDrawer').then((m) => ({default: m.BookmarksDrawer})),
);
const OfflineModeModal = lazy(() =>
  import('./components/OfflineModeModal').then((m) => ({default: m.OfflineModeModal})),
);

/** Tampilan pembaca: majalah memenuhi layar, tanpa kontrol pengelola. */
export default function ReaderApp() {
  // Halaman aktif dilacak lewat id: nomor halaman bergeser saat iklan mulai/berhenti tayang
  const [currentPageId, setCurrentPageId] = useState<string | null>(null);
  const [pageTurns, setPageTurns] = useState(0);
  const [isBookmarksOpen, setIsBookmarksOpen] = useState(false);
  const [isOfflineOpen, setIsOfflineOpen] = useState(false);
  const [failedBannerIds, setFailedBannerIds] = useState<ReadonlySet<string>>(() => new Set());
  // Titik awal rotasi iklan otomatis, acak per kunjungan agar semua iklan mendapat giliran
  const [rotationSeed] = useState(() => Math.floor(Math.random() * 1000));
  const lastPageNumberRef = useRef(1);

  const {pages: allPages} = useMagazineContent();
  const {banners} = useBannerAds();
  const {autoEvery} = useAdSettings();

  // Cek jadwal tiap menit, tetapi daftar halaman hanya disusun ulang bila ada iklan yang
  // benar-benar mulai/berhenti tayang
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const adStateKey = useMemo(() => adLiveStateKey(allPages, now), [allPages, now]);

  // Iklan nonaktif/di luar jadwal disembunyikan, iklan otomatis disisipkan bergilir,
  // lalu nomor halaman disusun ulang
  const pages = useMemo(
    () => buildReaderPages(allPages, autoEvery, new Date(), rotationSeed),
    // `adStateKey` mewakili perubahan jadwal; `now` sengaja tidak menjadi dependensi
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allPages, autoEvery, rotationSeed, adStateKey],
  );

  const activeIndex = useMemo(() => {
    const byId = currentPageId ? pages.findIndex((p) => p.id === currentPageId) : -1;
    if (byId >= 0) return byId;
    // Halaman aktif hilang dari daftar (mis. iklan berakhir): tetap di sekitar posisi terakhir
    return Math.max(0, Math.min(lastPageNumberRef.current, pages.length) - 1);
  }, [pages, currentPageId]);
  const currentPage = activeIndex + 1;

  useEffect(() => {
    lastPageNumberRef.current = currentPage;
    const id = pages[activeIndex]?.id ?? null;
    if (id && id !== currentPageId) setCurrentPageId(id);
  }, [pages, activeIndex, currentPage, currentPageId]);

  const handleChangePage = useCallback(
    (pageNumber: number) => {
      const target = pages[pageNumber - 1];
      if (!target) return;
      setCurrentPageId(target.id);
      if (pageNumber !== lastPageNumberRef.current) setPageTurns((n) => n + 1);
    },
    [pages],
  );

  const handleBannerImageFailed = useCallback((id: string) => {
    setFailedBannerIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);

  const {
    bookmarks,
    isBookmarked,
    toggleBookmark,
    updateBookmarkNote,
    removeBookmark,
    clearAllBookmarks,
  } = useBookmarks(pages);

  const {
    networkOnline,
    simulatedOffline,
    setSimulatedOffline,
    isEffectivelyOffline,
    isDownloading,
    downloadProgress,
    offlineMeta,
    offlineNote,
    downloadForOffline,
    clearOfflineCache,
  } = useOfflineMagazine();

  return (
    <div className="min-h-screen bg-[#EBE6DF] text-[#1C1917]">
      <main>
        <h1 className="sr-only">Harmoni Hermina — Majalah Gaya Hidup Sehat RS Hermina Arcamanik</h1>
        <MagazineReader
          readerOnly
          toolbarExtra={
            <a
              href="#/admin"
              className="inline-flex items-center rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0"
            >
              {isAdminSessionActive() ? 'Panel Admin' : 'Masuk Admin'}
            </a>
          }
          pages={pages}
          currentPage={currentPage}
          onChangePage={handleChangePage}
          isBookmarked={isBookmarked}
          onToggleBookmark={toggleBookmark}
          bookmarkCount={bookmarks.length}
          onOpenBookmarks={() => setIsBookmarksOpen(true)}
          onOpenOfflineModal={() => setIsOfflineOpen(true)}
          isEffectivelyOffline={isEffectivelyOffline}
          isOfflineDownloaded={offlineMeta.isDownloaded}
          bannerSlot={
            <BannerAdStrip
              banners={banners}
              rotation={pageTurns}
              failedIds={failedBannerIds}
              onImageFailed={handleBannerImageFailed}
            />
          }
        />
      </main>

      <Suspense fallback={null}>
        {isBookmarksOpen && (
          <BookmarksDrawer
            isOpen={isBookmarksOpen}
            pages={pages}
            onClose={() => setIsBookmarksOpen(false)}
            bookmarks={bookmarks}
            onJumpToPage={handleChangePage}
            onUpdateNote={updateBookmarkNote}
            onRemoveBookmark={removeBookmark}
            onClearAll={clearAllBookmarks}
          />
        )}

        {isOfflineOpen && (
          <OfflineModeModal
            isOpen={isOfflineOpen}
            totalPages={pages.length}
            onClose={() => setIsOfflineOpen(false)}
            networkOnline={networkOnline}
            simulatedOffline={simulatedOffline}
            onToggleSimulatedOffline={setSimulatedOffline}
            isDownloading={isDownloading}
            downloadProgress={downloadProgress}
            offlineMeta={offlineMeta}
            onDownloadOffline={downloadForOffline}
            onClearOffline={clearOfflineCache}
            note={offlineNote}
          />
        )}
      </Suspense>
    </div>
  );
}

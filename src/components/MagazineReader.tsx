import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Maximize2,
  Minimize2,
  Square,
  WifiOff,
  CheckCircle2,
  CloudDownload,
  Plus,
} from 'lucide-react';
import {MAGAZINE_META, MagazinePage} from '../data/magazineEdition';
import {MagazinePageRenderer} from './MagazinePageRenderer';
import {PWAInstallButton} from './PWAInstallButton';

export type ReaderViewMode = 'flip' | 'slide';

interface MagazineReaderProps {
  pages: MagazinePage[];
  currentPage: number;
  onChangePage: (pageNumber: number) => void;
  isBookmarked: (pageNumber: number) => boolean;
  onToggleBookmark: (pageNumber: number) => void;
  bookmarkCount: number;
  onOpenBookmarks: () => void;
  onOpenOfflineModal: () => void;
  /** Tidak diisi pada tampilan pembaca: fitur sunting disembunyikan. */
  onOpenContentStudio?: (
    mode: 'create' | 'edit',
    pageNumber?: number,
    pageType?: 'article' | 'ad',
  ) => void;
  isEffectivelyOffline: boolean;
  isOfflineDownloaded: boolean;
  /** Tampilan pembaca: selalu memenuhi layar dan tanpa kontrol pengelola. */
  readerOnly?: boolean;
  /** Slot iklan banner di bagian bawah pembaca. */
  bannerSlot?: React.ReactNode;
  /** Elemen tambahan di bilah alat (mis. tautan masuk admin pada tampilan pembaca). */
  toolbarExtra?: React.ReactNode;
}

interface SpreadSlot {
  id: string;
  pages: MagazinePage[];
  label: string;
}

interface ActiveTransition {
  id: number;
  fromSlot: SpreadSlot;
  toSlot: SpreadSlot;
  direction: 'next' | 'prev';
  mode: ReaderViewMode;
}

export const MagazineReader: React.FC<MagazineReaderProps> = ({
  pages,
  currentPage,
  onChangePage,
  isBookmarked,
  onToggleBookmark,
  bookmarkCount,
  onOpenBookmarks: onOpenBookmarksProp,
  onOpenOfflineModal: onOpenOfflineModalProp,
  onOpenContentStudio: onOpenContentStudioProp,
  isEffectivelyOffline,
  isOfflineDownloaded,
  readerOnly = false,
  bannerSlot,
  toolbarExtra,
}) => {
  const [viewMode, setViewMode] = useState<ReaderViewMode>('flip');
  const [isDesktopSpreadCapable, setIsDesktopSpreadCapable] = useState(
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );
  const [transition, setTransition] = useState<ActiveTransition | null>(null);
  const [dragOffset, setDragOffset] = useState(0);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const isFullscreen = isNativeFullscreen || isPseudoFullscreen;

  const stageRef = useRef<HTMLDivElement | null>(null);
  // Titik awal geser. Mode slide membaca sumbu Y (vertikal), mode flip membaca sumbu X.
  const dragStart = useRef<{x: number; y: number} | null>(null);
  const bookStageRef = useRef<HTMLDivElement | null>(null);
  const lastWheelAtRef = useRef(0);
  const transitionTimerRef = useRef<number | null>(null);
  const transitionSeqRef = useRef(0);
  const selfInitiatedSlotIdRef = useRef<string | null>(null);
  const selfInitiatedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onResize = () => setIsDesktopSpreadCapable(window.innerWidth >= 1024);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      if (selfInitiatedTimerRef.current !== null) {
        window.clearTimeout(selfInitiatedTimerRef.current);
      }
    };
  }, []);

  // Build spread slots: in Flip mode on desktop we show 2-page interior spreads [1], [2-3], [4-5], [6-7], [8-9], [10];
  // in Slide mode or narrower screens we show 1 page per step [1..10] while keeping Flip 3D or Slide effect!
  const useTwoPageSpreads = viewMode === 'flip' && isDesktopSpreadCapable;

  const spreadSlots = useMemo<SpreadSlot[]>(() => {
    if (!useTwoPageSpreads) {
      return pages.map((p) => ({
        id: `single-${p.pageNumber}`,
        pages: [p],
        label: `Hal. ${String(p.pageNumber).padStart(2, '0')}`,
      }));
    }

    const slots: SpreadSlot[] = [
      {id: 'cover', pages: [pages[0]], label: 'Hal. 01'},
    ];
    for (let i = 1; i < pages.length - 1; i += 2) {
      const left = pages[i];
      const right = pages[i + 1];
      if (right) {
        slots.push({
          id: `spread-${left.pageNumber}-${right.pageNumber}`,
          pages: [left, right],
          label: `Hal. ${String(left.pageNumber).padStart(2, '0')}–${String(right.pageNumber).padStart(2, '0')}`,
        });
      } else {
        slots.push({
          id: `single-${left.pageNumber}`,
          pages: [left],
          label: `Hal. ${String(left.pageNumber).padStart(2, '0')}`,
        });
      }
    }
    const last = pages[pages.length - 1];
    slots.push({
      id: `back-${last.pageNumber}`,
      pages: [last],
      label: `Hal. ${String(last.pageNumber).padStart(2, '0')}`,
    });
    return slots;
  }, [useTwoPageSpreads, pages]);

  const currentSlotIndex = useMemo(() => {
    const found = spreadSlots.findIndex((slot) =>
      slot.pages.some((p) => p.pageNumber === currentPage),
    );
    return found >= 0 ? found : 0;
  }, [spreadSlots, currentPage]);

  const activeSlot = spreadSlots[currentSlotIndex] || spreadSlots[0];
  const prevActiveSlotRef = useRef<SpreadSlot>(activeSlot);
  const canGoPrev = currentSlotIndex > 0;
  const canGoNext = currentSlotIndex < spreadSlots.length - 1;

  const triggerSlotAnimation = useCallback(
    (fromSlot: SpreadSlot, targetSlot: SpreadSlot, direction: 'next' | 'prev') => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (!prefersReducedMotion) {
        transitionSeqRef.current += 1;
        const duration = viewMode === 'flip' ? 520 : 380;
        setTransition({
          id: transitionSeqRef.current,
          fromSlot,
          toSlot: targetSlot,
          direction,
          mode: viewMode,
        });
        transitionTimerRef.current = window.setTimeout(() => {
          setTransition(null);
          transitionTimerRef.current = null;
        }, duration);
      }
    },
    [viewMode],
  );

  const startTransition = useCallback(
    (targetSlot: SpreadSlot, direction: 'next' | 'prev') => {
      if (targetSlot.id === activeSlot.id) return;
      selfInitiatedSlotIdRef.current = targetSlot.id;
      // Bila induk menolak pindah halaman, penanda ini tidak akan terpakai dan akan menelan
      // animasi navigasi berikutnya; kosongkan setelah jeda singkat.
      if (selfInitiatedTimerRef.current !== null) window.clearTimeout(selfInitiatedTimerRef.current);
      selfInitiatedTimerRef.current = window.setTimeout(() => {
        selfInitiatedSlotIdRef.current = null;
        selfInitiatedTimerRef.current = null;
      }, 800);
      triggerSlotAnimation(activeSlot, targetSlot, direction);
      onChangePage(targetSlot.pages[0].pageNumber);
    },
    [activeSlot, triggerSlotAnimation, onChangePage],
  );

  const navigateToSlot = useCallback(
    (nextIndex: number, dir: 'next' | 'prev') => {
      const clamped = Math.max(0, Math.min(spreadSlots.length - 1, nextIndex));
      const targetSlot = spreadSlots[clamped];
      if (!targetSlot) return;
      startTransition(targetSlot, dir);
    },
    [spreadSlots, startTransition],
  );

  const goPrev = useCallback(() => {
    if (!canGoPrev) return;
    navigateToSlot(currentSlotIndex - 1, 'prev');
  }, [canGoPrev, currentSlotIndex, navigateToSlot]);

  const goNext = useCallback(() => {
    if (!canGoNext) return;
    navigateToSlot(currentSlotIndex + 1, 'next');
  }, [canGoNext, currentSlotIndex, navigateToSlot]);

  const jumpToPage = useCallback(
    (pageNumber: number) => {
      const targetSlot = spreadSlots.find((s) =>
        s.pages.some((p) => p.pageNumber === pageNumber),
      );
      if (!targetSlot) {
        onChangePage(pageNumber);
        return;
      }
      if (targetSlot.id === activeSlot.id) return;
      const dir = pageNumber >= currentPage ? 'next' : 'prev';
      startTransition(targetSlot, dir);
    },
    [spreadSlots, activeSlot.id, currentPage, startTransition, onChangePage],
  );

  // Sync page transitions triggered externally (e.g. TopNavBar Sampul / Daftar Isi / Bookmark Drawer)
  useEffect(() => {
    const prevSlot = prevActiveSlotRef.current;
    prevActiveSlotRef.current = activeSlot;

    if (prevSlot.id === activeSlot.id) return;
    if (selfInitiatedSlotIdRef.current === activeSlot.id) {
      selfInitiatedSlotIdRef.current = null;
      return;
    }

    // Only animate if the underlying page actually changed (not just switching Flip <-> Slide on same page)
    const prevPageNum = prevSlot.pages[0].pageNumber;
    const nextPageNum = activeSlot.pages[0].pageNumber;
    if (prevPageNum !== nextPageNum) {
      const dir = nextPageNum > prevPageNum ? 'next' : 'prev';
      triggerSlotAnimation(prevSlot, activeSlot, dir);
    }
  }, [activeSlot, triggerSlotAnimation]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Jangan ubah halaman di belakang dialog yang sedang terbuka
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;

      const isSlide = viewMode === 'slide';
      if (e.key === 'ArrowRight' || (isSlide && (e.key === 'ArrowDown' || e.key === 'PageDown'))) {
        e.preventDefault();
        goNext();
      } else if (
        e.key === 'ArrowLeft' ||
        (isSlide && (e.key === 'ArrowUp' || e.key === 'PageUp'))
      ) {
        e.preventDefault();
        goPrev();
      } else if (e.key.toLowerCase() === 'b') {
        onToggleBookmark(activeSlot.pages[0].pageNumber);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [goNext, goPrev, onToggleBookmark, activeSlot, viewMode]);

  // Mode slide vertikal: roda mouse/trackpad berpindah halaman
  useEffect(() => {
    const stage = bookStageRef.current;
    if (!stage || viewMode !== 'slide') return;
    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) < 30 || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      if ((e.target as HTMLElement).closest('video, iframe')) return;
      e.preventDefault();
      const now = Date.now();
      // Jeda agar satu gulir trackpad tidak melompati beberapa halaman
      if (now - lastWheelAtRef.current < 600) return;
      lastWheelAtRef.current = now;
      if (e.deltaY > 0) goNext();
      else goPrev();
    };
    stage.addEventListener('wheel', handleWheel, {passive: false});
    return () => stage.removeEventListener('wheel', handleWheel);
  }, [viewMode, goNext, goPrev]);

  // Layar penuh native (Fullscreen API) disinkronkan dengan state peramban
  useEffect(() => {
    const handleFsChange = () => setIsNativeFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Layar penuh cadangan (CSS) untuk peramban tanpa Fullscreen API, misalnya Safari iPhone
  useEffect(() => {
    if (!isPseudoFullscreen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isPseudoFullscreen]);

  // Tampilan pembaca memenuhi layar secara permanen, jadi halaman di belakangnya tidak perlu scroll
  useEffect(() => {
    if (!readerOnly) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [readerOnly]);

  const exitFullscreen = useCallback(async () => {
    setIsPseudoFullscreen(false);
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Abaikan jika peramban menolak
      }
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement || isPseudoFullscreen) {
      await exitFullscreen();
      return;
    }
    const stage = stageRef.current;
    if (stage && typeof stage.requestFullscreen === 'function') {
      try {
        await stage.requestFullscreen();
        return;
      } catch {
        // Ditolak (iframe terbatas dsb.): pakai layar penuh cadangan
      }
    }
    // Tampilan pembaca sudah memenuhi layar, jadi tidak perlu mode cadangan
    if (!readerOnly) setIsPseudoFullscreen(true);
  }, [isPseudoFullscreen, exitFullscreen, readerOnly]);

  // Pintasan: F untuk masuk/keluar layar penuh, Esc untuk keluar dari mode cadangan
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key === 'Escape' && isPseudoFullscreen) {
        void exitFullscreen();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [toggleFullscreen, exitFullscreen, isPseudoFullscreen]);

  // Dialog dirender di luar elemen layar penuh native, jadi keluar dulu sebelum membukanya
  const onOpenBookmarks = () => {
    void exitFullscreen();
    onOpenBookmarksProp();
  };
  const onOpenOfflineModal = () => {
    void exitFullscreen();
    onOpenOfflineModalProp();
  };
  const onOpenContentStudio = (
    mode: 'create' | 'edit',
    pageNumber?: number,
    pageType?: 'article' | 'ad',
  ) => {
    void exitFullscreen();
    onOpenContentStudioProp?.(mode, pageNumber, pageType);
  };

  // Interactive swipe & live drag-follow pointer handlers
  const handlePointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, a, input, select, textarea, video, iframe')) return;
    dragStart.current = {x: e.clientX, y: e.clientY};
    // Tangkap pointer agar geser yang berakhir di luar area majalah tetap selesai dengan benar
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Tidak semua peramban/pointer mendukung penangkapan
    }
    setDragOffset(0);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (dragStart.current === null) return;
    const rawDelta =
      viewMode === 'slide' ? e.clientY - dragStart.current.y : e.clientX - dragStart.current.x;
    const clamped = Math.max(-90, Math.min(90, rawDelta));
    setDragOffset(clamped);
  };

  const handlePointerEnd = (e: React.PointerEvent) => {
    if (dragStart.current === null) return;
    const delta =
      viewMode === 'slide' ? e.clientY - dragStart.current.y : e.clientX - dragStart.current.x;
    dragStart.current = null;
    setDragOffset(0);
    if (Math.abs(delta) < 44) return;
    // Geser ke atas (slide) atau ke kiri (flip) membuka halaman berikutnya
    if (delta < 0) {
      goNext();
    } else {
      goPrev();
    }
  };

  // Banner iklan ditaruh di dalam halaman (bagian bawah), satu per tampilan: pada halaman terakhir
  // tiap spread. Sampul, sampul belakang, dan halaman iklan penuh tidak diberi banner.
  const hostsBanner = (page: MagazinePage) =>
    Boolean(bannerSlot) &&
    page.layout !== 'cover' &&
    page.layout !== 'back-cover' &&
    page.layout !== 'advertisement' &&
    spreadSlots.some((slot) => slot.pages[slot.pages.length - 1]?.id === page.id);

  const renderPageNode = (page: MagazinePage, isAnimationClone = false) => (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col [&>article]:flex-1">
        <MagazinePageRenderer
          page={page}
          allPages={pages}
          isBookmarked={isBookmarked(page.pageNumber)}
          isAnimationClone={isAnimationClone}
          onToggleBookmark={onToggleBookmark}
          onJumpToPage={jumpToPage}
          onOpenOfflineModal={onOpenOfflineModal}
          onOpenBookmarksDrawer={onOpenBookmarks}
          onEditPage={
            readerOnly || !onOpenContentStudioProp
              ? undefined
              : (pageNum) => onOpenContentStudio('edit', pageNum)
          }
        />
      </div>
      {hostsBanner(page) && bannerSlot}
    </div>
  );

  // Determine container max width based on active or transitioning spread
  const displaySlot = transition ? transition.toSlot : activeSlot;
  const isSpreadTwoPages = displaySlot.pages.length === 2;
  const primaryActivePage = activeSlot.pages[0].pageNumber;
  const activeSpreadHasBookmark = activeSlot.pages.some((p) => isBookmarked(p.pageNumber));

  // Render the animated book stage (double-sided 3D flip, single-page hinged flip, or dual-pane slide)
  const renderBookStage = () => {
    // 1. VERTICAL SLIDE TRANSITION (halaman keluar dan masuk bertumpuk di sel grid yang sama)
    if (transition && transition.mode === 'slide') {
      const {fromSlot, toSlot, direction, id} = transition;
      const outClass =
        direction === 'next' ? 'animate-slide-out-up' : 'animate-slide-out-down';
      const inClass = direction === 'next' ? 'animate-slide-in-up' : 'animate-slide-in-down';

      return (
        <div
          key={id}
          className="relative grid overflow-hidden rounded-lg border border-stone-200 bg-[#FBF9F5]"
        >
          <div aria-hidden="true" className={`col-start-1 row-start-1 min-h-[620px] bg-[#FBF9F5] ${outClass}`}>
            {renderPageNode(fromSlot.pages[0], true)}
          </div>
          <div aria-hidden="true" className={`col-start-1 row-start-1 min-h-[620px] bg-[#FBF9F5] ${inClass}`}>
            {renderPageNode(toSlot.pages[0], true)}
          </div>
        </div>
      );
    }

    // 2. 2-PAGE SPREAD DOUBLE-SIDED 3D LEAF FLIP (Desktop Flip Mode between two 2-page spreads)
    if (
      transition &&
      transition.mode === 'flip' &&
      transition.fromSlot.pages.length === 2 &&
      transition.toSlot.pages.length === 2
    ) {
      const {fromSlot, toSlot, direction, id} = transition;
      const baseLeftPage = direction === 'next' ? fromSlot.pages[0] : toSlot.pages[0];
      const baseRightPage = direction === 'next' ? toSlot.pages[1] : fromSlot.pages[1];
      const leafFrontPage = direction === 'next' ? fromSlot.pages[1] : fromSlot.pages[0];
      const leafBackPage = direction === 'next' ? toSlot.pages[0] : toSlot.pages[1];

      return (
        <div
          key={id}
          className="relative grid grid-cols-2 min-h-[660px] rounded-lg border border-stone-200 bg-[#FBF9F5] preserve-3d"
        >
          {/* Base Left Page */}
          <div className="relative flex flex-col border-r border-stone-200 overflow-hidden rounded-l-lg">
            {renderPageNode(baseLeftPage)}
          </div>

          {/* Base Right Page */}
          <div className="relative flex flex-col overflow-hidden rounded-r-lg">
            {renderPageNode(baseRightPage)}
          </div>

          {/* Center Book Spine Shadow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-12 -translate-x-1/2 book-spine-shadow"
          />

          {/* 3D Two-Sided Turning Leaf */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 z-20 w-1/2 preserve-3d ${
              direction === 'next'
                ? 'right-0 animate-leaf-next'
                : 'left-0 animate-leaf-prev'
            }`}
          >
            {/* Front side of turning page */}
            <div className="absolute inset-0 backface-hidden overflow-hidden rounded-lg border border-stone-200 bg-[#FBF9F5] shadow-xl">
              {renderPageNode(leafFrontPage, true)}
              <div className="pointer-events-none absolute inset-0 bg-stone-950 animate-leaf-shadow opacity-0" />
            </div>

            {/* Back side of turning page (mirrored 180deg) */}
            <div className="absolute inset-0 backface-hidden [transform:rotateY(180deg)] overflow-hidden rounded-lg border border-stone-200 bg-[#FBF9F5] shadow-xl">
              {renderPageNode(leafBackPage, true)}
              <div className="pointer-events-none absolute inset-0 bg-stone-950 animate-leaf-shadow opacity-0" />
            </div>
          </div>
        </div>
      );
    }

    // 3. SINGLE-PAGE / COVER-TO-SPREAD HINGED 3D BOOK FLIP
    if (transition && transition.mode === 'flip') {
      const {fromSlot, toSlot, direction, id} = transition;
      const toTwoPages = toSlot.pages.length === 2;

      return (
        <div key={id} className="relative preserve-3d">
          {/* Underneath revealed destination */}
          <div
            className={`relative grid overflow-hidden rounded-lg border border-stone-200 bg-[#FBF9F5] animate-reveal-underneath ${
              toTwoPages ? 'grid-cols-2 min-h-[660px]' : 'grid-cols-1 min-h-[620px]'
            }`}
          >
            {toSlot.pages.map((page, idx) => (
              <div
                key={page.id}
                className={`relative flex flex-col ${
                  toTwoPages && idx === 0 ? 'border-r border-stone-200' : ''
                }`}
              >
                {renderPageNode(page)}
              </div>
            ))}
            {toTwoPages && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-1/2 w-12 -translate-x-1/2 book-spine-shadow"
              />
            )}
          </div>

          {/* Hinged flipping cover / page overlay */}
          {direction === 'next' ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-lg border border-stone-300 bg-[#FBF9F5] shadow-2xl animate-single-flip-next-out"
            >
              {renderPageNode(fromSlot.pages[fromSlot.pages.length - 1], true)}
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-lg border border-stone-300 bg-[#FBF9F5] shadow-2xl animate-single-flip-prev-in"
            >
              {renderPageNode(toSlot.pages[0], true)}
            </div>
          )}
        </div>
      );
    }

    // 4. RESTING STATE (with optional subtle live pointer drag feedback)
    const dragTransformStyle: React.CSSProperties | undefined =
      dragOffset !== 0
        ? viewMode === 'slide'
          ? {transform: `translate3d(0, ${dragOffset * 0.45}px, 0)`}
          : {
              transform: `rotateY(${(dragOffset / 90) * 10}deg)`,
              transformOrigin: dragOffset < 0 ? 'left center' : 'right center',
            }
        : undefined;

    return (
      <div
        style={dragTransformStyle}
        className={`relative grid overflow-hidden rounded-lg border border-stone-200 bg-[#FBF9F5] transition-transform duration-150 ${
          isSpreadTwoPages ? 'grid-cols-2 min-h-[660px]' : 'grid-cols-1 min-h-[620px]'
        }`}
      >
        {activeSlot.pages.map((page, idx) => (
          <div
            key={page.id}
            className={`relative flex flex-col ${
              isSpreadTwoPages && idx === 0 ? 'border-r border-stone-200' : ''
            }`}
          >
            {renderPageNode(page)}
          </div>
        ))}

        {isSpreadTwoPages && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 w-12 -translate-x-1/2 book-spine-shadow"
          />
        )}
      </div>
    );
  };

  return (
    <section
      ref={stageRef}
      aria-label="Pembaca Majalah Interaktif"
      className={`mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-8 py-5 ${
        readerOnly || isPseudoFullscreen
          ? 'fixed inset-0 z-40 max-w-none overflow-y-auto bg-[#EBE6DF]'
          : isNativeFullscreen
            ? 'bg-[#EBE6DF] overflow-y-auto h-screen'
            : ''
      }`}
    >
      {/* Editorial Edition Masthead Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-3.5">
        <div>
          <p className="text-xs font-medium text-stone-600">
            {MAGAZINE_META.hospitalName} · {MAGAZINE_META.editionLabel}
          </p>
          <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-stone-900">
            {MAGAZINE_META.editionTitle}
          </h2>
        </div>

        {/* Workspace Controls Toolbar (Below Top Bar per Design Contract) */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Flip / Slide Transition Mode Switch (Available on all screen sizes) */}
          <div
            role="group"
            aria-label="Pilih efek transisi halaman"
            className="flex items-center gap-1 rounded-lg bg-[#EBE6DF] p-1"
          >
            <button
              type="button"
              onClick={() => setViewMode('flip')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'flip'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Efek Flip</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('slide')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'slide'
                  ? 'bg-white text-stone-900 shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Efek Slide</span>
            </button>
          </div>

          {/* Input Materi (Video, Gambar, Teks) Trigger */}
          {!readerOnly && onOpenContentStudioProp && (
            <>
              <button
                type="button"
                onClick={() => onOpenContentStudio('create')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah Halaman</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenContentStudio('create', undefined, 'ad')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#14532D] bg-white px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#14532D]/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tambah Iklan</span>
              </button>
            </>
          )}

          {/* Bookmark Action */}
          <button
            type="button"
            onClick={() => onToggleBookmark(primaryActivePage)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSpreadHasBookmark
                ? 'bg-[#14532D] text-[#FBF9F5]'
                : 'border border-stone-300 bg-white text-stone-700 hover:border-[#14532D]/50 hover:text-[#14532D]'
            }`}
          >
            <Bookmark
              className={`h-3.5 w-3.5 ${activeSpreadHasBookmark ? 'fill-current' : ''}`}
              aria-hidden="true"
            />
            <span>{activeSpreadHasBookmark ? 'Tersimpan' : 'Tandai Halaman'}</span>
          </button>

          {/* Saved Bookmarks Trigger */}
          <button
            type="button"
            onClick={onOpenBookmarks}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#14532D]" aria-hidden="true" />
            <span>Bookmark ({bookmarkCount})</span>
          </button>

          {/* Offline Status / Manager Trigger */}
          <button
            type="button"
            onClick={onOpenOfflineModal}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isEffectivelyOffline
                ? 'border-amber-600/40 bg-amber-50 text-amber-900'
                : isOfflineDownloaded
                  ? 'border-[#14532D]/30 bg-white text-[#14532D]'
                  : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            {isEffectivelyOffline ? (
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            ) : isOfflineDownloaded ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {isEffectivelyOffline
                ? 'Offline Aktif'
                : isOfflineDownloaded
                  ? 'Siap Offline'
                  : 'Simpan Offline'}
            </span>
          </button>

          <PWAInstallButton />

          {toolbarExtra}

          {(!readerOnly || document.fullscreenEnabled) && (
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Mode baca layar penuh'}
            title={isFullscreen ? 'Keluar Layar Penuh (F)' : 'Layar Penuh (F)'}
            aria-pressed={isFullscreen}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'Keluar' : 'Layar Penuh'}</span>
          </button>
          )}
        </div>
      </div>

      {/* Interactive 3D Magazine Stage */}
      <div
        ref={bookStageRef}
        className={`relative magazine-perspective select-none ${viewMode === 'slide' ? 'touch-pan-x' : 'touch-pan-y'}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        {/* Outer Margin Flip Arrows (Desktop) */}
        <button
          type="button"
          onClick={goPrev}
          disabled={!canGoPrev}
          aria-label="Halaman sebelumnya"
          className="hidden xl:flex absolute -left-5 top-1/2 z-30 -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full border border-stone-300 bg-[#FBF9F5] text-stone-800 shadow-md hover:bg-white hover:text-[#14532D] disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={goNext}
          disabled={!canGoNext}
          aria-label="Halaman berikutnya"
          className="hidden xl:flex absolute -right-5 top-1/2 z-30 -translate-y-1/2 h-11 w-11 items-center justify-center rounded-full border border-stone-300 bg-[#FBF9F5] text-stone-800 shadow-md hover:bg-white hover:text-[#14532D] disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
        >
          <ChevronRight className="h-5 w-5" />
        </button>

        {/* Book Surface Container */}
        <div
          className={`mx-auto transition-[max-width] duration-300 ease-out ${
            isSpreadTwoPages ? 'max-w-[1180px]' : 'max-w-[600px]'
          }`}
        >
          {/* Subtle Paper Stack Frame */}
          <div className="relative rounded-xl border border-stone-300/90 bg-[#EBE6DF] p-1.5 sm:p-2.5 shadow-[0_22px_50px_-18px_rgba(28,25,23,0.22)]">
            {renderBookStage()}
          </div>
        </div>
      </div>

      {/* Bottom Navigation Bar & Interactive Page Scrubber */}
      <div className="mt-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={goPrev}
            disabled={!canGoPrev}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>Sebelumnya</span>
          </button>

          <div className="text-center">
            <div
              className="text-xs font-semibold text-stone-900 tabular-nums"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              {activeSlot.label} dari {String(pages.length).padStart(2, '0')} Halaman
            </div>
            <div className="mt-0.5 hidden sm:block text-xs text-stone-600">
              {viewMode === 'slide'
                ? 'Geser ke atas/bawah, gulir, klik tombol navigasi, atau gunakan panah keyboard (↑ / ↓)'
                : 'Geser halaman, klik tombol navigasi, atau gunakan panah keyboard (← / →)'}
            </div>
          </div>

          <button
            type="button"
            onClick={goNext}
            disabled={!canGoNext}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <span>Berikutnya</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Interactive Horizontal Page Thumbnail Strip */}
        <div
          aria-label="Indeks cepat halaman majalah"
          className="flex items-center gap-2 overflow-x-auto pb-2 pt-1"
        >
          {pages.map((page) => {
            const isActive = activeSlot.pages.some((p) => p.pageNumber === page.pageNumber);
            const saved = isBookmarked(page.pageNumber);
            return (
              <button
                key={page.id}
                type="button"
                onClick={() => jumpToPage(page.pageNumber)}
                className={`group flex min-w-[132px] flex-col rounded-lg border p-2.5 text-left transition-colors shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-[#14532D] bg-white shadow-sm'
                    : 'border-stone-200 bg-[#F3EFE7]/70 hover:bg-white hover:border-stone-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`font-semibold tabular-nums ${
                      isActive ? 'text-[#14532D]' : 'text-stone-600'
                    }`}
                  >
                    Hal. {String(page.pageNumber).padStart(2, '0')}
                  </span>
                  {saved && (
                    <Bookmark
                      className="h-3 w-3 fill-[#14532D] text-[#14532D]"
                      aria-label="Tersimpan di bookmark"
                    />
                  )}
                </div>
                <div className="mt-1 text-xs font-medium text-stone-800 line-clamp-1 group-hover:text-[#14532D]">
                  {page.section}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};

import {useEffect, useRef} from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

// Dialog yang sedang terbuka, yang paling akhir berada di paling atas. Hanya dialog teratas
// yang menangani Escape dan Tab, sehingga dialog konfirmasi di atas dialog lain tidak ikut menutupnya.
const openDialogs: symbol[] = [];

// Elemen yang dibuat `inert` agar konten di belakang dialog tidak bisa difokus atau dibaca
// pembaca layar. Dihitung per elemen karena dialog bisa bertumpuk.
const inertCounts = new Map<HTMLElement, {count: number; wasInert: boolean}>();

function makeBackgroundInert(dialog: HTMLElement): () => void {
  const touched: HTMLElement[] = [];
  let node: HTMLElement | null = dialog;
  // Naik dari dialog sampai <body>; semua saudara pada tiap tingkat menjadi inert
  while (node && node.parentElement && node !== document.body) {
    const parent: HTMLElement = node.parentElement;
    for (const sibling of Array.from(parent.children)) {
      if (!(sibling instanceof HTMLElement) || sibling === node) continue;
      const entry = inertCounts.get(sibling);
      if (entry) {
        entry.count += 1;
      } else {
        inertCounts.set(sibling, {count: 1, wasInert: sibling.inert});
        sibling.inert = true;
      }
      touched.push(sibling);
    }
    node = parent;
  }
  return () => {
    for (const el of touched) {
      const entry = inertCounts.get(el);
      if (!entry) continue;
      entry.count -= 1;
      if (entry.count <= 0) {
        el.inert = entry.wasInert;
        inertCounts.delete(el);
      }
    }
  };
}

let scrollLockCount = 0;
let savedOverflow = '';

function lockScroll(): () => void {
  if (scrollLockCount === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  scrollLockCount += 1;
  return () => {
    scrollLockCount -= 1;
    if (scrollLockCount === 0) document.body.style.overflow = savedOverflow;
  };
}

/**
 * Perilaku dialog modal yang aksesibel: fokus masuk ke dialog, Tab terkunci di dalamnya,
 * Escape menutup (hanya dialog teratas), konten di belakang dibuat `inert`, scroll halaman
 * dikunci, dan fokus kembali ke pemicu saat ditutup. Mendukung dialog bertumpuk.
 * Pasang `ref` yang dikembalikan pada elemen dengan role="dialog" (beri tabIndex={-1}).
 */
export function useDialogA11y<T extends HTMLElement = HTMLDivElement>(
  isOpen: boolean,
  onClose: () => void,
) {
  const containerRef = useRef<T | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    const id = Symbol('dialog');
    openDialogs.push(id);
    const isTopmost = () => openDialogs[openDialogs.length - 1] === id;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const unlockScroll = lockScroll();

    const getFocusable = () => {
      const container = containerRef.current;
      if (!container) return [];
      return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
    };

    const container = containerRef.current;
    if (container && !container.contains(document.activeElement)) {
      (getFocusable()[0] ?? container).focus();
    }
    const restoreInert = container ? makeBackgroundInert(container) : () => undefined;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isTopmost()) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;

      const focusable = getFocusable();
      if (focusable.length === 0) {
        e.preventDefault();
        containerRef.current?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !containerRef.current?.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !containerRef.current?.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      const index = openDialogs.indexOf(id);
      if (index >= 0) openDialogs.splice(index, 1);
      restoreInert();
      unlockScroll();
      previouslyFocused?.focus?.();
    };
  }, [isOpen]);

  return containerRef;
}

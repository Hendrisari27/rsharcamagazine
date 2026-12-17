import {useCallback, useEffect, useMemo, useState} from 'react';
import {MAGAZINE_PAGES, MagazinePage} from '../data/magazineEdition';

/** Bookmark yang tersimpan: dikunci ke id halaman agar tidak bergeser saat halaman disisipkan/dihapus. */
interface StoredBookmark {
  pageId: string;
  savedAt: string;
  note: string;
}

/** Bookmark yang sudah dipetakan ke nomor halaman saat ini. */
export interface BookmarkEntry extends StoredBookmark {
  pageNumber: number;
}

const BOOKMARK_STORAGE_KEY = 'hermina_arcamanik_bookmarks_v2';
const LEGACY_BOOKMARK_STORAGE_KEY = 'hermina_arcamanik_bookmarks_v1';

function readStored(): StoredBookmark[] {
  try {
    const raw = localStorage.getItem(BOOKMARK_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item) =>
            typeof item?.pageId === 'string' && typeof item?.savedAt === 'string',
        )
        .map((item) => ({
          pageId: item.pageId as string,
          savedAt: item.savedAt as string,
          note: typeof item.note === 'string' ? item.note : '',
        }));
    }

    // Migrasi dari v1 (berbasis nomor halaman) memakai urutan edisi bawaan.
    const legacyRaw = localStorage.getItem(LEGACY_BOOKMARK_STORAGE_KEY);
    if (!legacyRaw) return [];
    const legacy: unknown = JSON.parse(legacyRaw);
    if (!Array.isArray(legacy)) return [];
    const migrated: StoredBookmark[] = [];
    for (const item of legacy) {
      if (typeof item?.pageNumber !== 'number' || typeof item?.savedAt !== 'string') continue;
      const page = MAGAZINE_PAGES.find((p) => p.pageNumber === item.pageNumber);
      if (!page) continue;
      migrated.push({
        pageId: page.id,
        savedAt: item.savedAt,
        note: typeof item.note === 'string' ? item.note : '',
      });
    }
    return migrated;
  } catch {
    return [];
  }
}

/**
 * Antarmuka tetap memakai nomor halaman agar komponen pemanggil tidak berubah,
 * tetapi penyimpanannya memakai id halaman.
 */
export function useBookmarks(pages: MagazinePage[]) {
  const [stored, setStored] = useState<StoredBookmark[]>(() => readStored());

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [stored]);

  // Bookmark diubah di tab lain: ikuti
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === BOOKMARK_STORAGE_KEY) setStored(readStored());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const pageIdByNumber = useMemo(() => {
    const map = new Map<number, string>();
    pages.forEach((p) => map.set(p.pageNumber, p.id));
    return map;
  }, [pages]);

  // Bookmark yatim (halaman sudah dihapus atau belum termuat) tidak ditampilkan,
  // tetapi tidak dihapus dari penyimpanan.
  const bookmarks = useMemo<BookmarkEntry[]>(() => {
    const pageById = new Map(pages.map((p) => [p.id, p] as const));
    const entries: BookmarkEntry[] = [];
    for (const b of stored) {
      const page = pageById.get(b.pageId);
      if (page) entries.push({...b, pageNumber: page.pageNumber});
    }
    return entries.sort((a, b) => a.pageNumber - b.pageNumber);
  }, [stored, pages]);

  const isBookmarked = useCallback(
    (pageNumber: number) => {
      const id = pageIdByNumber.get(pageNumber);
      return id !== undefined && stored.some((b) => b.pageId === id);
    },
    [stored, pageIdByNumber],
  );

  const toggleBookmark = useCallback(
    (pageNumber: number) => {
      const id = pageIdByNumber.get(pageNumber);
      if (!id) return;
      setStored((prev) => {
        if (prev.some((b) => b.pageId === id)) {
          return prev.filter((b) => b.pageId !== id);
        }
        return [...prev, {pageId: id, savedAt: new Date().toISOString(), note: ''}];
      });
    },
    [pageIdByNumber],
  );

  const updateBookmarkNote = useCallback(
    (pageNumber: number, note: string) => {
      const id = pageIdByNumber.get(pageNumber);
      if (!id) return;
      setStored((prev) => prev.map((b) => (b.pageId === id ? {...b, note} : b)));
    },
    [pageIdByNumber],
  );

  const removeBookmark = useCallback(
    (pageNumber: number) => {
      const id = pageIdByNumber.get(pageNumber);
      if (!id) return;
      setStored((prev) => prev.filter((b) => b.pageId !== id));
    },
    [pageIdByNumber],
  );

  const clearAllBookmarks = useCallback(() => {
    setStored([]);
  }, []);

  return {
    bookmarks,
    isBookmarked,
    toggleBookmark,
    updateBookmarkNote,
    removeBookmark,
    clearAllBookmarks,
  };
}

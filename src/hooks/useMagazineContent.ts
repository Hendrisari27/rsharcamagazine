import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AdvertisementInfo, MAGAZINE_PAGES, MagazinePage} from '../data/magazineEdition';
import {
  clearEditionDb,
  deleteMediaBlobsFromDb,
  listMediaKeysFromDb,
  loadMediaUrlsFromDb,
  loadEditionPagesFromDb,
  saveEditionPagesToDb,
  saveMediaBlobToDb,
} from '../utils/magazineDb';
import {notifyDataChanged, subscribeDataChanged} from '../utils/syncChannel';

export interface PageDraftInput {
  section: string;
  readTime: string;
  title: string;
  subtitle: string;
  author: string;
  authorRole: string;
  leadParagraph: string;
  paragraphsText: string;
  pullQuote: string;
  imageUrl: string;
  imageAlt: string;
  imageCaption: string;
  imageFile: File | null;
  videoUrl: string;
  videoCaption: string;
  videoFile: File | null;
  insertAfterPage?: number;
  /** Jenis halaman: artikel biasa atau iklan. */
  pageType: 'article' | 'ad';
  adAdvertiser: string;
  adCtaLabel: string;
  adCtaUrl: string;
  adStartDate: string;
  adEndDate: string;
  adEnabled: boolean;
  adAuto: boolean;
}

function buildAdInfo(draft: PageDraftInput): AdvertisementInfo {
  return {
    advertiser: draft.adAdvertiser.trim() || 'Mitra Iklan',
    enabled: draft.adEnabled,
    auto: draft.adAuto,
    ctaLabel: draft.adCtaLabel.trim() || undefined,
    ctaUrl: draft.adCtaUrl.trim() || undefined,
    startDate: draft.adStartDate || undefined,
    endDate: draft.adEndDate || undefined,
  };
}

const ORPHAN_MIN_AGE_MS = 60 * 60 * 1000; // 1 jam

/** Waktu pembuatan yang tertanam di id media ("img-<ms>-<acak>"); 0 bila tidak terbaca. */
function mediaIdTimestamp(id: string): number {
  const ts = Number(id.split('-')[1]);
  return Number.isFinite(ts) ? ts : Number.MAX_SAFE_INTEGER;
}

function createMediaId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function parseParagraphs(text: string): string[] {
  return text
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function reindexPages(pages: MagazinePage[]): MagazinePage[] {
  return pages.map((page, index) => ({
    ...page,
    pageNumber: index + 1,
  }));
}

export function useMagazineContent() {
  const [rawPages, setRawPages] = useState<MagazinePage[]>(MAGAZINE_PAGES);
  const [mediaObjectUrls, setMediaObjectUrls] = useState<Record<string, string>>({});
  const [isLoaded, setIsLoaded] = useState(false);
  // Data tersimpan gagal dibaca: penyimpanan diblokir agar edisi yang ada tidak tertimpa bawaan
  const [loadError, setLoadError] = useState(false);
  const loadErrorRef = useRef(false);
  const urlsRef = useRef<Record<string, string>>({});

  // Resolve any IndexedDB media IDs into live blob Object URLs
  const pages = useMemo<MagazinePage[]>(() => {
    return rawPages.map((page) => ({
      ...page,
      image:
        page.imageMediaId && mediaObjectUrls[page.imageMediaId]
          ? mediaObjectUrls[page.imageMediaId]
          : page.image,
      videoUrl:
        page.videoMediaId && mediaObjectUrls[page.videoMediaId]
          ? mediaObjectUrls[page.videoMediaId]
          : page.videoUrl,
    }));
  }, [rawPages, mediaObjectUrls]);

  // Salinan terbaru halaman mentah, dipakai operasi async agar tidak membaca closure basi.
  const rawPagesRef = useRef<MagazinePage[]>(MAGAZINE_PAGES);
  // Antrean agar operasi simpan/ubah/hapus berjalan satu per satu.
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  const runExclusive = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const result = queueRef.current.then(task, task);
    queueRef.current = result.catch(() => undefined);
    return result;
  }, []);

  // Memuat edisi dari IndexedDB. Hanya media yang dirujuk halaman yang dimuat, dan URL media
  // yang masih dipakai dipertahankan agar gambar tidak dimuat ulang.
  const loadFromDb = useCallback(async (isActive: () => boolean) => {
    const pagesResult = await loadEditionPagesFromDb();
    if (!isActive()) return;
    if (pagesResult.status === 'error') {
      loadErrorRef.current = true;
      setLoadError(true);
      setIsLoaded(true);
      return;
    }

    const nextPages =
      pagesResult.pages && pagesResult.pages.length > 0
        ? reindexPages(pagesResult.pages)
        : MAGAZINE_PAGES;
    const referencedIds: string[] = [];
    nextPages.forEach((p) => {
      if (p.imageMediaId) referencedIds.push(p.imageMediaId);
      if (p.videoMediaId) referencedIds.push(p.videoMediaId);
    });

    const newUrls = await loadMediaUrlsFromDb(referencedIds, urlsRef.current);
    if (!isActive()) {
      Object.values(newUrls ?? {}).forEach((u) => URL.revokeObjectURL(u));
      return;
    }
    if (newUrls === null) {
      loadErrorRef.current = true;
      setLoadError(true);
      setIsLoaded(true);
      return;
    }

    const merged: Record<string, string> = {};
    referencedIds.forEach((id) => {
      const url = urlsRef.current[id] ?? newUrls[id];
      if (url) merged[id] = url;
    });
    // Cabut URL yang tidak lagi dirujuk
    const keep = new Set(Object.values(merged));
    [...Object.values(urlsRef.current), ...Object.values(newUrls)].forEach((u) => {
      if (!keep.has(u)) URL.revokeObjectURL(u);
    });

    urlsRef.current = merged;
    setMediaObjectUrls(merged);
    rawPagesRef.current = nextPages;
    setRawPages(nextPages);
    loadErrorRef.current = false;
    setLoadError(false);
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    let active = true;
    const isActive = () => active;
    // Lewat antrean agar tidak berbenturan dengan operasi simpan yang sedang berjalan
    void runExclusive(() => loadFromDb(isActive));
    // Tab lain mengubah data: muat ulang
    const unsubscribe = subscribeDataChanged('edition', () => {
      void runExclusive(() => loadFromDb(isActive));
    });

    return () => {
      active = false;
      unsubscribe();
      Object.values(urlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [runExclusive, loadFromDb]);
  const assertWritable = () => {
    if (loadErrorRef.current) {
      throw new Error('Data tersimpan gagal dimuat. Muat ulang halaman sebelum menyimpan.');
    }
  };

  // Hapus blob, object URL, dan state untuk media yang tidak lagi dipakai halaman mana pun.
  const pruneUnusedMedia = useCallback(async (activePages: MagazinePage[]) => {
    const used = new Set<string>();
    activePages.forEach((p) => {
      if (p.imageMediaId) used.add(p.imageMediaId);
      if (p.videoMediaId) used.add(p.videoMediaId);
    });
    const orphans = new Set(Object.keys(urlsRef.current).filter((id) => !used.has(id)));
    // Blob yang tidak dikenal tab ini hanya dibersihkan bila cukup lama, agar tidak menghapus
    // media yang baru diunggah tab lain dan belum sempat dirujuk halaman tersimpan.
    const cutoff = Date.now() - ORPHAN_MIN_AGE_MS;
    (await listMediaKeysFromDb()).forEach((id) => {
      if (!used.has(id) && !urlsRef.current[id] && mediaIdTimestamp(id) < cutoff) orphans.add(id);
    });
    const orphanIds = [...orphans];
    if (orphanIds.length === 0) return;

    await deleteMediaBlobsFromDb(orphanIds);
    orphanIds.forEach((id) => {
      if (urlsRef.current[id]) URL.revokeObjectURL(urlsRef.current[id]);
      delete urlsRef.current[id];
    });    setMediaObjectUrls((prev) => {
      const next = {...prev};
      orphanIds.forEach((id) => delete next[id]);
      return next;
    });
  }, []);

  // Simpan ke IndexedDB lebih dulu; state baru diterapkan hanya jika penyimpanan berhasil.
  const persistPages = useCallback(
    async (nextPages: MagazinePage[]) => {
      assertWritable();
      const previous = rawPagesRef.current;
      const normalized = reindexPages(nextPages);
      try {
        await saveEditionPagesToDb(normalized);
      } catch (error) {
        await pruneUnusedMedia(previous);
        throw error;
      }
      rawPagesRef.current = normalized;
      setRawPages(normalized);
      await pruneUnusedMedia(normalized);
      notifyDataChanged('edition');
      return normalized;
    },
    [pruneUnusedMedia],
  );

  const registerMediaBlob = useCallback(async (id: string, file: File) => {
    await saveMediaBlobToDb(id, file, file.name);
    const objUrl = URL.createObjectURL(file);
    urlsRef.current[id] = objUrl;
    setMediaObjectUrls((prev) => ({...prev, [id]: objUrl}));
    return objUrl;
  }, []);

  const prepareMediaRefs = useCallback(
    async (draft: PageDraftInput, existingPage?: MagazinePage) => {
      const imageInput = draft.imageUrl.trim();
      let image = imageInput || undefined;
      let imageMediaId: string | undefined;
      if (draft.imageFile) {
        imageMediaId = createMediaId('img');
        image = await registerMediaBlob(imageMediaId, draft.imageFile);
      } else if (imageInput.startsWith('blob:')) {
        // URL blob milik media yang sudah tersimpan: pertahankan referensinya.
        imageMediaId = existingPage?.imageMediaId;
      }

      const videoInput = draft.videoUrl.trim();
      let videoUrl = videoInput || undefined;
      let videoMediaId: string | undefined;
      if (draft.videoFile) {
        videoMediaId = createMediaId('vid');
        videoUrl = await registerMediaBlob(videoMediaId, draft.videoFile);
      } else if (videoInput.startsWith('blob:')) {
        videoMediaId = existingPage?.videoMediaId;
      }

      return {image, imageMediaId, videoUrl, videoMediaId};
    },
    [registerMediaBlob],
  );

  const addCustomPage = useCallback(
    (draft: PageDraftInput): Promise<number> =>
      runExclusive(async () => {
        assertWritable();
        const current = rawPagesRef.current;
        const media = await prepareMediaRefs(draft);
        const paragraphs = parseParagraphs(draft.paragraphsText);

        const newPage: MagazinePage = {
          pageNumber: current.length + 1,
          id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          layout: draft.pageType === 'ad' ? 'advertisement' : 'multimedia-story',
          ad: draft.pageType === 'ad' ? buildAdInfo(draft) : undefined,
          section:
            draft.pageType === 'ad' ? 'Iklan' : draft.section.trim() || 'Rubrik Pilihan',
          readTime: draft.readTime.trim() || '3 Menit Baca',
          title: draft.title.trim() || 'Artikel Gaya Hidup Sehat',
          subtitle: draft.subtitle.trim(),
          author: draft.author.trim() || 'Kontributor RS Hermina Arcamanik',
          authorRole: draft.authorRole.trim() || 'Redaksi Harmoni Hermina',
          image: media.image,
          imageMediaId: media.imageMediaId,
          imageAlt: draft.imageAlt.trim() || draft.title.trim(),
          imageCaption: draft.imageCaption.trim() || undefined,
          videoUrl: media.videoUrl,
          videoMediaId: media.videoMediaId,
          videoCaption: draft.videoCaption.trim() || undefined,
          leadParagraph: draft.leadParagraph.trim() || undefined,
          paragraphs: paragraphs.length > 0 ? paragraphs : undefined,
          pullQuote: draft.pullQuote.trim() || undefined,
          isCustom: true,
        };

        const insertAfter = draft.insertAfterPage ?? current.length - 1;
        const insertIdx = Math.max(1, Math.min(current.length, insertAfter));
        const updated = [...current];
        updated.splice(insertIdx, 0, newPage);
        const normalized = await persistPages(updated);
        const finalPage = normalized.find((p) => p.id === newPage.id);
        return finalPage ? finalPage.pageNumber : insertIdx + 1;
      }),
    [runExclusive, prepareMediaRefs, persistPages],
  );

  const updatePageContent = useCallback(
    (pageNumber: number, draft: PageDraftInput): Promise<number> =>
      runExclusive(async () => {
        const current = rawPagesRef.current;
        const target = current.find((p) => p.pageNumber === pageNumber);
        if (!target) return pageNumber;
        assertWritable();

        const media = await prepareMediaRefs(draft, target);
        const paragraphs = parseParagraphs(draft.paragraphsText);

        const updatedPage: MagazinePage = {
          ...target,
          ad: target.layout === 'advertisement' ? buildAdInfo(draft) : target.ad,
          section: draft.section.trim() || target.section,
          readTime: draft.readTime.trim() || target.readTime,
          title: draft.title.trim() || target.title,
          subtitle: draft.subtitle.trim(),
          author: draft.author.trim() || undefined,
          authorRole: draft.authorRole.trim() || undefined,
          image: media.image,
          imageMediaId: media.imageMediaId,
          imageAlt: draft.imageAlt.trim() || draft.title.trim(),
          imageCaption: draft.imageCaption.trim() || undefined,
          videoUrl: media.videoUrl,
          videoMediaId: media.videoMediaId,
          videoCaption: draft.videoCaption.trim() || undefined,
          leadParagraph: draft.leadParagraph.trim() || undefined,
          paragraphs: paragraphs.length > 0 ? paragraphs : undefined,
          pullQuote: draft.pullQuote.trim() || undefined,
        };

        await persistPages(current.map((p) => (p.pageNumber === pageNumber ? updatedPage : p)));
        return pageNumber;
      }),
    [runExclusive, prepareMediaRefs, persistPages],
  );

  const deleteCustomPage = useCallback(
    (pageNumber: number): Promise<number> =>
      runExclusive(async () => {
        const current = rawPagesRef.current;
        if (current.length <= 2) return 1;
        const filtered = current.filter((p) => p.pageNumber !== pageNumber);
        const normalized = await persistPages(filtered);
        return Math.min(pageNumber, normalized.length);
      }),
    [runExclusive, persistPages],
  );

  const setAdPageEnabled = useCallback(
    (pageNumber: number, enabled: boolean): Promise<void> =>
      runExclusive(async () => {
        const current = rawPagesRef.current;
        const target = current.find((p) => p.pageNumber === pageNumber);
        if (!target || target.layout !== 'advertisement') return;
        const updated = current.map((p) =>
          p.pageNumber === pageNumber ? {...p, ad: {...(p.ad ?? {advertiser: 'Mitra Iklan'}), enabled}} : p,
        );
        await persistPages(updated);
      }),
    [runExclusive, persistPages],
  );

  // Geser halaman ke atas/bawah. Sampul (paling awal) dan sampul belakang tetap di tempatnya.
  const movePage = useCallback(
    (pageNumber: number, direction: 'up' | 'down'): Promise<number> =>
      runExclusive(async () => {
        const current = rawPagesRef.current;
        const index = current.findIndex((p) => p.pageNumber === pageNumber);
        const targetIndex = direction === 'up' ? index - 1 : index + 1;
        const isPinned = (i: number) =>
          i <= 0 || i >= current.length || current[i].layout === 'back-cover';
        if (index < 0 || isPinned(index) || isPinned(targetIndex)) return pageNumber;

        const reordered = [...current];
        [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
        await persistPages(reordered);
        return targetIndex + 1;
      }),
    [runExclusive, persistPages],
  );

  const resetEditionToDefault = useCallback(
    (): Promise<void> =>
      runExclusive(async () => {
        await clearEditionDb();
        // Mengembalikan edisi bawaan juga menjadi jalan pulih bila data tersimpan tidak terbaca
        loadErrorRef.current = false;
        setLoadError(false);
        Object.values(urlsRef.current).forEach((u) => URL.revokeObjectURL(u));
        urlsRef.current = {};
        setMediaObjectUrls({});
        rawPagesRef.current = MAGAZINE_PAGES;
        setRawPages(MAGAZINE_PAGES);
        notifyDataChanged('edition');
      }),
    [runExclusive],
  );

  const hasCustomizations = useMemo(
    () =>
      rawPages.length !== MAGAZINE_PAGES.length ||
      rawPages.some((p, i) => p.id !== MAGAZINE_PAGES[i]?.id || p.title !== MAGAZINE_PAGES[i]?.title || Boolean(p.videoUrl) || Boolean(p.isCustom)),
    [rawPages],
  );

  return {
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
  };
}

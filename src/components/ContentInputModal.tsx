import React, {useEffect, useRef, useState} from 'react';
import {
  FileText,
  Film,
  Image as ImageIcon,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {MAGAZINE_IMAGES, MagazinePage, resolveBundledImage} from '../data/magazineEdition';
import {validateSchedule} from '../data/ads';
import {useDialogA11y} from '../hooks/useDialogA11y';
import {downscaleImageFile} from '../utils/imageProcessing';
import {sanitizeLinkUrl, sanitizeMediaUrl, validateUploadFile} from '../utils/urlSafety';
import {PageDraftInput} from '../hooks/useMagazineContent';
import {useConfirm} from './ConfirmDialog';
import {EditorialImage} from './EditorialImage';
import {EditorialVideo} from './EditorialVideo';

interface ContentInputModalProps {
  isOpen: boolean;
  initialMode: 'create' | 'edit';
  initialPageType?: 'article' | 'ad';
  activePage: MagazinePage;
  allPages: MagazinePage[];
  hasCustomizations: boolean;
  onClose: () => void;
  onCreatePage: (draft: PageDraftInput) => Promise<number>;
  onUpdatePage: (pageNumber: number, draft: PageDraftInput) => Promise<number>;
  onDeletePage: (pageNumber: number) => Promise<number>;
  onResetEdition: () => Promise<void>;
  onJumpToPage: (pageNumber: number) => void;
}

function buildEmptyDraft(
  insertAfterPage: number,
  pageType: 'article' | 'ad' = 'article',
): PageDraftInput {
  return {
    pageType,
    adAdvertiser: '',
    adCtaLabel: '',
    adCtaUrl: '',
    adStartDate: '',
    adEndDate: '',
    adEnabled: true,
    adAuto: false,
    section: 'Gaya Hidup & Edukasi',
    readTime: '3 Menit Baca',
    title: '',
    subtitle: '',
    author: 'Tim Redaksi RS Hermina Arcamanik',
    authorRole: 'Edukasi Kesehatan Keluarga',
    leadParagraph: '',
    paragraphsText: '',
    pullQuote: '',
    imageUrl: '',
    imageAlt: '',
    imageCaption: '',
    imageFile: null,
    videoUrl: '',
    videoCaption: '',
    videoFile: null,
    insertAfterPage,
  };
}

function buildDraftFromPage(page: MagazinePage): PageDraftInput {
  return {
    pageType: page.layout === 'advertisement' ? 'ad' : 'article',
    adAdvertiser: page.ad?.advertiser || '',
    adCtaLabel: page.ad?.ctaLabel || '',
    adCtaUrl: page.ad?.ctaUrl || '',
    adStartDate: page.ad?.startDate || '',
    adEndDate: page.ad?.endDate || '',
    adEnabled: page.ad?.enabled !== false,
    adAuto: Boolean(page.ad?.auto),
    section: page.section || '',
    readTime: page.readTime || '3 Menit Baca',
    title: page.title || '',
    subtitle: page.subtitle || '',
    author: page.author || '',
    authorRole: page.authorRole || '',
    leadParagraph: page.leadParagraph || '',
    paragraphsText: (page.paragraphs || []).join('\n\n'),
    pullQuote: page.pullQuote || '',
    imageUrl: page.image || '',
    imageAlt: page.imageAlt || '',
    imageCaption: page.imageCaption || '',
    imageFile: null,
    videoUrl: page.videoUrl || '',
    videoCaption: page.videoCaption || '',
    videoFile: null,
  };
}

export const ContentInputModal: React.FC<ContentInputModalProps> = ({
  isOpen,
  initialMode,
  initialPageType = 'article',
  activePage,
  allPages,
  hasCustomizations,
  onClose,
  onCreatePage,
  onUpdatePage,
  onDeletePage,
  onResetEdition,
  onJumpToPage,
}) => {
  const [mode, setMode] = useState<'create' | 'edit'>(initialMode);
  const [targetPageNumber, setTargetPageNumber] = useState<number>(activePage.pageNumber);
  const [draft, setDraft] = useState<PageDraftInput>(() =>
    initialMode === 'edit'
      ? buildDraftFromPage(activePage)
      : buildEmptyDraft(Math.max(1, allPages.length - 1), initialPageType),
  );
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string>('');
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const tempPreviewUrlsRef = useRef<string[]>([]);

  const revokeTempUrls = () => {
    tempPreviewUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    tempPreviewUrlsRef.current = [];
  };

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setTargetPageNumber(activePage.pageNumber);
    setErrorMessage('');
    if (initialMode === 'edit') {
      const next = buildDraftFromPage(activePage);
      setDraft(next);
      setImagePreviewUrl(next.imageUrl);
      setVideoPreviewUrl(next.videoUrl);
    } else {
      const next = buildEmptyDraft(Math.max(1, allPages.length - 1), initialPageType);
      setDraft(next);
      setImagePreviewUrl('');
      setVideoPreviewUrl('');
    }
    return () => {
      revokeTempUrls();
    };
    // Sengaja memakai id halaman, bukan objeknya: objek halaman dibuat ulang saat media
    // diperbarui di tengah penyimpanan, dan itu akan menimpa isian pengguna.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialMode, initialPageType, activePage.id, allPages.length]);

  const dialogRef = useDialogA11y(isOpen, onClose);
  const {confirm, confirmDialog} = useConfirm();

  if (!isOpen) return null;

  const handleModeSwitch = (nextMode: 'create' | 'edit', pageNum = targetPageNumber) => {
    revokeTempUrls();
    setErrorMessage('');
    setMode(nextMode);
    if (nextMode === 'edit') {
      const page = allPages.find((p) => p.pageNumber === pageNum) || activePage;
      setTargetPageNumber(page.pageNumber);
      const next = buildDraftFromPage(page);
      setDraft(next);
      setImagePreviewUrl(next.imageUrl);
      setVideoPreviewUrl(next.videoUrl);
    } else {
      const next = buildEmptyDraft(Math.max(1, allPages.length - 1), initialPageType);
      setDraft(next);
      setImagePreviewUrl('');
      setVideoPreviewUrl('');
    }
  };

  const handlePickImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const original = e.target.files?.[0];
    if (!original) return;
    const fileError = validateUploadFile(original, 'image');
    if (fileError) {
      setErrorMessage(fileError);
      e.target.value = '';
      return;
    }
    setErrorMessage('');
    // Perkecil dulu agar IndexedDB, cadangan, dan data pembaca tidak membengkak
    const file = await downscaleImageFile(original);
    const objUrl = URL.createObjectURL(file);
    tempPreviewUrlsRef.current.push(objUrl);
    setDraft((prev) => ({...prev, imageFile: file, imageUrl: ''}));
    setImagePreviewUrl(objUrl);
  };

  const handlePickVideoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fileError = validateUploadFile(file, 'video');
    if (fileError) {
      setErrorMessage(fileError);
      e.target.value = '';
      return;
    }
    setErrorMessage('');
    const objUrl = URL.createObjectURL(file);
    tempPreviewUrlsRef.current.push(objUrl);
    setDraft((prev) => ({...prev, videoFile: file, videoUrl: ''}));
    setVideoPreviewUrl(objUrl);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const hasTitle = draft.title.trim().length > 0;
    const hasAnyContent =
      draft.leadParagraph.trim().length > 0 ||
      draft.paragraphsText.trim().length > 0 ||
      Boolean(draft.imageFile || draft.imageUrl.trim()) ||
      Boolean(draft.videoFile || draft.videoUrl.trim());

    if (!hasTitle) {
      setErrorMessage('Mohon isi judul halaman terlebih dahulu.');
      return;
    }
    if (!hasAnyContent) {
      setErrorMessage('Tambahkan minimal satu materi berupa teks, gambar, atau video.');
      return;
    }

    if (draft.pageType === 'ad') {
      if (!draft.adAdvertiser.trim()) {
        setErrorMessage('Mohon isi nama pengiklan.');
        return;
      }
      const scheduleError = validateSchedule({
        startDate: draft.adStartDate || undefined,
        endDate: draft.adEndDate || undefined,
      });
      if (scheduleError) {
        setErrorMessage(scheduleError);
        return;
      }
      if (sanitizeLinkUrl(draft.adCtaUrl) === null) {
        setErrorMessage('Tautan tujuan iklan tidak valid. Gunakan alamat yang diawali https://');
        return;
      }
    }

    const safeImageUrl = sanitizeMediaUrl(draft.imageUrl);
    if (safeImageUrl === null) {
      setErrorMessage('URL gambar tidak valid. Gunakan tautan https:// atau pilih foto galeri.');
      return;
    }
    const safeVideoUrl = sanitizeMediaUrl(draft.videoUrl);
    if (safeVideoUrl === null) {
      setErrorMessage('URL video tidak valid. Gunakan tautan https:// (YouTube, Vimeo, atau MP4).');
      return;
    }
    const safeDraft: PageDraftInput = {
      ...draft,
      imageUrl: safeImageUrl,
      videoUrl: safeVideoUrl,
      adCtaUrl: sanitizeLinkUrl(draft.adCtaUrl) ?? '',
    };

    setIsSaving(true);
    try {
      if (mode === 'create') {
        const createdPageNumber = await onCreatePage(safeDraft);
        onJumpToPage(createdPageNumber);
      } else {
        const updatedPageNumber = await onUpdatePage(targetPageNumber, safeDraft);
        onJumpToPage(updatedPageNumber);
      }
      onClose();
    } catch {
      setErrorMessage('Gagal menyimpan materi ke penyimpanan perangkat.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCurrentTarget = async () => {
    if (allPages.length <= 2) return;
    const ok = await confirm({
      title: 'Hapus halaman?',
      message: 'Halaman ini akan dihapus. Tindakan ini tidak dapat dibatalkan.',
      confirmLabel: 'Hapus',
      danger: true,
    });
    if (!ok) return;
    const nextPage = await onDeletePage(targetPageNumber);
    onJumpToPage(nextPage);
    onClose();
  };

  const handleResetAll = async () => {
    const ok = await confirm({
      title: 'Kembalikan edisi bawaan?',
      message: 'Semua halaman dan media kustom akan dihapus permanen.',
      confirmLabel: 'Kembalikan',
      danger: true,
    });
    if (!ok) return;
    await onResetEdition();
    onJumpToPage(1);
    onClose();
  };

  const isAd = draft.pageType === 'ad';

  const effectiveImagePreview = sanitizeMediaUrl(imagePreviewUrl || draft.imageUrl) || '';
  const effectiveVideoPreview = sanitizeMediaUrl(videoPreviewUrl || draft.videoUrl) || '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-stone-200 bg-[#FBF9F5] shadow-2xl outline-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby="content-studio-title"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-6 py-4 bg-white">
          <div>
            <h2
              id="content-studio-title"
              className="font-editorial text-2xl font-semibold text-stone-900"
            >
              Input Materi Majalah
            </h2>
            <p className="mt-0.5 text-xs text-stone-600">
              Tambahkan atau sunting halaman dengan video, gambar, dan teks editorial.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-[#EBE6DF] p-1">
              <button
                type="button"
                onClick={() => handleModeSwitch('create')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'create'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Halaman Baru</span>
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('edit', targetPageNumber)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'edit'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Edit Halaman</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup studio materi"
              className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Select which page to edit or where to insert */}
          {mode === 'edit' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white p-3.5">
              <div className="flex items-center gap-3 flex-1 min-w-[220px]">
                <label htmlFor="edit-page-select" className="text-xs font-semibold text-stone-700 shrink-0">
                  Pilih Halaman:
                </label>
                <select
                  id="edit-page-select"
                  value={targetPageNumber}
                  onChange={(e) => handleModeSwitch('edit', Number(e.target.value))}
                  className="w-full rounded-md border border-stone-300 bg-[#FBF9F5] px-3 py-1.5 text-xs text-stone-900 focus:border-[#14532D] focus:outline-none"
                >
                  {allPages.map((p) => (
                    <option key={p.id} value={p.pageNumber}>
                      Hal. {String(p.pageNumber).padStart(2, '0')} — {p.title}
                    </option>
                  ))}
                </select>
              </div>
              {allPages.length > 2 && targetPageNumber > 1 && (
                <button
                  type="button"
                  onClick={handleDeleteCurrentTarget}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hapus Halaman Ini</span>
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-stone-200 bg-white p-3.5">
              <label htmlFor="insert-after-select" className="text-xs font-semibold text-stone-700 shrink-0">
                Posisi Halaman Baru:
              </label>
              <select
                id="insert-after-select"
                value={draft.insertAfterPage ?? Math.max(1, allPages.length - 1)}
                onChange={(e) =>
                  setDraft((prev) => ({...prev, insertAfterPage: Number(e.target.value)}))
                }
                className="flex-1 min-w-[220px] rounded-md border border-stone-300 bg-[#FBF9F5] px-3 py-1.5 text-xs text-stone-900 focus:border-[#14532D] focus:outline-none"
              >
                {allPages.map((p) => (
                  <option key={p.id} value={p.pageNumber}>
                    Setelah Hal. {String(p.pageNumber).padStart(2, '0')} ({p.section})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Jenis halaman (hanya saat membuat halaman baru) */}
          {mode === 'create' && (
            <fieldset className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-white p-3.5">
              <legend className="sr-only">Jenis halaman</legend>
              <span className="text-xs font-semibold text-stone-700 shrink-0" aria-hidden="true">
                Jenis Halaman:
              </span>
              {(
                [
                  {value: 'article', label: 'Artikel / Materi'},
                  {value: 'ad', label: 'Halaman Iklan'},
                ] as const
              ).map((opt) => (
                <label
                  key={opt.value}
                  className="cursor-pointer rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:border-[#14532D]/50 has-[:checked]:border-[#14532D] has-[:checked]:bg-[#14532D] has-[:checked]:text-[#FBF9F5] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#14532D]"
                >
                  <input
                    type="radio"
                    name="studio-page-type"
                    value={opt.value}
                    checked={draft.pageType === opt.value}
                    onChange={() => setDraft((prev) => ({...prev, pageType: opt.value}))}
                    className="sr-only"
                  />
                  {opt.label}
                </label>
              ))}
            </fieldset>
          )}
          {/* Detail iklan */}
          {isAd && (
            <fieldset className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
              <legend className="px-2 text-xs font-semibold uppercase tracking-widest text-[#14532D]">
                Detail Iklan
              </legend>
              <div>
                <label htmlFor="ad-advertiser" className="block text-xs font-medium text-stone-700 mb-1">
                  Nama Pengiklan <span className="text-red-700">*</span>
                </label>
                <input
                  id="ad-advertiser"
                  type="text"
                  value={draft.adAdvertiser}
                  onChange={(e) => setDraft((prev) => ({...prev, adAdvertiser: e.target.value}))}
                  placeholder="Contoh: Apotek Sehat Bandung"
                  className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="ad-cta-label" className="block text-xs font-medium text-stone-700 mb-1">
                    Teks Tombol (opsional)
                  </label>
                  <input
                    id="ad-cta-label"
                    type="text"
                    value={draft.adCtaLabel}
                    onChange={(e) => setDraft((prev) => ({...prev, adCtaLabel: e.target.value}))}
                    placeholder="Contoh: Kunjungi Situs"
                    className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ad-cta-url" className="block text-xs font-medium text-stone-700 mb-1">
                    Tautan Tujuan (https, opsional)
                  </label>
                  <input
                    id="ad-cta-url"
                    type="text"
                    inputMode="url"
                    value={draft.adCtaUrl}
                    onChange={(e) => setDraft((prev) => ({...prev, adCtaUrl: e.target.value}))}
                    placeholder="https://contoh.com/promo"
                    className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="ad-start" className="block text-xs font-medium text-stone-700 mb-1">
                    Mulai Tayang (opsional)
                  </label>
                  <input
                    id="ad-start"
                    type="date"
                    value={draft.adStartDate}
                    onChange={(e) => setDraft((prev) => ({...prev, adStartDate: e.target.value}))}
                    className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="ad-end" className="block text-xs font-medium text-stone-700 mb-1">
                    Selesai Tayang (opsional)
                  </label>
                  <input
                    id="ad-end"
                    type="date"
                    value={draft.adEndDate}
                    onChange={(e) => setDraft((prev) => ({...prev, adEndDate: e.target.value}))}
                    className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs font-medium text-stone-700">
                  <input
                    type="checkbox"
                    checked={draft.adEnabled}
                    onChange={(e) => setDraft((prev) => ({...prev, adEnabled: e.target.checked}))}
                    className="h-4 w-4 accent-[#14532D]"
                  />
                  Aktif (tampil di pembaca)
                </label>
                <label className="flex items-start gap-2 text-xs font-medium text-stone-700">
                  <input
                    type="checkbox"
                    checked={draft.adAuto}
                    onChange={(e) => setDraft((prev) => ({...prev, adAuto: e.target.checked}))}
                    className="mt-0.5 h-4 w-4 accent-[#14532D]"
                  />
                  <span>
                    Tayang otomatis
                    <span className="block font-normal text-stone-600">
                      Disisipkan bergilir di antara halaman sesuai pengaturan di tab Iklan. Bila
                      pengaturan otomatis mati, halaman tampil di posisi yang dipilih.
                    </span>
                  </span>
                </label>
              </div>
              <p className="text-xs text-stone-600">
                Halaman akan diberi label &ldquo;Iklan&rdquo; dan tidak masuk daftar isi.
              </p>
            </fieldset>
          )}

          {/* Section 1: TEXT */}
          <fieldset className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
            <legend className="px-2 text-xs font-semibold uppercase tracking-widest text-[#14532D] flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>1. Materi Teks &amp; Rubrik</span>
            </legend>

            <div className={isAd ? 'hidden' : 'grid grid-cols-1 sm:grid-cols-2 gap-3.5'}>
              <div>
                <label htmlFor="studio-field-1" className="block text-xs font-medium text-stone-700 mb-1">
                  Rubrik / Kategori
                </label>
                <input id="studio-field-1"
                  type="text"
                  value={draft.section}
                  onChange={(e) => setDraft((prev) => ({...prev, section: e.target.value}))}
                  placeholder="Contoh: Edukasi Video & Gaya Hidup"
                  className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="studio-field-2" className="block text-xs font-medium text-stone-700 mb-1">
                  Estimasi Waktu Baca / Durasi
                </label>
                <input id="studio-field-2"
                  type="text"
                  value={draft.readTime}
                  onChange={(e) => setDraft((prev) => ({...prev, readTime: e.target.value}))}
                  placeholder="Contoh: 4 Menit Baca"
                  className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="studio-field-3" className="block text-xs font-medium text-stone-700 mb-1">
                {isAd ? 'Judul / Headline Iklan' : 'Judul Artikel / Materi'} <span className="text-red-700">*</span>
              </label>
              <input id="studio-field-3"
                type="text"
                required
                value={draft.title}
                onChange={(e) => setDraft((prev) => ({...prev, title: e.target.value}))}
                placeholder="Judul utama yang akan tampil di halaman majalah"
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm font-medium text-stone-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="studio-field-4" className="block text-xs font-medium text-stone-700 mb-1">
                {isAd ? 'Tagline Iklan' : 'Subjudul / Ringkasan Singkat'}
              </label>
              <input id="studio-field-4"
                type="text"
                value={draft.subtitle}
                onChange={(e) => setDraft((prev) => ({...prev, subtitle: e.target.value}))}
                placeholder="Pengantar singkat di bawah judul"
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div className={isAd ? 'hidden' : 'grid grid-cols-1 sm:grid-cols-2 gap-3.5'}>
              <div>
                <label htmlFor="studio-field-5" className="block text-xs font-medium text-stone-700 mb-1">
                  Nama Penulis / Narasumber
                </label>
                <input id="studio-field-5"
                  type="text"
                  value={draft.author}
                  onChange={(e) => setDraft((prev) => ({...prev, author: e.target.value}))}
                  placeholder="dr. Nama Dokter, Sp..."
                  className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="studio-field-6" className="block text-xs font-medium text-stone-700 mb-1">
                  Unit / Jabatan
                </label>
                <input id="studio-field-6"
                  type="text"
                  value={draft.authorRole}
                  onChange={(e) => setDraft((prev) => ({...prev, authorRole: e.target.value}))}
                  placeholder="RS Hermina Arcamanik"
                  className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="studio-field-7" className="block text-xs font-medium text-stone-700 mb-1">
                {isAd ? 'Teks Iklan' : 'Paragraf Pembuka'}
              </label>
              <textarea id="studio-field-7"
                rows={3}
                value={draft.leadParagraph}
                onChange={(e) => setDraft((prev) => ({...prev, leadParagraph: e.target.value}))}
                placeholder="Paragraf pembuka artikel (akan ditampilkan dengan huruf awal drop-cap editorial)..."
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div className={isAd ? 'hidden' : undefined}>
              <label htmlFor="studio-field-8" className="block text-xs font-medium text-stone-700 mb-1">
                Paragraf Lanjutan (pisahkan paragraf dengan Enter)
              </label>
              <textarea id="studio-field-8"
                rows={3}
                value={draft.paragraphsText}
                onChange={(e) => setDraft((prev) => ({...prev, paragraphsText: e.target.value}))}
                placeholder="Tuliskan isi teks artikel lanjutan..."
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div className={isAd ? 'hidden' : undefined}>
              <label htmlFor="studio-field-9" className="block text-xs font-medium text-stone-700 mb-1">
                Kutipan Sorotan (Pull Quote — opsional)
              </label>
              <input id="studio-field-9"
                type="text"
                value={draft.pullQuote}
                onChange={(e) => setDraft((prev) => ({...prev, pullQuote: e.target.value}))}
                placeholder="Contoh: “Kesehatan keluarga berawal dari kebiasaan sederhana setiap pagi.”"
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm italic text-stone-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>
          </fieldset>

          {/* Section 2: IMAGE */}
          <fieldset className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
            <legend className="px-2 text-xs font-semibold uppercase tracking-widest text-[#14532D] flex items-center gap-1.5">
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>2. Materi Gambar (Image)</span>
            </legend>

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handlePickImageFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#14532D] bg-[#14532D]/5 px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#14532D]/10 transition-colors cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Unggah File Gambar</span>
              </button>

              {effectiveImagePreview && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft((prev) => ({...prev, imageFile: null, imageUrl: ''}));
                    setImagePreviewUrl('');
                  }}
                  className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                >
                  Hapus Gambar
                </button>
              )}
            </div>

            <div>
              <label htmlFor="studio-field-10" className="block text-xs font-medium text-stone-700 mb-1">
                Atau masukkan URL Gambar / pilih dari galeri edisi
              </label>
              <input id="studio-field-10"
                type="text"
                value={draft.imageFile ? `File terpilih: ${draft.imageFile.name}` : draft.imageUrl}
                disabled={Boolean(draft.imageFile)}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraft((prev) => ({...prev, imageUrl: val}));
                  setImagePreviewUrl(val);
                }}
                placeholder="https://... atau pilih foto galeri di bawah"
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-xs text-stone-900 disabled:bg-stone-100 focus:border-[#14532D] focus:outline-none"
              />
              <div className="mt-2 flex items-center gap-2 overflow-x-auto pb-1">
                {MAGAZINE_IMAGES.map((imgPath, i) => (
                  <button
                    key={imgPath}
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({...prev, imageFile: null, imageUrl: imgPath}));
                      setImagePreviewUrl(imgPath);
                    }}
                    className={`relative h-12 w-16 shrink-0 overflow-hidden rounded border transition-all cursor-pointer ${
                      effectiveImagePreview === imgPath
                        ? 'border-[#14532D] ring-2 ring-[#14532D]/30'
                        : 'border-stone-200 hover:border-stone-400'
                    }`}
                    title={`Gunakan Foto Galeri ${i + 1}`}
                  >
                    <img
                      src={resolveBundledImage(imgPath)}
                      alt={`Galeri Hermina ${i + 1}`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>

            {effectiveImagePreview && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start pt-1">
                <EditorialImage
                  src={effectiveImagePreview}
                  alt={draft.imageAlt || draft.title || 'Pratinjau gambar'}
                  fallbackTitle="Pratinjau Gambar"
                  className="aspect-[4/3] w-full rounded-lg border border-stone-200"
                />
                <div className="space-y-3">
                  <div>
                    <label htmlFor="studio-field-11" className="block text-xs font-medium text-stone-700 mb-1">
                      Keterangan Gambar (Caption)
                    </label>
                    <textarea id="studio-field-11"
                      rows={2}
                      value={draft.imageCaption}
                      onChange={(e) =>
                        setDraft((prev) => ({...prev, imageCaption: e.target.value}))
                      }
                      placeholder="Fig. — Penjelasan foto editorial..."
                      className="w-full rounded-md border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="studio-field-12" className="block text-xs font-medium text-stone-700 mb-1">
                      Teks Alternatif (Alt)
                    </label>
                    <input id="studio-field-12"
                      type="text"
                      value={draft.imageAlt}
                      onChange={(e) => setDraft((prev) => ({...prev, imageAlt: e.target.value}))}
                      placeholder="Deskripsi singkat gambar untuk aksesibilitas"
                      className="w-full rounded-md border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#14532D] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}
          </fieldset>

          {/* Section 3: VIDEO */}
          <fieldset className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
            <legend className="px-2 text-xs font-semibold uppercase tracking-widest text-[#14532D] flex items-center gap-1.5">
              <Film className="h-3.5 w-3.5" aria-hidden="true" />
              <span>3. Materi Video (MP4 / WebM / YouTube / Vimeo)</span>
            </legend>

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                onChange={handlePickVideoFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#14532D] bg-[#14532D]/5 px-3.5 py-2 text-xs font-semibold text-[#14532D] hover:bg-[#14532D]/10 transition-colors cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Unggah File Video (Tersimpan Offline)</span>
              </button>

              {effectiveVideoPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setDraft((prev) => ({...prev, videoFile: null, videoUrl: ''}));
                    setVideoPreviewUrl('');
                  }}
                  className="text-xs font-medium text-red-700 hover:underline cursor-pointer"
                >
                  Hapus Video
                </button>
              )}
            </div>

            <div>
              <label htmlFor="studio-field-13" className="block text-xs font-medium text-stone-700 mb-1">
                Atau tempel tautan Video (YouTube, Vimeo, atau URL MP4)
              </label>
              <input id="studio-field-13"
                type="text"
                value={draft.videoFile ? `File terpilih: ${draft.videoFile.name}` : draft.videoUrl}
                disabled={Boolean(draft.videoFile)}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraft((prev) => ({...prev, videoUrl: val}));
                  setVideoPreviewUrl(val);
                }}
                placeholder="https://www.youtube.com/watch?v=... atau https://.../video.mp4"
                className="w-full rounded-md border border-stone-300 px-3 py-2 text-xs text-stone-900 disabled:bg-stone-100 focus:border-[#14532D] focus:outline-none"
              />
            </div>

            {effectiveVideoPreview && (
              <div className="space-y-3 pt-1">
                <EditorialVideo
                  videoUrl={effectiveVideoPreview}
                  title={draft.title || 'Pratinjau Video'}
                />
                <div>
                  <label htmlFor="studio-field-14" className="block text-xs font-medium text-stone-700 mb-1">
                    Keterangan Video (Caption)
                  </label>
                  <input id="studio-field-14"
                    type="text"
                    value={draft.videoCaption}
                    onChange={(e) =>
                      setDraft((prev) => ({...prev, videoCaption: e.target.value}))
                    }
                    placeholder="Video — Edukasi singkat bersama dokter spesialis..."
                    className="w-full rounded-md border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>
            )}
          </fieldset>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              {errorMessage}
            </p>
          )}
        </form>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 bg-[#F3EFE7] px-6 py-3.5">
          <div>
            {hasCustomizations && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-red-700 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Kembalikan Edisi Bawaan</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSubmit}
              className="rounded-lg bg-[#14532D] px-5 py-2 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isSaving
                ? 'Menyimpan...'
                : mode === 'create'
                  ? 'Tambahkan ke Majalah'
                  : 'Simpan Perubahan'}
            </button>
          </div>
        </div>
      </div>
      {confirmDialog}
    </div>
  );
};

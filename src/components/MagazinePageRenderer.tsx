import React from 'react';
import {Bookmark, Clock, MapPin, Phone, ArrowUpRight, Pencil} from 'lucide-react';
import {MAGAZINE_META, MagazinePage} from '../data/magazineEdition';
import {EditorialImage} from './EditorialImage';
import {EditorialVideo} from './EditorialVideo';
import {sanitizeLinkUrl} from '../utils/urlSafety';

// Tujuan tautan sorotan di sampul: Sajian Utama, Keluarga, Kuliner (berdasarkan id halaman).
const HIGHLIGHT_TARGET_IDS = ['nutrisi-mindful-foto', 'tumbuh-kembang-foto', 'dapur-sehat-nusantara'];

interface MagazinePageRendererProps {
  page: MagazinePage;
  allPages: MagazinePage[];
  isBookmarked: boolean;
  isAnimationClone?: boolean;
  onToggleBookmark: (pageNumber: number) => void;
  onJumpToPage: (pageNumber: number) => void;
  onOpenOfflineModal: () => void;
  onOpenBookmarksDrawer: () => void;
  /** Kosong pada tampilan pembaca, sehingga tombol Edit tidak ditampilkan. */
  onEditPage?: (pageNumber: number) => void;
}

export const MagazinePageRenderer: React.FC<MagazinePageRendererProps> = ({
  page,
  allPages,
  isBookmarked,
  isAnimationClone = false,
  onToggleBookmark,
  onJumpToPage,
  onOpenOfflineModal,
  onOpenBookmarksDrawer,
  onEditPage,
}) => {
  const formattedPageNumber = String(page.pageNumber).padStart(2, '0');

  const BookmarkButton = () => (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggleBookmark(page.pageNumber);
      }}
      aria-label={
        isBookmarked
          ? `Hapus bookmark halaman ${page.pageNumber}`
          : `Simpan bookmark halaman ${page.pageNumber}`
      }
      title={isBookmarked ? 'Halaman Tersimpan di Bookmark' : 'Simpan Halaman ke Bookmark'}
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        isBookmarked
          ? 'bg-[#14532D] text-[#FBF9F5]'
          : 'border border-stone-300/80 bg-[#FBF9F5]/90 text-stone-700 hover:border-[#14532D]/50 hover:text-[#14532D]'
      }`}
    >
      <Bookmark
        className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`}
        aria-hidden="true"
      />
      <span>{isBookmarked ? 'Tersimpan' : 'Bookmark'}</span>
    </button>
  );

  const EditPageButton = () =>
    isAnimationClone || !onEditPage ? null : (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onEditPage(page.pageNumber);
        }}
        aria-label={`Sunting materi halaman ${page.pageNumber}`}
        title="Sunting Teks, Gambar, atau Video halaman ini"
        className="inline-flex items-center gap-1 rounded-md border border-stone-300/80 bg-[#FBF9F5]/90 px-2 py-1 text-xs font-medium text-stone-600 hover:border-[#14532D]/50 hover:text-[#14532D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Pencil className="h-3 w-3" aria-hidden="true" />
        <span>Edit</span>
      </button>
    );

  // Page Folio Header shared by interior pages
  const InteriorHeader = () => (
    <div className="flex items-center justify-between gap-3 border-b border-stone-200 pb-3 mb-5">
      <div className="flex items-center gap-2 text-xs text-stone-500 min-w-0">
        <span className="font-medium text-[#14532D] truncate">{page.section}</span>
        <span aria-hidden="true">·</span>
        <span className="whitespace-nowrap">{page.readTime}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <EditPageButton />
        <BookmarkButton />
        <span className="text-xs font-medium text-stone-500 tabular-nums">
          Hal. {formattedPageNumber}
        </span>
      </div>
    </div>
  );

  // 1. COVER PAGE
  if (page.layout === 'cover') {
    return (
      <article className="relative flex h-full flex-col justify-between bg-[#FBF9F5] p-6 sm:p-8 text-[#1C1917]">
        <div>
          <div className="flex items-center justify-between gap-3 border-b border-stone-300 pb-3">
            <div className="text-xs font-medium tracking-wide text-stone-600 truncate">
              {MAGAZINE_META.hospitalName} · {MAGAZINE_META.editionLabel}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <EditPageButton />
              <BookmarkButton />
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-1.5">
            <h2 className="font-editorial text-4xl sm:text-5xl font-bold tracking-tight text-[#14532D]">
              {MAGAZINE_META.publicationName}
            </h2>
            <p className="text-xs sm:text-sm font-medium tracking-wide text-stone-600">
              {MAGAZINE_META.tagline}
            </p>
          </div>
        </div>

        <div className="relative my-4 flex-1 min-h-[250px] sm:min-h-[300px] overflow-hidden rounded-lg border border-stone-200">
          <EditorialImage
            src={page.image}
            alt={page.imageAlt}
            fallbackTitle={page.title}
            className="h-full w-full"
            priority={!isAnimationClone}
            imgClassName="h-full w-full object-cover object-bottom scale-[1.24] origin-bottom"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-stone-950/85 via-stone-950/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 text-[#FBF9F5]">
            <p className="text-xs text-[#D6CEBE] mb-1">Sajian Utama · Kesehatan &amp; Gaya Hidup</p>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold leading-tight text-white">
              {page.title}
            </h2>
            <p className="mt-1.5 text-xs sm:text-sm text-stone-200 line-clamp-2 leading-relaxed">
              {page.subtitle}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-stone-200 pt-3.5">
          {page.highlights?.map((item, idx) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                const targetId = HIGHLIGHT_TARGET_IDS[idx];
                const target = allPages.find((p) => p.id === targetId);
                if (target) onJumpToPage(target.pageNumber);
              }}
              className="group text-left focus-visible:outline-2 focus-visible:outline-[#14532D] cursor-pointer"
            >
              <div className="text-xs font-semibold text-[#14532D]">{item.label}</div>
              <div className="mt-0.5 text-xs text-stone-700 group-hover:text-stone-950 group-hover:underline underline-offset-2 line-clamp-1">
                {item.value}
              </div>
            </button>
          ))}
        </div>
      </article>
    );
  }

  // 2. TABLE OF CONTENTS & EDITORIAL NOTE
  if (page.layout === 'toc') {
    const tocEntries = allPages.filter(
      (p) =>
        p.layout !== 'cover' &&
        p.layout !== 'toc' &&
        p.layout !== 'back-cover' &&
        p.layout !== 'advertisement',
    );
    return (
      <article className="flex h-full flex-col justify-between bg-[#FBF9F5] p-6 sm:p-8 text-[#1C1917]">
        <div>
          <InteriorHeader />
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-stone-900">
            {page.title}
          </h2>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">{page.subtitle}</p>

          {page.leadParagraph && (
            <p className="editorial-dropcap mt-4 text-sm leading-relaxed text-stone-700">
              {page.leadParagraph}
            </p>
          )}

          <div className="mt-6 border-t border-stone-200 pt-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-stone-500">
                Daftar Isi Edisi 04
              </h3>
              <span className="text-xs text-stone-500">Ketuk judul untuk membuka</span>
            </div>

            <div className="divide-y divide-stone-200/80 max-h-[300px] overflow-y-auto pr-1">
              {tocEntries.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onJumpToPage(entry.pageNumber)}
                  className="group flex w-full items-baseline justify-between gap-4 py-2 text-left hover:bg-stone-100/70 px-2 -mx-2 rounded transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-stone-500">
                      <span className="text-[#14532D] font-medium">{entry.section}</span>
                      <span aria-hidden="true">·</span>
                      <span>{entry.readTime}</span>
                      {entry.videoUrl && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-stone-700 font-medium">Video</span>
                        </>
                      )}
                    </div>
                    <div className="font-editorial text-base font-medium text-stone-900 group-hover:text-[#14532D] truncate">
                      {entry.title}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-stone-600 tabular-nums shrink-0">
                    <span>Hal. {String(entry.pageNumber).padStart(2, '0')}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-[#14532D]" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 border-t border-stone-200 pt-3 flex items-center justify-between text-xs text-stone-500">
          <span>{page.author || 'Redaksi Harmoni Hermina'}</span>
          <span>Bandung Timur</span>
        </div>
      </article>
    );
  }

  // 3. MULTIMEDIA STORY LAYOUT (User-Added or Video+Image+Text Editorial Page)
  if (page.layout === 'multimedia-story') {
    return (
      <article className="flex h-full flex-col justify-between bg-[#FBF9F5] p-6 sm:p-8 text-[#1C1917] overflow-y-auto">
        <div>
          <InteriorHeader />
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold leading-tight text-stone-900">
            {page.title}
          </h2>
          {page.subtitle && (
            <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">{page.subtitle}</p>
          )}
          {page.author && (
            <div className="mt-2.5 text-xs text-stone-500">
              Oleh <span className="font-medium text-stone-800">{page.author}</span>
              {page.authorRole ? ` · ${page.authorRole}` : ''}
            </div>
          )}

          {/* Video Slot */}
          {page.videoUrl && (
            <EditorialVideo
              videoUrl={page.videoUrl}
              title={page.title}
              caption={page.videoCaption}
              isAnimationClone={isAnimationClone}
              className="mt-4"
            />
          )}

          {/* Image Slot */}
          {page.image && (
            <figure className="mt-4">
              <EditorialImage
                src={page.image}
                alt={page.imageAlt}
                fallbackTitle={page.title}
                className="aspect-[16/10] w-full rounded-lg border border-stone-200"
              />
              {page.imageCaption && (
                <figcaption className="mt-2 font-editorial text-xs italic text-stone-500 leading-relaxed">
                  {page.imageCaption}
                </figcaption>
              )}
            </figure>
          )}

          {/* Text Slot */}
          {page.leadParagraph && (
            <p className="editorial-dropcap mt-4 text-sm leading-relaxed text-stone-700">
              {page.leadParagraph}
            </p>
          )}

          {page.paragraphs && page.paragraphs.length > 0 && (
            <div className="mt-3 space-y-3 text-sm leading-relaxed text-stone-700">
              {page.paragraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
          )}

          {page.pullQuote && (
            <blockquote className="my-4 border-y border-stone-300 py-3.5 text-center">
              <p className="font-editorial text-lg italic leading-snug text-[#14532D]">
                {page.pullQuote}
              </p>
            </blockquote>
          )}
        </div>

        <div className="mt-4 border-t border-stone-200 pt-3 flex items-center justify-between text-xs text-stone-500">
          <span>{page.author || 'Kontributor Harmoni Hermina'}</span>
          <span>RS Hermina Arcamanik</span>
        </div>
      </article>
    );
  }

  // 4. FEATURE PHOTO LEAD PAGE
  if (page.layout === 'feature-photo') {
    return (
      <article className="flex h-full flex-col justify-between bg-[#FBF9F5] p-6 sm:p-8 text-[#1C1917]">
        <div>
          <InteriorHeader />
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold leading-tight text-stone-900">
            {page.title}
          </h2>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">{page.subtitle}</p>
          {page.author && (
            <div className="mt-3 text-xs text-stone-500">
              Oleh <span className="font-medium text-stone-800">{page.author}</span>
              {page.authorRole ? ` · ${page.authorRole}` : ''}
            </div>
          )}
        </div>

        {page.videoUrl && (
          <EditorialVideo
            videoUrl={page.videoUrl}
            title={page.title}
            caption={page.videoCaption}
            isAnimationClone={isAnimationClone}
            className="my-3"
          />
        )}

        {page.image && (
          <figure className="my-4 flex-1 flex flex-col justify-center">
            <EditorialImage
              src={page.image}
              alt={page.imageAlt}
              fallbackTitle={page.title}
              className="aspect-[4/3] w-full rounded-lg border border-stone-200"
            />
            {page.imageCaption && (
              <figcaption className="mt-2.5 font-editorial text-xs italic text-stone-500 leading-relaxed">
                {page.imageCaption}
              </figcaption>
            )}
          </figure>
        )}

        {page.leadParagraph && (
          <p className="border-t border-stone-200 pt-3.5 text-sm leading-relaxed text-stone-700">
            {page.leadParagraph}
          </p>
        )}
      </article>
    );
  }

  // 5. FEATURE STORY PROSE PAGE
  if (page.layout === 'feature-story') {
    return (
      <article className="flex h-full flex-col justify-between bg-[#FBF9F5] p-6 sm:p-8 text-[#1C1917]">
        <div>
          <InteriorHeader />
          <h2 className="font-editorial text-2xl font-semibold text-stone-900">{page.title}</h2>
          <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">{page.subtitle}</p>

          {page.videoUrl && (
            <EditorialVideo
              videoUrl={page.videoUrl}
              title={page.title}
              caption={page.videoCaption}
              isAnimationClone={isAnimationClone}
              className="mt-4"
            />
          )}

          {page.leadParagraph && (
            <p className="editorial-dropcap mt-4 text-sm leading-relaxed text-stone-700">
              {page.leadParagraph}
            </p>
          )}

          <div className="mt-3.5 space-y-3 text-sm leading-relaxed text-stone-700">
            {page.paragraphs?.map((para, idx) => (
              <p key={idx}>{para}</p>
            ))}
          </div>

          {page.pullQuote && (
            <blockquote className="my-5 border-y border-stone-300 py-4 text-center">
              <p className="font-editorial text-lg sm:text-xl italic leading-snug text-[#14532D]">
                {page.pullQuote}
              </p>
            </blockquote>
          )}

          {page.highlights && (
            <div className="mt-4 divide-y divide-stone-200 border-y border-stone-200">
              {page.highlights.map((item) => (
                <div key={item.label} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span className="text-xs font-semibold text-[#14532D] tabular-nums shrink-0">
                    {item.label}
                  </span>
                  <span className="text-xs sm:text-sm text-stone-700 text-right">{item.value}</span>
                </div>
              ))}
            </div>
          )}

          {page.milestones && (
            <div className="mt-5 border-t border-stone-200 pt-3">
              <h3 className="text-xs font-semibold uppercase tracking-widest text-stone-500 mb-2">
                Panduan Usia Anak
              </h3>
              <div className="divide-y divide-stone-200">
                {page.milestones.map((m) => (
                  <div key={m.age} className="py-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-stone-900">
                      <span className="tabular-nums text-[#14532D]">{m.age}</span>
                      <span>{m.focus}</span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-stone-600">{m.habit}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 border-t border-stone-200 pt-3 flex items-center justify-between text-xs text-stone-500">
          <span>{page.author || 'Redaksi Harmoni Hermina'}</span>
          <span>RS Hermina Arcamanik</span>
        </div>
      </article>
    );
  }

  // 6. WELLNESS SPREAD PAGE
  if (page.layout === 'wellness-spread') {
    return (
      <article className="flex h-full flex-col justify-between bg-[#FBF9F5] p-6 sm:p-8 text-[#1C1917]">
        <div>
          <InteriorHeader />
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-stone-900">
            {page.title}
          </h2>
          <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">{page.subtitle}</p>

          {page.videoUrl && (
            <EditorialVideo
              videoUrl={page.videoUrl}
              title={page.title}
              caption={page.videoCaption}
              isAnimationClone={isAnimationClone}
              className="mt-4"
            />
          )}

          {page.image && (
            <figure className="mt-4">
              <EditorialImage
                src={page.image}
                alt={page.imageAlt}
                fallbackTitle={page.title}
                className="aspect-[16/9] w-full rounded-lg border border-stone-200"
              />
              {page.imageCaption && (
                <figcaption className="mt-2 font-editorial text-xs italic text-stone-500">
                  {page.imageCaption}
                </figcaption>
              )}
            </figure>
          )}

          {page.leadParagraph && (
            <p className="editorial-dropcap mt-4 text-sm leading-relaxed text-stone-700">
              {page.leadParagraph}
            </p>
          )}
          {page.paragraphs?.map((para, idx) => (
            <p key={idx} className="mt-2.5 text-sm leading-relaxed text-stone-700">
              {para}
            </p>
          ))}
        </div>

        {page.highlights && (
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-stone-200 pt-3.5">
            {page.highlights.map((h) => (
              <div key={h.label}>
                <div className="text-xs font-medium text-stone-600">{h.label}</div>
                <div className="mt-0.5 text-xs font-semibold text-[#14532D] tabular-nums">
                  {h.value}
                </div>
              </div>
            ))}
          </div>
        )}
      </article>
    );
  }

  // 7. CULINARY RECIPES PAGE
  if (page.layout === 'culinary-recipes') {
    return (
      <article className="flex h-full flex-col justify-between bg-[#FBF9F5] p-6 sm:p-8 text-[#1C1917]">
        <div>
          <InteriorHeader />
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 items-start">
            <div className="sm:col-span-3">
              <h2 className="font-editorial text-2xl font-semibold text-stone-900">
                {page.title}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-stone-600 leading-relaxed">
                {page.subtitle}
              </p>
            </div>
            {page.image && (
              <EditorialImage
                src={page.image}
                alt={page.imageAlt}
                fallbackTitle={page.title}
                className="sm:col-span-2 aspect-[4/3] w-full rounded-lg border border-stone-200"
              />
            )}
          </div>

          {page.videoUrl && (
            <EditorialVideo
              videoUrl={page.videoUrl}
              title={page.title}
              caption={page.videoCaption}
              isAnimationClone={isAnimationClone}
              className="mt-3"
            />
          )}

          <div className="mt-4 divide-y divide-stone-200 border-t border-stone-200">
            {page.recipes?.map((recipe) => (
              <div key={recipe.name} className="py-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-editorial text-base font-semibold text-stone-900">
                    {recipe.name}
                  </h3>
                  <span className="text-xs font-medium text-[#14532D] tabular-nums shrink-0">
                    {recipe.calories} · Serat {recipe.fiber}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-stone-500">
                  <span>Waktu: {recipe.prepTime}</span>
                  <span aria-hidden="true">·</span>
                  <span>{recipe.highlight}</span>
                </div>
                <p className="mt-1.5 text-xs text-stone-700 leading-relaxed">
                  Bahan: {recipe.ingredients.join(', ')}.
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3 border-t border-stone-200 pt-3 flex items-center justify-between text-xs text-stone-500">
          <span>{page.author}</span>
          <span>Menu Ramah Metabolik</span>
        </div>
      </article>
    );
  }

  // 8. HOSPITAL DIRECTORY PAGE
  if (page.layout === 'hospital-directory') {
    return (
      <article className="flex h-full flex-col justify-between bg-[#FBF9F5] p-6 sm:p-8 text-[#1C1917]">
        <div>
          <InteriorHeader />
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-stone-900">
            {page.title}
          </h2>
          <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">{page.subtitle}</p>

          {page.videoUrl && (
            <EditorialVideo
              videoUrl={page.videoUrl}
              title={page.title}
              caption={page.videoCaption}
              isAnimationClone={isAnimationClone}
              className="mt-3.5"
            />
          )}

          {page.image && (
            <figure className="mt-3.5">
              <EditorialImage
                src={page.image}
                alt={page.imageAlt}
                fallbackTitle={page.title}
                className="aspect-[16/9] w-full rounded-lg border border-stone-200"
              />
            </figure>
          )}

          <div className="mt-4 divide-y divide-stone-200 border-t border-stone-200">
            {page.services?.map((srv) => (
              <div key={srv.name} className="py-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold text-stone-900">{srv.name}</h3>
                  <span className="inline-flex items-center gap-1 text-xs text-[#14532D] font-medium tabular-nums">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {srv.schedule}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-stone-600 leading-relaxed">{srv.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3 border-t border-stone-200 pt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#14532D]" aria-hidden="true" />
            {MAGAZINE_META.hospitalAddress}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-[#14532D] tabular-nums">
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            1500-488
          </span>
        </div>
      </article>
    );
  }

  // 9. ADVERTISEMENT PAGE (selalu diberi label "Iklan")
  if (page.layout === 'advertisement') {
    const ctaUrl = sanitizeLinkUrl(page.ad?.ctaUrl) || '';
    const advertiser = page.ad?.advertiser || 'Mitra Iklan';
    return (
      <article className="flex h-full flex-col justify-between bg-[#F3EFE7] p-6 sm:p-8 text-[#1C1917]">
        <div>
          <div className="flex items-center justify-between gap-3 border-b border-stone-300 pb-3 mb-5">
            <span className="inline-flex items-center rounded border border-stone-400 px-2 py-0.5 text-xs font-semibold uppercase tracking-widest text-stone-700">
              Iklan
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <EditPageButton />
              <span className="text-xs font-medium text-stone-600 tabular-nums">
                Hal. {formattedPageNumber}
              </span>
            </div>
          </div>

          {page.videoUrl && (
            <EditorialVideo
              videoUrl={page.videoUrl}
              title={page.title}
              caption={page.videoCaption}
              isAnimationClone={isAnimationClone}
              className="mb-4"
            />
          )}

          {page.image && (
            <figure className="mb-4">
              <EditorialImage
                src={page.image}
                alt={page.imageAlt}
                fallbackTitle={page.title}
                className="aspect-[4/3] w-full rounded-lg border border-stone-300"
              />
              {page.imageCaption && (
                <figcaption className="mt-2 text-xs text-stone-600">{page.imageCaption}</figcaption>
              )}
            </figure>
          )}

          <p className="text-xs font-semibold uppercase tracking-widest text-stone-600">
            {advertiser}
          </p>
          <h2 className="mt-1 font-editorial text-2xl sm:text-3xl font-semibold leading-tight text-stone-900">
            {page.title}
          </h2>
          {page.subtitle && (
            <p className="mt-1.5 text-sm text-stone-700 leading-relaxed">{page.subtitle}</p>
          )}
          {page.leadParagraph && (
            <p className="mt-3 text-sm text-stone-800 leading-relaxed">{page.leadParagraph}</p>
          )}

          {ctaUrl && (
            <a
              href={ctaUrl}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-4 py-2.5 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] transition-colors"
            >
              <span>{page.ad?.ctaLabel || 'Selengkapnya'}</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">(membuka situs {advertiser} di tab baru)</span>
            </a>
          )}
        </div>

        <p className="mt-4 border-t border-stone-300 pt-3 text-xs text-stone-600">
          Halaman ini adalah iklan dari {advertiser}.
        </p>
      </article>
    );
  }

  // 10. BACK COVER / OFFLINE & ARCHIVE
  return (
    <article className="flex h-full flex-col justify-between bg-[#14532D] p-6 sm:p-8 text-[#FBF9F5]">
      <div>
        <div className="flex items-center justify-between border-b border-white/20 pb-3">
          <span className="text-xs tracking-wide text-[#D6CEBE]">
            {MAGAZINE_META.publicationName} · Hal. {formattedPageNumber}
          </span>
          <button
            type="button"
            onClick={() => onToggleBookmark(page.pageNumber)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/30 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
            {isBookmarked ? 'Tersimpan' : 'Bookmark'}
          </button>
        </div>

        <div className="mt-8">
          <p className="text-xs uppercase tracking-widest text-[#D6CEBE]">Penutup Edisi 04</p>
          <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold leading-tight text-white">
            {page.title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-stone-200">{page.leadParagraph}</p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onOpenOfflineModal}
            className="rounded-lg bg-[#FBF9F5] px-4 py-2.5 text-xs font-semibold text-[#14532D] hover:bg-[#EBE6DF] transition-colors cursor-pointer"
          >
            Kelola Mode Offline
          </button>
          <button
            type="button"
            onClick={onOpenBookmarksDrawer}
            className="rounded-lg border border-white/35 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            Lihat Daftar Bookmark
          </button>
          <button
            type="button"
            onClick={() => onJumpToPage(1)}
            className="rounded-lg border border-white/25 px-4 py-2.5 text-xs font-medium text-[#D6CEBE] hover:text-white transition-colors cursor-pointer"
          >
            Kembali ke Sampul
          </button>
        </div>
      </div>

      <div className="mt-8 border-t border-white/20 pt-4 space-y-2">
        {page.highlights?.map((item) => (
          <div key={item.label} className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
            <span className="text-[#D6CEBE]">{item.label}</span>
            <span className="font-medium text-white tabular-nums">{item.value}</span>
          </div>
        ))}
      </div>
    </article>
  );
};

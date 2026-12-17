import React from 'react';
import {Bookmark, Trash2, X, ArrowRight} from 'lucide-react';
import {MagazinePage} from '../data/magazineEdition';
import {BookmarkEntry} from '../hooks/useBookmarks';
import {useDialogA11y} from '../hooks/useDialogA11y';
import {useConfirm} from './ConfirmDialog';

interface BookmarksDrawerProps {
  isOpen: boolean;
  pages: MagazinePage[];
  onClose: () => void;
  bookmarks: BookmarkEntry[];
  onJumpToPage: (pageNumber: number) => void;
  onUpdateNote: (pageNumber: number, note: string) => void;
  onRemoveBookmark: (pageNumber: number) => void;
  onClearAll: () => void;
}

export const BookmarksDrawer: React.FC<BookmarksDrawerProps> = ({
  isOpen,
  pages,
  onClose,
  bookmarks,
  onJumpToPage,
  onUpdateNote,
  onRemoveBookmark,
  onClearAll,
}) => {
  const dialogRef = useDialogA11y(isOpen, onClose);
  const {confirm, confirmDialog} = useConfirm();

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="flex h-full w-full max-w-md flex-col border-l border-stone-200 bg-[#FBF9F5] shadow-2xl outline-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bookmarks-drawer-title"
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div>
            <h2
              id="bookmarks-drawer-title"
              className="font-editorial text-xl font-semibold text-stone-900"
            >
              Halaman Tersimpan
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 tabular-nums">
              {bookmarks.length} halaman ditandai · Tersimpan di perangkat
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel bookmark"
            className="rounded-lg p-2 text-stone-500 hover:bg-stone-200/60 hover:text-stone-900 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {bookmarks.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-stone-200 bg-[#EBE6DF] text-[#14532D]">
                <Bookmark className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-4 font-editorial text-lg font-medium text-stone-900">
                Belum Ada Bookmark
              </h3>
              <p className="mt-1.5 max-w-xs text-sm text-stone-600 leading-relaxed">
                Ketuk tombol <strong>Bookmark</strong> pada sudut halaman mana pun untuk menyimpan artikel atau resep favorit Anda.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-stone-200">
              {bookmarks.map((entry) => {
                const page = pages.find((p) => p.pageNumber === entry.pageNumber);
                if (!page) return null;
                const savedDate = new Date(entry.savedAt).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                });

                return (
                  <div key={entry.pageNumber} className="py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-stone-500">
                          <span className="font-semibold text-[#14532D] tabular-nums">
                            Hal. {String(page.pageNumber).padStart(2, '0')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{page.section}</span>
                          <span aria-hidden="true">·</span>
                          <span>{savedDate}</span>
                        </div>
                        <h3 className="mt-1 font-editorial text-base font-semibold text-stone-900">
                          {page.title}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(entry.pageNumber)}
                        aria-label={`Hapus bookmark halaman ${entry.pageNumber}`}
                        className="rounded-md p-1.5 text-stone-600 hover:bg-stone-200/70 hover:text-red-700 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5">
                      <label htmlFor={`note-${entry.pageNumber}`} className="sr-only">
                        Catatan pribadi halaman {entry.pageNumber}
                      </label>
                      <input
                        id={`note-${entry.pageNumber}`}
                        type="text"
                        value={entry.note}
                        onChange={(e) => onUpdateNote(entry.pageNumber, e.target.value)}
                        placeholder="Tambahkan catatan pribadi (opsional)..."
                        className="w-full rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-800 placeholder:text-stone-500 focus:border-[#14532D] focus:outline-none"
                      />
                    </div>

                    <div className="mt-2.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToPage(entry.pageNumber);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline underline-offset-4 cursor-pointer"
                      >
                        <span>Buka Halaman</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {bookmarks.length > 0 && (
          <div className="border-t border-stone-200 px-6 py-3.5 flex items-center justify-between bg-[#F3EFE7]">
            <button
              type="button"
              onClick={async () => {
                const ok = await confirm({
                  title: 'Hapus semua bookmark?',
                  message: 'Semua halaman yang ditandai dan catatannya akan dihapus.',
                  confirmLabel: 'Hapus Semua',
                  danger: true,
                });
                if (ok) onClearAll();
              }}
              className="text-xs font-medium text-stone-600 hover:text-red-700 transition-colors cursor-pointer"
            >
              Hapus Semua Bookmark
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#14532D] px-4 py-2 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] transition-colors cursor-pointer"
            >
              Selesai
            </button>
          </div>
        )}
      </div>
      {confirmDialog}
    </div>
  );
};

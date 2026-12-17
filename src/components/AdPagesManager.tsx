import React, {useState} from 'react';
import {Megaphone, Pencil, Plus, Trash2} from 'lucide-react';
import {
  MAX_AUTO_EVERY,
  countAutoSlots,
  isAdPageLive,
  readAdSettings,
  writeAdSettings,
} from '../data/adScheduling';
import {SCHEDULE_STATUS_LABELS, getScheduleStatus} from '../data/ads';
import {MagazinePage} from '../data/magazineEdition';

interface AdPagesManagerProps {
  /** Semua halaman edisi; komponen memilih sendiri yang berjenis iklan. */
  pages: MagazinePage[];
  isLoaded: boolean;
  onAdd: () => void;
  onEdit: (pageNumber: number) => void;
  onDelete: (page: MagazinePage) => void;
  onToggle: (pageNumber: number, enabled: boolean) => void;
}

function statusOf(page: MagazinePage): {label: string; className: string} {
  if (page.ad?.enabled === false) {
    return {label: 'Nonaktif', className: 'bg-stone-200 text-stone-700'};
  }
  const status = getScheduleStatus(page.ad);
  return {
    label: SCHEDULE_STATUS_LABELS[status],
    className:
      status === 'active'
        ? 'bg-green-100 text-green-900'
        : status === 'upcoming'
          ? 'bg-amber-100 text-amber-900'
          : 'bg-stone-200 text-stone-700',
  };
}

/** Pengelolaan halaman iklan penuh: daftar, aktif/nonaktif, dan pengaturan sisip otomatis. */
export const AdPagesManager: React.FC<AdPagesManagerProps> = ({
  pages,
  isLoaded,
  onAdd,
  onEdit,
  onDelete,
  onToggle,
}) => {
  const adPages = pages.filter((p) => p.layout === 'advertisement');
  const autoPoolCount = adPages.filter((p) => p.ad?.auto && isAdPageLive(p)).length;
  const [autoEvery, setAutoEvery] = useState(() => readAdSettings().autoEvery);
  const autoSlots = countAutoSlots(pages, autoEvery);

  const handleAutoChange = (value: number) => {
    setAutoEvery(value);
    writeAdSettings({autoEvery: value});
  };

  return (
    <section
      aria-label="Halaman iklan"
      className="overflow-hidden rounded-lg border border-stone-200 bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-stone-900">Halaman Iklan</h2>
          <p className="text-xs text-stone-600">
            Iklan satu halaman penuh di dalam majalah, berlabel &ldquo;Iklan&rdquo; dan tidak
            masuk daftar isi.
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          disabled={!isLoaded}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tambah Halaman Iklan</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-b border-stone-200 bg-[#FBF9F5] px-4 py-3">
        <label htmlFor="auto-every" className="text-xs font-medium text-stone-700">
          Sisipkan iklan otomatis
        </label>
        <select
          id="auto-every"
          value={autoEvery}
          onChange={(e) => handleAutoChange(Number(e.target.value))}
          className="rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#14532D] focus:outline-none"
        >
          <option value={0}>Mati (pakai posisi tetap)</option>
          {Array.from({length: MAX_AUTO_EVERY - 1}, (_, i) => i + 2).map((n) => (
            <option key={n} value={n}>
              Setiap {n} halaman konten
            </option>
          ))}
        </select>
        <span className="text-xs text-stone-600">
          {autoEvery === 0
            ? 'Iklan bertanda "otomatis" tampil di posisi yang dipilih saat dibuat.'
            : autoPoolCount === 0
              ? 'Belum ada halaman iklan yang tayang otomatis. Centang "Tayang otomatis" pada iklan.'
              : autoSlots === 0
                ? `Edisi terlalu pendek untuk satu slot pun pada pengaturan ini, jadi ${autoPoolCount} iklan otomatis tampil di posisi tetapnya. Perkecil angkanya agar iklan disisipkan.`
                : autoSlots < autoPoolCount
                  ? `Hanya ${autoSlots} slot untuk ${autoPoolCount} iklan: iklan bergilir tiap kunjungan pembaca.`
                  : `${autoSlots} slot terisi bergantian oleh ${autoPoolCount} iklan. Pengaturan langsung berlaku di tampilan pembaca.`}
        </span>
      </div>

      {!isLoaded ? (
        <p className="p-4 text-sm text-stone-600">Memuat halaman iklan…</p>
      ) : adPages.length === 0 ? (
        <p className="p-4 text-sm text-stone-600">Belum ada halaman iklan.</p>
      ) : (
        <ul className="divide-y divide-stone-200">
          {adPages.map((page) => {
            const badge = statusOf(page);
            const enabled = page.ad?.enabled !== false;
            return (
              <li key={page.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Megaphone className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-stone-900">{page.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                    <span className="truncate">{page.ad?.advertiser}</span>
                    <span className={`rounded px-1.5 py-0.5 font-medium ${badge.className}`}>
                      {badge.label}
                    </span>
                    <span className="tabular-nums">
                      {page.ad?.startDate || 'Sekarang'} → {page.ad?.endDate || 'Tanpa batas'}
                    </span>
                    <span className="font-medium text-[#14532D]">
                      {page.ad?.auto ? 'Otomatis' : `Hal. ${page.pageNumber}`}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    aria-label={`Aktifkan halaman iklan ${page.title}`}
                    onClick={() => onToggle(page.pageNumber, !enabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      enabled ? 'bg-[#14532D]' : 'bg-stone-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        enabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(page.pageNumber)}
                    aria-label={`Sunting halaman iklan ${page.title}`}
                    className="inline-flex items-center gap-1 rounded-md border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-[#14532D]/50 hover:text-[#14532D] cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(page)}
                    aria-label={`Hapus halaman iklan ${page.title}`}
                    className="rounded-md p-1.5 text-stone-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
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
  );
};

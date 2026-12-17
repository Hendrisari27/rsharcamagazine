import React, {useState} from 'react';
import {Pencil, Plus, Trash2} from 'lucide-react';
import {SCHEDULE_STATUS_LABELS, getScheduleStatus, validateSchedule} from '../data/ads';
import {BannerAd, BannerInput, useBannerAds} from '../hooks/useBannerAds';
import {useConfirm} from './ConfirmDialog';
import {downscaleImageFile} from '../utils/imageProcessing';
import {sanitizeLinkUrl, validateUploadFile} from '../utils/urlSafety';

type BannerAdsApi = ReturnType<typeof useBannerAds>;

const EMPTY_FORM: BannerInput = {
  advertiser: '',
  linkUrl: '',
  imageAlt: '',
  imageUrl: '',
  imageFile: null,
  keepExistingBlob: false,
  enabled: true,
  startDate: '',
  endDate: '',
};

function statusBadge(banner: BannerAd) {
  if (!banner.enabled) {
    return {label: 'Nonaktif', className: 'bg-stone-200 text-stone-700'};
  }
  const status = getScheduleStatus(banner);
  const className =
    status === 'active'
      ? 'bg-green-100 text-green-900'
      : status === 'upcoming'
        ? 'bg-amber-100 text-amber-900'
        : 'bg-stone-200 text-stone-700';
  return {label: SCHEDULE_STATUS_LABELS[status], className};
}

const inputClass =
  'w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-[#14532D] focus:outline-none';

/** Pengelolaan iklan banner: daftar, aktif/nonaktif, jadwal tayang, dan formulir. */
export const BannerAdManager: React.FC<{api: BannerAdsApi}> = ({api}) => {
  const {banners, isLoaded, saveBanner, deleteBanner, setBannerEnabled} = api;
  const {confirm, confirmDialog} = useConfirm();
  const [form, setForm] = useState<BannerInput | null>(null);
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const openNew = () => {
    setError('');
    setForm({...EMPTY_FORM});
  };

  const openEdit = (banner: BannerAd) => {
    setError('');
    setForm({
      id: banner.id,
      advertiser: banner.advertiser,
      linkUrl: banner.linkUrl,
      imageAlt: banner.imageAlt,
      imageUrl: banner.hasUploadedImage ? '' : banner.imageSrc,
      imageFile: null,
      keepExistingBlob: banner.hasUploadedImage,
      enabled: banner.enabled,
      startDate: banner.startDate ?? '',
      endDate: banner.endDate ?? '',
    });
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const original = e.target.files?.[0];
    if (!original) return;
    const fileError = validateUploadFile(original, 'image');
    if (fileError) {
      setError(fileError);
      e.target.value = '';
      return;
    }
    setError('');
    const file = await downscaleImageFile(original);
    setForm((prev) => (prev ? {...prev, imageFile: file, imageUrl: ''} : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setError('');

    if (!form.advertiser.trim()) {
      setError('Mohon isi nama pengiklan.');
      return;
    }
    const safeLink = sanitizeLinkUrl(form.linkUrl);
    if (safeLink === null) {
      setError('Tautan tujuan tidak valid. Gunakan alamat yang diawali https://');
      return;
    }
    const safeImage = sanitizeLinkUrl(form.imageUrl);
    if (safeImage === null) {
      setError('URL gambar tidak valid. Gunakan alamat yang diawali https://');
      return;
    }
    if (!form.imageFile && !form.keepExistingBlob && !safeImage) {
      setError('Tambahkan gambar banner: unggah berkas atau isi URL gambar.');
      return;
    }
    const scheduleError = validateSchedule({
      startDate: form.startDate || undefined,
      endDate: form.endDate || undefined,
    });
    if (scheduleError) {
      setError(scheduleError);
      return;
    }

    setIsBusy(true);
    try {
      await saveBanner({...form, linkUrl: safeLink, imageUrl: safeImage});
      setForm(null);
    } catch {
      setError('Gagal menyimpan banner ke penyimpanan perangkat.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleDelete = async (banner: BannerAd) => {
    const ok = await confirm({
      title: 'Hapus banner?',
      message: `Banner "${banner.advertiser}" akan dihapus. Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: 'Hapus',
      danger: true,
    });
    if (!ok) return;
    await deleteBanner(banner.id);
  };

  return (
    <section
      aria-label="Iklan banner"
      className="overflow-hidden rounded-lg border border-stone-200 bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-4 py-3">
        <div>
          <h2 className="text-sm font-semibold text-stone-900">Iklan Banner</h2>
          <p className="text-xs text-stone-600">
            Strip iklan di bagian bawah pembaca. Bila ada lebih dari satu yang tayang, tampil
            bergantian.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          disabled={!isLoaded}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tambah Banner</span>
        </button>
      </div>

      {form && (
        <form onSubmit={handleSubmit} className="space-y-3 border-b border-stone-200 bg-[#FBF9F5] p-4">
          <h3 className="text-sm font-semibold text-stone-900">
            {form.id ? 'Sunting Banner' : 'Banner Baru'}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bn-advertiser" className="mb-1 block text-xs font-medium text-stone-700">
                Nama Pengiklan <span className="text-red-700">*</span>
              </label>
              <input
                id="bn-advertiser"
                type="text"
                value={form.advertiser}
                onChange={(e) => setForm({...form, advertiser: e.target.value})}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="bn-link" className="mb-1 block text-xs font-medium text-stone-700">
                Tautan Tujuan (https, opsional)
              </label>
              <input
                id="bn-link"
                type="text"
                inputMode="url"
                value={form.linkUrl}
                onChange={(e) => setForm({...form, linkUrl: e.target.value})}
                placeholder="https://contoh.com/promo"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="bn-file" className="mb-1 block text-xs font-medium text-stone-700">
                Gambar Banner (unggah)
              </label>
              <input
                id="bn-file"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                onChange={handleFile}
                className="block w-full text-xs text-stone-700"
              />
              {form.imageFile && (
                <p className="mt-1 text-xs text-stone-600">Berkas: {form.imageFile.name}</p>
              )}
              {!form.imageFile && form.keepExistingBlob && (
                <p className="mt-1 text-xs text-stone-600">Memakai gambar unggahan yang tersimpan.</p>
              )}
            </div>
            <div>
              <label htmlFor="bn-image-url" className="mb-1 block text-xs font-medium text-stone-700">
                Atau URL Gambar (https)
              </label>
              <input
                id="bn-image-url"
                type="text"
                inputMode="url"
                value={form.imageUrl}
                disabled={Boolean(form.imageFile)}
                onChange={(e) =>
                  setForm({...form, imageUrl: e.target.value, keepExistingBlob: false})
                }
                placeholder="https://contoh.com/banner.jpg"
                className={`${inputClass} disabled:bg-stone-100`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="bn-alt" className="mb-1 block text-xs font-medium text-stone-700">
              Teks Alternatif Gambar
            </label>
            <input
              id="bn-alt"
              type="text"
              value={form.imageAlt}
              onChange={(e) => setForm({...form, imageAlt: e.target.value})}
              placeholder="Deskripsi singkat isi banner"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="bn-start" className="mb-1 block text-xs font-medium text-stone-700">
                Mulai Tayang (opsional)
              </label>
              <input
                id="bn-start"
                type="date"
                value={form.startDate ?? ''}
                onChange={(e) => setForm({...form, startDate: e.target.value})}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="bn-end" className="mb-1 block text-xs font-medium text-stone-700">
                Selesai Tayang (opsional)
              </label>
              <input
                id="bn-end"
                type="date"
                value={form.endDate ?? ''}
                onChange={(e) => setForm({...form, endDate: e.target.value})}
                className={inputClass}
              />
            </div>
            <label className="flex items-end gap-2 pb-2 text-xs font-medium text-stone-700">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({...form, enabled: e.target.checked})}
                className="h-4 w-4 accent-[#14532D]"
              />
              Aktif
            </label>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isBusy}
              className="rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] disabled:opacity-60 cursor-pointer"
            >
              Simpan Banner
            </button>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="rounded-lg border border-stone-300 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-white cursor-pointer"
            >
              Batal
            </button>
          </div>
        </form>
      )}

      {!isLoaded ? (
        <p className="p-4 text-sm text-stone-600">Memuat banner…</p>
      ) : banners.length === 0 ? (
        <p className="p-4 text-sm text-stone-600">Belum ada banner.</p>
      ) : (
        <ul className="divide-y divide-stone-200">
          {banners.map((banner) => {
            const badge = statusBadge(banner);
            return (
              <li key={banner.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                {banner.imageSrc && (
                  <img
                    src={banner.imageSrc}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-10 w-20 shrink-0 rounded border border-stone-200 object-cover"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-stone-900">
                    {banner.advertiser}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                    <span className={`rounded px-1.5 py-0.5 font-medium ${badge.className}`}>
                      {badge.label}
                    </span>
                    <span className="tabular-nums">
                      {banner.startDate || 'Sekarang'} → {banner.endDate || 'Tanpa batas'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={banner.enabled}
                    aria-label={`Aktifkan banner ${banner.advertiser}`}
                    onClick={() => void setBannerEnabled(banner.id, !banner.enabled)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      banner.enabled ? 'bg-[#14532D]' : 'bg-stone-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        banner.enabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(banner)}
                    aria-label={`Sunting banner ${banner.advertiser}`}
                    className="inline-flex items-center gap-1 rounded-md border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:border-[#14532D]/50 hover:text-[#14532D] cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(banner)}
                    aria-label={`Hapus banner ${banner.advertiser}`}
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
      {confirmDialog}
    </section>
  );
};

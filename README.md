# Harmoni Hermina — Majalah Lifestyle

Majalah digital gaya hidup sehat RS Hermina Arcamanik. Aplikasi ini berjalan sepenuhnya di peramban
(React + Vite + Tailwind), bisa dipasang sebagai aplikasi (PWA), dan dibaca offline. Tidak ada server
atau API key.

## Menjalankan

Butuh Node.js 20.19+ atau 22.12+.

```bash
npm install
npm run dev        # http://localhost:3000
npm run dev:lan    # sama, tetapi bisa dibuka dari perangkat lain di jaringan lokal
npm run lint       # pemeriksaan tipe (tsc)
npm run build      # hasil di dist/
npm run preview    # mencoba hasil build, termasuk service worker
```

Service worker dan CSP hanya aktif pada hasil build (`npm run build` lalu `npm run preview`).

## Dua tampilan

| Alamat | Untuk | Isi |
|---|---|---|
| `/` | Pembaca | Majalah memenuhi layar, bookmark, mode offline |
| `/#/admin` | Pengelola | Halaman, iklan, cadangan (login dengan username dan password) |

Akun admin dibuat saat pertama kali membuka `/#/admin`. **Ini bukan keamanan sungguhan:** akun dan data
tersimpan di peramban perangkat yang sama (localStorage dan IndexedDB). Perubahan pengelola tidak otomatis
muncul di perangkat pembaca lain. Untuk konten bersama diperlukan backend.

## Cadangan

Semua konten pengelola hanya ada di peramban. Di tab **Cadangan** pada panel admin tersedia ekspor dan
pemulihan satu berkas JSON (halaman, media, banner, dan pengaturan iklan). Unduh secara berkala.

## Aset

- Gambar bawaan ada di `src/assets/images` dalam format WebP hasil kompresi. Berkas JPG aslinya ada di
  `assets-source/images` (tidak ikut build).
- Font (Playfair Display dan Plus Jakarta Sans) di-host sendiri lewat paket `@fontsource`.

## Deploy

Hasil build adalah situs statis (`dist/`). Letakkan di hosting statis mana pun lewat HTTPS.

- `dist/_headers` dibuat otomatis (format Netlify dan Cloudflare Pages) berisi header keamanan, CSP
  dengan `frame-ancestors`, dan aturan cache: `/assets/*` bersifat `immutable`, sedangkan `sw.js`,
  `index.html`, dan `manifest.webmanifest` tidak boleh di-cache lama. Host lain perlu menerapkan aturan
  yang sama di konfigurasinya.
- Bila aplikasi diletakkan di sub-path, set `BASE_PATH` saat build, misalnya `BASE_PATH=/majalah/`.
- Web Crypto (dipakai untuk hash password admin) dan service worker hanya berfungsi di `localhost` atau HTTPS.
- Versi baru tidak langsung menggantikan yang lama: pengguna diberi pilihan **Muat Ulang** lewat notifikasi.

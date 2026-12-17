import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

/**
 * Lokasi aplikasi di server. Biarkan kosong bila di akar domain; isi misalnya
 * BASE_PATH=/majalah/ bila diletakkan di sub-path (hanya berlaku saat build).
 */
function normalizeBase(raw: string | undefined): string {
  if (!raw) return '/';
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

const BASE = normalizeBase(process.env.BASE_PATH);

// Sumber tunggal untuk CSP: dipasang sebagai <meta> di index.html dan sebagai header HTTP di
// berkas `_headers`. `frame-ancestors` hanya berlaku sebagai header, bukan lewat <meta>.
const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' https: blob: data:",
  "media-src 'self' https: blob:",
  'frame-src https://www.youtube.com https://player.vimeo.com',
  "connect-src 'self'",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
];

/**
 * Hanya pada build produksi: server dev memakai skrip inline (React Refresh) yang akan
 * diblokir CSP. Juga menghasilkan `_headers` (format Netlify / Cloudflare Pages) berisi header
 * keamanan dan aturan cache. Host lain perlu menerapkan aturan yang sama di konfigurasinya.
 */
function securityHeaders(): Plugin {
  const csp = CSP_DIRECTIVES.join('; ');
  return {
    name: 'security-headers',
    apply: 'build',
    transformIndexHtml(html: string): string {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`,
      );
    },
    generateBundle() {
      const source = [
        '/*',
        '  X-Content-Type-Options: nosniff',
        '  Referrer-Policy: strict-origin-when-cross-origin',
        '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
        `  Content-Security-Policy: ${csp}; frame-ancestors 'none'`,
        '',
        `${BASE}assets/*`,
        '  Cache-Control: public, max-age=31536000, immutable',
        '',
        `${BASE}sw.js`,
        '  Cache-Control: no-cache',
        '',
        `${BASE}index.html`,
        '  Cache-Control: no-cache',
        '',
        `${BASE}manifest.webmanifest`,
        '  Cache-Control: no-cache',
        '',
      ].join('\n');
      this.emitFile({type: 'asset', fileName: '_headers', source});
    },
  };
}

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    securityHeaders(),
    VitePWA({
      // Versi baru tidak langsung mengambil alih: pengguna diberi pilihan memuat ulang
      // (lihat src/utils/swUpdate.ts) agar bacaan atau isian yang sedang dibuat tidak terputus.
      registerType: 'prompt',
      includeAssets: [
        'icon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'pwa-maskable-512x512.png',
      ],
      manifest: {
        id: BASE,
        name: 'Harmoni Hermina — Majalah Lifestyle',
        short_name: 'Harmoni',
        description:
          'Majalah digital gaya hidup sehat interaktif RS Hermina Arcamanik dengan fitur bookmark dan baca offline.',
        lang: 'id',
        dir: 'ltr',
        categories: ['health', 'lifestyle', 'magazines'],
        theme_color: '#14532D',
        background_color: '#FBF9F5',
        display: 'standalone',
        orientation: 'any',
        start_url: BASE,
        scope: BASE,
        icons: [
          {src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
          {src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
          {src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
        ],
      },
      workbox: {
        // woff2 didukung semua peramban yang mendukung service worker; berkas .woff hanya cadangan
        globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,jpeg,webp,woff2}'],
        // Halaman pertama langsung dikontrol service worker, bukan setelah muat ulang
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
      devOptions: {
        enabled: false,
        type: 'module',
      },
    }),
  ],
});

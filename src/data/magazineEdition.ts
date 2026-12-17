import coverImage from '../assets/images/cover_hermina_lifestyle_1797478811164.webp';
import nutritionImage from '../assets/images/story_mindful_nutrition_1797478812105.webp';
import pediatricImage from '../assets/images/story_family_pediatric_1797478811652.webp';
import wellnessImage from '../assets/images/story_bandung_wellness_1797478811758.webp';
import herbalImage from '../assets/images/story_nusantara_herbal_1797478812435.webp';
import architectureImage from '../assets/images/hospital_hermina_architecture_1797478809987.webp';
import {sanitizeMediaUrl} from '../utils/urlSafety';
import type {AdSchedule} from './ads';

export const PAGE_LAYOUTS = [
  'cover',
  'toc',
  'feature-photo',
  'feature-story',
  'wellness-spread',
  'culinary-recipes',
  'hospital-directory',
  'multimedia-story',
  'advertisement',
  'back-cover',
] as const;

export type PageLayoutType = (typeof PAGE_LAYOUTS)[number];

export interface AdvertisementInfo extends AdSchedule {
  advertiser: string;
  /** Kosong dianggap aktif. Halaman iklan nonaktif tidak tampil di pembaca. */
  enabled?: boolean;
  /** Ditayangkan otomatis sesuai pengaturan sisip otomatis, bukan di posisi tetap. */
  auto?: boolean;
  ctaLabel?: string;
  ctaUrl?: string;
}

export interface MagazineRecipe {
  name: string;
  prepTime: string;
  calories: string;
  fiber: string;
  highlight: string;
  ingredients: string[];
}

export interface MilestoneItem {
  age: string;
  focus: string;
  habit: string;
}

export interface ServiceItem {
  name: string;
  schedule: string;
  detail: string;
}

export interface MagazinePage {
  pageNumber: number;
  id: string;
  layout: PageLayoutType;
  section: string;
  readTime: string;
  title: string;
  subtitle: string;
  author?: string;
  authorRole?: string;
  image?: string;
  imageMediaId?: string;
  imageAlt?: string;
  imageCaption?: string;
  videoUrl?: string;
  videoMediaId?: string;
  videoCaption?: string;
  leadParagraph?: string;
  paragraphs?: string[];
  pullQuote?: string;
  highlights?: {label: string; value: string}[];
  recipes?: MagazineRecipe[];
  milestones?: MilestoneItem[];
  services?: ServiceItem[];
  ad?: AdvertisementInfo;
  isCustom?: boolean;
}

export type ParsedVideoSource =
  | {kind: 'iframe'; embedUrl: string; provider: 'YouTube' | 'Vimeo'}
  | {kind: 'native'; src: string};

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,}$/;

function extractYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  let id: string | null = null;

  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1] || null;
  } else if (YOUTUBE_HOSTS.has(host)) {
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] === 'watch') {
      id = url.searchParams.get('v');
    } else if (parts[0] === 'embed' || parts[0] === 'shorts') {
      id = parts[1] || null;
    }
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

function extractVimeoId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (host !== 'vimeo.com' && host !== 'www.vimeo.com' && host !== 'player.vimeo.com') {
    return null;
  }
  const parts = url.pathname.split('/').filter(Boolean);
  const candidate = parts[0] === 'video' ? parts[1] : parts[0];
  return candidate && /^\d+$/.test(candidate) ? candidate : null;
}

export function parseVideoSource(rawUrl?: string): ParsedVideoSource | null {
  const safe = sanitizeMediaUrl(rawUrl);
  if (!safe) return null;

  if (safe.startsWith('https:')) {
    let parsedUrl: URL | null = null;
    try {
      parsedUrl = new URL(safe);
    } catch {
      return null;
    }

    const ytId = extractYouTubeId(parsedUrl);
    if (ytId) {
      return {
        kind: 'iframe',
        embedUrl: `https://www.youtube.com/embed/${ytId}?rel=0`,
        provider: 'YouTube',
      };
    }

    const vimeoId = extractVimeoId(parsedUrl);
    if (vimeoId) {
      return {
        kind: 'iframe',
        embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
        provider: 'Vimeo',
      };
    }
  }

  return {kind: 'native', src: safe};
}

export const MAGAZINE_META = {
  publicationName: 'Harmoni Hermina',
  hospitalName: 'RS Hermina Arcamanik',
  hospitalAddress: 'Jl. A.H. Nasution No. 50, Antapani, Bandung 40291',
  editionLabel: 'Edisi 04 · Desember 2026',
  editionTitle: 'Keseimbangan Hidup Modern di Bandung Timur',
  tagline: 'Majalah Gaya Hidup Sehat & Kesejahteraan Keluarga',
};

/**
 * Kunci gambar bawaan yang stabil. Kunci inilah yang disimpan di IndexedDB dan data halaman,
 * sehingga tidak rusak ketika Vite mengganti hash nama berkas pada build berikutnya.
 * Gunakan resolveBundledImage() untuk mendapat URL yang benar saat dirender.
 */
// Kunci tetap memakai nama .jpg lama karena itulah yang tersimpan di data pengguna; berkas
// sebenarnya kini WebP hasil kompresi (asli ada di assets-source/images).
const BUNDLED_IMAGE_URLS: Record<string, string> = {
  '/src/assets/images/cover_hermina_lifestyle_1797478811164.jpg': coverImage,
  '/src/assets/images/story_mindful_nutrition_1797478812105.jpg': nutritionImage,
  '/src/assets/images/story_family_pediatric_1797478811652.jpg': pediatricImage,
  '/src/assets/images/story_bandung_wellness_1797478811758.jpg': wellnessImage,
  '/src/assets/images/story_nusantara_herbal_1797478812435.jpg': herbalImage,
  '/src/assets/images/hospital_hermina_architecture_1797478809987.jpg': architectureImage,
};

export const MAGAZINE_IMAGES = Object.keys(BUNDLED_IMAGE_URLS);

/** Mengubah kunci gambar bawaan menjadi URL hasil bundling; URL lain dikembalikan apa adanya. */
export function resolveBundledImage(src?: string): string | undefined {
  if (!src) return src;
  return BUNDLED_IMAGE_URLS[src] ?? src;
}

export const MAGAZINE_PAGES: MagazinePage[] = [
  {
    pageNumber: 1,
    id: 'cover',
    layout: 'cover',
    section: 'Sampul Utama',
    readTime: 'Edisi Lengkap',
    title: 'Keseimbangan Hidup Modern',
    subtitle:
      'Panduan gaya hidup sehat, nutrisi sadar, tumbuh kembang keluarga, dan kebugaran alam bersama tim dokter RS Hermina Arcamanik.',
    image: '/src/assets/images/cover_hermina_lifestyle_1797478811164.jpg',
    imageAlt: 'Ibu dan anak menikmati pagi tenang di teras bernuansa tropis Bandung Timur',
    highlights: [
      {label: 'Sajian Utama', value: 'Nutrisi Mindful & Ritme Sirkadian'},
      {label: 'Keluarga', value: 'Tumbuh Kembang Anak di Era Digital'},
      {label: 'Kuliner', value: '3 Racikan Nusantara Kaya Antioksidan'},
    ],
  },
  {
    pageNumber: 2,
    id: 'daftar-isi',
    layout: 'toc',
    section: 'Pengantar Redaksi',
    readTime: '2 Menit Baca',
    title: 'Salam Sehat dari Arcamanik',
    subtitle:
      'Merawat kesehatan bukanlah tugas sesaat, melainkan irama keseharian yang hangat, terukur, dan membumi.',
    author: 'Redaksi Medis RS Hermina Arcamanik',
    authorRole: 'Dewan Penyunting Kesehatan Keluarga',
    leadParagraph:
      'Selamat datang di edisi keempat Harmoni Hermina. Tahun ini kami mengajak keluarga Bandung Timur menata kembali kebiasaan harian: mulai dari jam makan selaras ritme tubuh, ruang bermain bebas gawai bagi anak, hingga pilihan gerak ringan di udara sejuk pagi hari.',
    paragraphs: [
      'Seluruh artikel di edisi ini disusun bersama dokter spesialis dan tenaga gizi RS Hermina Arcamanik agar dapat langsung dipraktikkan di rumah—bahkan ketika Anda membacanya tanpa koneksi internet melalui fitur Mode Offline.',
    ],
  },
  {
    pageNumber: 3,
    id: 'nutrisi-mindful-foto',
    layout: 'feature-photo',
    section: 'Nutrisi & Metabolisme',
    readTime: '4 Menit Baca',
    title: 'Nutrisi Mindful & Ritme Sirkadian',
    subtitle:
      'Menyelaraskan jam makan dengan jam biologis tubuh untuk menjaga energi stabil tanpa lonjakan gula darah.',
    author: 'dr. Ratna Dewi, Sp.GK',
    authorRole: 'Dokter Spesialis Gizi Klinik · RS Hermina Arcamanik',
    image: '/src/assets/images/story_mindful_nutrition_1797478812105.jpg',
    imageAlt: 'Sarapan seimbang berisi buah tropis, telur rebus, sayuran hijau, dan seduhan kunyit jahe hangat',
    imageCaption:
      'Fig. 1 — Komposisi sarapan tinggi serat dan protein utuh membantu kestabilan glukosa hingga siang hari.',
    leadParagraph:
      'Banyak orang merasa lelah pada pukul tiga sore bukan karena kurang tidur semata, melainkan akibat pilihan sarapan tinggi gula sederhana yang memicu penurunan energi secara tiba-tiba.',
  },
  {
    pageNumber: 4,
    id: 'nutrisi-mindful-artikel',
    layout: 'feature-story',
    section: 'Nutrisi & Metabolisme',
    readTime: '4 Menit Baca',
    title: 'Aturan Emas Jam Makan Harian',
    subtitle:
      'Tiga langkah sederhana yang direkomendasikan Klinik Gizi RS Hermina Arcamanik untuk pekerja aktif dan keluarga.',
    author: 'dr. Ratna Dewi, Sp.GK',
    authorRole: 'Klinik Gizi RS Hermina Arcamanik',
    leadParagraph:
      'Metabolisme manusia bekerja paling efisien pada pagi hingga awal sore hari. Memindahkan porsi karbohidrat kompleks dan protein utama sebelum pukul 15.00 memberi waktu bagi sistem pencernaan beristirahat optimal di malam hari.',
    paragraphs: [
      'Mulailah pagi dengan hidrasi hangat tanpa pemanis, diikuti kombinasi protein nabati atau hewani bersama sayuran kaya serat. Mengunyah secara perlahan selama minimal 15 menit memberi sinyal kenyang yang akurat ke otak.',
      'Hindari makan berat kurang dari tiga jam sebelum tidur agar hormon melatonin bekerja tanpa gangguan lonjakan insulin malam hari.',
    ],
    pullQuote:
      '“Tubuh kita tidak hanya mencerna apa yang kita makan, tetapi juga kapan dan seberapa tenang kita menikmatinya.”',
    highlights: [
      {label: '07.00 – 08.30', value: 'Sarapan tinggi protein & serat larut (25g protein)'},
      {label: '12.30 – 13.30', value: 'Makan siang piring seimbang ½ sayur & buah'},
      {label: '18.30 – 19.30', value: 'Makan malam ringan mudah cerna sebelum tidur'},
    ],
  },
  {
    pageNumber: 5,
    id: 'tumbuh-kembang-foto',
    layout: 'feature-photo',
    section: 'Ibu, Anak & Keluarga',
    readTime: '5 Menit Baca',
    title: 'Tumbuh Kembang Optimal di Era Digital',
    subtitle:
      'Menghadirkan stimulasi sensorik dan interaksi tatap muka yang memperkaya koneksi saraf anak usia dini.',
    author: 'dr. Aditya Nugraha, Sp.A',
    authorRole: 'Dokter Spesialis Anak · Klinik Tumbuh Kembang',
    image: '/src/assets/images/story_family_pediatric_1797478811652.jpg',
    imageAlt: 'Ayah dan anak melukis cat air bersama di meja kayu dekat jendela terang',
    imageCaption:
      'Fig. 2 — Aktivitas motorik halus seperti melukis dengan kuas melatih koordinasi mata-tangan dan regulasi emosi anak.',
    leadParagraph:
      'Pada lima tahun pertama kehidupan, otak anak membentuk jutaan sambungan sinaps setiap detiknya melalui sentuhan, percakapan dua arah, dan permainan nyata.',
  },
  {
    pageNumber: 6,
    id: 'tumbuh-kembang-artikel',
    layout: 'feature-story',
    section: 'Ibu, Anak & Keluarga',
    readTime: '5 Menit Baca',
    title: 'Peta Stimulasi Bebas Layar per Usia',
    subtitle:
      'Panduan praktis orang tua untuk menjaga keseimbangan waktu layar dan kecerdasan motorik buah hati.',
    author: 'dr. Aditya Nugraha, Sp.A',
    authorRole: 'Klinik Tumbuh Kembang RS Hermina Arcamanik',
    leadParagraph:
      'Mengelola paparan gawai bukanlah tentang larangan kaku, melainkan menciptakan ritual keluarga yang lebih menarik daripada layar kaca. Dua puluh menit bermain tanpa gangguan ponsel sudah cukup membangun rasa aman anak.',
    paragraphs: [
      'Di Klinik Tumbuh Kembang RS Hermina Arcamanik, kami sering menjumpai anak usia prasekolah yang terlambat bicara karena minimnya interaksi responsif di rumah. Membacakan buku bergambar sebelum tidur tetap menjadi investasi bahasa terbaik.',
    ],
    milestones: [
      {
        age: '0 – 18 Bulan',
        focus: 'Sensorik & Kelekatan',
        habit: 'Tanpa layar; perbanyak tummy time dan respons suara orang tua.',
      },
      {
        age: '1,5 – 3 Tahun',
        focus: 'Motorik Halus & Bahasa',
        habit: 'Bermain balok kayu, melukis jari, dan menamai benda sekitar.',
      },
      {
        age: '3 – 6 Tahun',
        focus: 'Sosial & Imajinasi',
        habit: 'Permainan peran, bersepeda sore, batas layar maksimal 45 menit/hari.',
      },
    ],
  },
  {
    pageNumber: 7,
    id: 'kebugaran-bandung-timur',
    layout: 'wellness-spread',
    section: 'Kebugaran & Mental',
    readTime: '4 Menit Baca',
    title: 'Gerak Pagi di Udara Sejuk Bandung Timur',
    subtitle:
      'Mengapa jalan cepat 30 menit di ruang hijau lebih efektif menurunkan hormon stres dibanding olahraga intens larut malam.',
    author: 'dr. Hendra Wijaya, Sp.JP',
    authorRole: 'Dokter Spesialis Jantung & Pembuluh Darah',
    image: '/src/assets/images/story_bandung_wellness_1797478811758.jpg',
    imageAlt: 'Warga berolahraga peregangan dan jalan pagi di jalur taman pinus berkabut saat matahari terbit',
    imageCaption:
      'Fig. 3 — Cahaya matahari pagi antara pukul 06.30–08.00 membantu sintesis vitamin D sekaligus menjaga tekanan darah.',
    leadParagraph:
      'Warga Bandung Timur memiliki keistimewaan akses menuju kawasan hijau Arcamanik hingga kaki perbukitan Manglayang. Paparan cahaya alami pagi hari langsung menurunkan kadar kortisol dan memperbaiki kualitas tidur malam berikutnya.',
    paragraphs: [
      'Untuk pemula maupun lansia, olahraga berimpak rendah seperti jalan cepat (brisk walking) 150 menit per minggu sudah cukup menjaga elastisitas pembuluh darah dan kapasitas paru tanpa membebani sendi lutut.',
    ],
    highlights: [
      {label: 'Durasi Ideal', value: '30 menit / hari · 5 kali seminggu'},
      {label: 'Zona Detak Jantung', value: '55% – 70% detak jantung maksimal'},
      {label: 'Waktu Terbaik', value: '06.00 – 08.00 WIB sebelum terik matahari'},
    ],
  },
  {
    pageNumber: 8,
    id: 'dapur-sehat-nusantara',
    layout: 'culinary-recipes',
    section: 'Kuliner Sehat',
    readTime: '5 Menit Baca',
    title: 'Dapur Sehat Nusantara: Racikan Antioksidan',
    subtitle:
      'Mengolah rempah lokal Jawa Barat menjadi sajian harian rendah gula tambahan namun kaya senyawa anti-inflamasi.',
    author: 'Tim Instalasi Gizi RS Hermina Arcamanik',
    authorRole: 'Unit Kuliner Medis & Edukasi Nutrisi',
    image: '/src/assets/images/story_nusantara_herbal_1797478812435.jpg',
    imageAlt: 'Sajian ikan panggang dengan urap sayuran hijau dan sekaraf jamu kunyit asem serai segar',
    imageCaption:
      'Fig. 4 — Kombinasi kurkumin dari kunyit, omega-3 ikan, dan serat sayuran kukus menekan peradangan kronis.',
    recipes: [
      {
        name: 'Infusi Kunyit Asem Serai Hangat',
        prepTime: '12 Menit',
        calories: '48 kkal',
        fiber: '1,4 g',
        highlight: 'Anti-inflamasi alami tanpa gula pasir',
        ingredients: ['4 cm kunyit segar iris tipis', '2 batang serai memarkan', '1 sdm asam jawa + perasan jeruk nipis'],
      },
      {
        name: 'Ikan Panggang Sambal Urap Kemangi',
        prepTime: '25 Menit',
        calories: '360 kkal',
        fiber: '6,8 g',
        highlight: 'Tinggi Omega-3 & kalsium nabati',
        ingredients: ['150 g fillet ikan kembung/salmon', 'Kacang panjang & bayam kukus', 'Kelapa parut muda kukus bumbu kencur'],
      },
      {
        name: 'Beras Merah Kukus Daun Pandan',
        prepTime: '30 Menit',
        calories: '215 kkal',
        fiber: '3,5 g',
        highlight: 'Indeks glikemik rendah untuk energi tahan lama',
        ingredients: ['100 g beras merah organik', '2 lembar daun pandan simpul', 'Sedikit minyak zaitun extra virgin'],
      },
    ],
  },
  {
    pageNumber: 9,
    id: 'direktori-hermina-arcamanik',
    layout: 'hospital-directory',
    section: 'Layanan Unggulan',
    readTime: '3 Menit Baca',
    title: 'Mendampingi Setiap Tahap Sehat Anda',
    subtitle:
      'Mengenal fasilitas terpadu RS Hermina Arcamanik yang dirancang dengan kenyamanan ruang penyembuhan ramah keluarga.',
    image: '/src/assets/images/hospital_hermina_architecture_1797478809987.jpg',
    imageAlt: 'Ruang tunggu layanan kesehatan modern berlapis kayu hangat dengan taman penyembuhan hijau',
    imageCaption:
      'Fig. 5 — Tata ruang berlimpah cahaya alami mendukung ketenangan pasien dan keluarga selama masa pemulihan.',
    leadParagraph:
      'Berlokasi strategis di jalur utama Bandung Timur, RS Hermina Arcamanik mengintegrasikan layanan spesialis ibu dan anak, penyakit dalam, kardiologi, hingga rehabilitasi medik di bawah satu atap yang hangat dan mudah diakses.',
    services: [
      {
        name: 'Klinik Tumbuh Kembang Anak (KTK)',
        schedule: 'Senin – Sabtu · 08.00 – 17.00 WIB',
        detail: 'Terapi wicara, okupasi, dan evaluasi perkembangan anak terpadu.',
      },
      {
        name: 'Poliklinik Gizi Klinik & Laktasi',
        schedule: 'Senin – Jumat · 09.00 – 16.00 WIB',
        detail: 'Konsultasi menu metabolik, MPASI sehat, dan pendampingan menyusui.',
      },
      {
        name: 'Poli Eksekutif & Medical Check-Up',
        schedule: 'Senin – Sabtu · 07.30 – 15.00 WIB',
        detail: 'Pemeriksaan preventif jantung, metabolik, dan skrining keluarga.',
      },
      {
        name: 'Instalasi Gawat Darurat (IGD) & Kebidanan',
        schedule: 'Buka 24 Jam Setiap Hari',
        detail: 'Penanganan cepat darurat medis dan persalinan aman siap siaga.',
      },
    ],
  },
  {
    pageNumber: 10,
    id: 'penutup-arsip',
    layout: 'back-cover',
    section: 'Catatan Pembaca',
    readTime: 'Arsip Edisi',
    title: 'Simpan Edisi Ini untuk Dibaca Kapan Saja',
    subtitle:
      'Harmoni Hermina hadir sebagai teman perjalanan sehat keluarga Anda—dapat disimpan per halaman melalui Bookmark maupun diunduh utuh untuk Mode Offline.',
    leadParagraph:
      'Terima kasih telah membaca Harmoni Hermina Edisi 04. Gunakan menu Bookmark untuk menandai resep atau panduan dokter favorit Anda, dan aktifkan Mode Offline agar seluruh halaman tetap terbuka sempurna saat bepergian tanpa sinyal internet.',
    highlights: [
      {label: 'Alamat', value: 'Jl. A.H. Nasution No. 50, Arcamanik, Bandung'},
      {label: 'Call Center Hermina', value: '1500-488'},
      {label: 'Layanan Darurat', value: 'IGD 24 Jam · Pendaftaran Poliklinik Eksekutif'},
    ],
  },
];

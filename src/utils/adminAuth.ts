/**
 * Login admin untuk panel pengelola.
 *
 * PENTING: aplikasi ini tidak punya server, jadi akun admin (username + hash password)
 * tersimpan di peramban perangkat ini. Ini menahan pembaca awam, tetapi bukan keamanan
 * sungguhan: siapa pun dengan akses ke perangkat/peramban yang sama dapat menghapus data
 * situs lalu membuat akun baru. Untuk akses multi-perangkat yang aman dibutuhkan
 * autentikasi di server.
 */

const ACCOUNT_KEY = 'hermina_admin_account_v2';
const LEGACY_KEY = 'hermina_admin_passcode_v1';
const SESSION_KEY = 'hermina_admin_session_v2';
const THROTTLE_KEY = 'hermina_admin_throttle_v1';

export const MIN_PASSWORD_LENGTH = 8;
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000; // 8 jam
const MAX_FREE_ATTEMPTS = 5;
const BASE_LOCK_MS = 30 * 1000;
const MAX_LOCK_MS = 15 * 60 * 1000;

/**
 * `iterations` kosong berarti akun lama (SHA-256 satu putaran). Akun lama otomatis
 * di-hash ulang dengan PBKDF2 saat berhasil login.
 */
interface StoredAccount {
  username: string;
  salt: string;
  hash: string;
  iterations?: number;
}

const PBKDF2_ITERATIONS = 210_000;

interface Throttle {
  failures: number;
  lockedUntil: number;
}

export type LoginResult =
  | {ok: true}
  | {ok: false; reason: 'invalid' | 'locked' | 'no-account'; lockedSeconds?: number};

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPassword(
  password: string,
  salt: string,
  iterations: number | undefined,
): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Peramban ini tidak mendukung Web Crypto. Buka lewat localhost atau HTTPS.');
  }
  const encoder = new TextEncoder();

  // Format lama: satu kali SHA-256 atas "salt:password"
  if (!iterations) {
    return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(`${salt}:${password}`)));
  }

  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations},
    key,
    256,
  );
  return toHex(bits);
}

async function buildAccount(username: string, password: string): Promise<StoredAccount> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const hash = await hashPassword(password, salt, PBKDF2_ITERATIONS);
  return {username, salt, hash, iterations: PBKDF2_ITERATIONS};
}
function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

function readAccount(): StoredAccount | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<StoredAccount>;
      if (typeof p.username === 'string' && typeof p.salt === 'string' && typeof p.hash === 'string') {
        return {
          username: p.username,
          salt: p.salt,
          hash: p.hash,
          iterations: typeof p.iterations === 'number' && p.iterations > 0 ? p.iterations : undefined,
        };
      }
    }
    // Migrasi dari versi lama yang hanya memakai passcode: username "admin"
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const p = JSON.parse(legacy) as {salt?: unknown; hash?: unknown};
      if (typeof p.salt === 'string' && typeof p.hash === 'string') {
        return {username: 'admin', salt: p.salt, hash: p.hash};
      }
    }
  } catch {
    // Data rusak dianggap tidak ada akun
  }
  return null;
}

function writeAccount(account: StoredAccount): void {
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
}

function readThrottle(): Throttle {
  try {
    const p = JSON.parse(localStorage.getItem(THROTTLE_KEY) || '{}') as Partial<Throttle>;
    return {
      failures: typeof p.failures === 'number' ? p.failures : 0,
      lockedUntil: typeof p.lockedUntil === 'number' ? p.lockedUntil : 0,
    };
  } catch {
    return {failures: 0, lockedUntil: 0};
  }
}

function writeThrottle(t: Throttle): void {
  localStorage.setItem(THROTTLE_KEY, JSON.stringify(t));
}

function startSession(): void {
  sessionStorage.setItem(SESSION_KEY, String(Date.now() + SESSION_DURATION_MS));
}

export function hasAdminAccount(): boolean {
  return readAccount() !== null;
}

export function getAdminUsername(): string | null {
  return readAccount()?.username ?? null;
}

export function isAdminSessionActive(): boolean {
  try {
    const expiry = Number(sessionStorage.getItem(SESSION_KEY));
    return Number.isFinite(expiry) && expiry > Date.now();
  } catch {
    return false;
  }
}

export function endAdminSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Abaikan
  }
}

/** Membuat akun admin pertama. Gagal bila akun sudah ada. */
export async function createAdminAccount(username: string, password: string): Promise<void> {
  if (hasAdminAccount()) throw new Error('Akun admin sudah dibuat.');
  const name = username.trim();
  if (name.length < 3) throw new Error('Username minimal 3 karakter.');
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password minimal ${MIN_PASSWORD_LENGTH} karakter.`);
  }
  writeAccount(await buildAccount(name, password));
  startSession();
}

export async function loginAdmin(username: string, password: string): Promise<LoginResult> {
  const account = readAccount();
  if (!account) return {ok: false, reason: 'no-account'};

  const throttle = readThrottle();
  const now = Date.now();
  if (throttle.lockedUntil > now) {
    return {
      ok: false,
      reason: 'locked',
      lockedSeconds: Math.ceil((throttle.lockedUntil - now) / 1000),
    };
  }

  const hash = await hashPassword(password, account.salt, account.iterations);
  const isValid =
    normalizeUsername(username) === normalizeUsername(account.username) && hash === account.hash;

  if (isValid) {
    // Tingkatkan akun lama ke PBKDF2 selagi password asli tersedia
    if (!account.iterations) {
      writeAccount(await buildAccount(account.username, password));
    }
    writeThrottle({failures: 0, lockedUntil: 0});
    startSession();
    return {ok: true};
  }

  const failures = throttle.failures + 1;
  let lockedUntil = 0;
  if (failures >= MAX_FREE_ATTEMPTS) {
    const steps = failures - MAX_FREE_ATTEMPTS;
    lockedUntil = now + Math.min(BASE_LOCK_MS * 2 ** steps, MAX_LOCK_MS);
  }
  writeThrottle({failures, lockedUntil});
  return lockedUntil
    ? {ok: false, reason: 'locked', lockedSeconds: Math.ceil((lockedUntil - now) / 1000)}
    : {ok: false, reason: 'invalid'};
}

export async function changeAdminPassword(current: string, next: string): Promise<void> {
  const account = readAccount();
  if (!account) throw new Error('Akun admin tidak ditemukan.');
  if (next.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password baru minimal ${MIN_PASSWORD_LENGTH} karakter.`);
  }
  if ((await hashPassword(current, account.salt, account.iterations)) !== account.hash) {
    throw new Error('Password saat ini salah.');
  }
  writeAccount(await buildAccount(account.username, next));
}

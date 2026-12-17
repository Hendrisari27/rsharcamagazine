import {createHash} from 'node:crypto';
import {describe, expect, it} from 'vitest';
import {
  changeAdminPassword,
  createAdminAccount,
  endAdminSession,
  getAdminUsername,
  hasAdminAccount,
  isAdminSessionActive,
  loginAdmin,
} from './adminAuth';

describe('akun admin', () => {
  it('belum ada akun pada awalnya dan login ditolak', async () => {
    expect(hasAdminAccount()).toBe(false);
    expect(await loginAdmin('admin', 'apa-saja')).toEqual({ok: false, reason: 'no-account'});
  });

  it('memvalidasi username dan password saat membuat akun', async () => {
    await expect(createAdminAccount('ab', 'password-panjang')).rejects.toThrow(/Username/);
    await expect(createAdminAccount('admin', 'pendek')).rejects.toThrow(/Password/);
    expect(hasAdminAccount()).toBe(false);
  });

  it('membuat akun baru dengan PBKDF2 dan memulai sesi', async () => {
    await createAdminAccount('Admin', 'rahasia123');
    expect(hasAdminAccount()).toBe(true);
    expect(getAdminUsername()).toBe('Admin');
    expect(isAdminSessionActive()).toBe(true);
    const stored = JSON.parse(localStorage.getItem('hermina_admin_account_v2')!);
    expect(stored.iterations).toBe(210_000);
    expect(stored.hash).toHaveLength(64);
    await expect(createAdminAccount('lain', 'password-lain')).rejects.toThrow(/sudah/);
  });

  it('login: username tidak peka huruf besar, password salah ditolak, sesi bisa diakhiri', async () => {
    await createAdminAccount('Admin', 'rahasia123');
    endAdminSession();
    expect(isAdminSessionActive()).toBe(false);
    expect(await loginAdmin('bukan', 'rahasia123')).toEqual({ok: false, reason: 'invalid'});
    expect((await loginAdmin('admin', 'salah')).ok).toBe(false);
    expect((await loginAdmin('ADMIN', 'rahasia123')).ok).toBe(true);
    expect(isAdminSessionActive()).toBe(true);
  });

  it('mengunci sementara setelah 5 percobaan gagal', async () => {
    await createAdminAccount('admin', 'rahasia123');
    for (let i = 0; i < 5; i++) await loginAdmin('admin', 'salah');
    const result = await loginAdmin('admin', 'rahasia123');
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({reason: 'locked'});
  });

  it('akun lama (SHA-256) tetap bisa masuk lalu otomatis ditingkatkan ke PBKDF2', async () => {
    const salt = 'abcd';
    const hash = createHash('sha256').update(`${salt}:oldpass99`).digest('hex');
    localStorage.setItem('hermina_admin_passcode_v1', JSON.stringify({salt, hash}));
    expect((await loginAdmin('admin', 'oldpass99')).ok).toBe(true);
    const upgraded = JSON.parse(localStorage.getItem('hermina_admin_account_v2')!);
    expect(upgraded.iterations).toBe(210_000);
    expect((await loginAdmin('admin', 'oldpass99')).ok).toBe(true);
  });

  it('ganti password memeriksa password lama dan panjang minimum', async () => {
    await createAdminAccount('admin', 'rahasia123');
    await expect(changeAdminPassword('salah', 'passwordbaru1')).rejects.toThrow(/saat ini salah/);
    await expect(changeAdminPassword('rahasia123', 'pendek')).rejects.toThrow(/minimal/);
    await changeAdminPassword('rahasia123', 'passwordbaru1');
    expect((await loginAdmin('admin', 'rahasia123')).ok).toBe(false);
    expect((await loginAdmin('admin', 'passwordbaru1')).ok).toBe(true);
  });
});

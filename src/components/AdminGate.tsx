import React, {useEffect, useState} from 'react';
import {Lock} from 'lucide-react';
import {
  MIN_PASSWORD_LENGTH,
  createAdminAccount,
  hasAdminAccount,
  loginAdmin,
} from '../utils/adminAuth';

interface AdminGateProps {
  onUnlock: () => void;
}

export const AdminGate: React.FC<AdminGateProps> = ({onUnlock}) => {
  const [isSetup, setIsSetup] = useState(() => !hasAdminAccount());
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [lockedSeconds, setLockedSeconds] = useState(0);

  // Hitung mundur saat login dikunci sementara
  useEffect(() => {
    if (lockedSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockedSeconds((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockedSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (isSetup) {
      if (password !== confirm) {
        setError('Konfirmasi password tidak sama.');
        return;
      }
    }

    setIsBusy(true);
    try {
      if (isSetup) {
        await createAdminAccount(username, password);
        onUnlock();
        return;
      }

      const result = await loginAdmin(username, password);
      if (result.ok) {
        onUnlock();
      } else if (result.reason === 'locked') {
        setLockedSeconds(result.lockedSeconds ?? 30);
        setError('Terlalu banyak percobaan gagal. Coba lagi setelah hitung mundur selesai.');
      } else if (result.reason === 'no-account') {
        setIsSetup(true);
      } else {
        setError('Username atau password salah.');
      }
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan.');
    } finally {
      setIsBusy(false);
    }
  };

  const isLocked = lockedSeconds > 0;

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FBF9F5] p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-xl border border-stone-200 bg-white p-6 shadow-sm"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14532D]/10 text-[#14532D]">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="mt-3 font-editorial text-2xl font-semibold text-stone-900">
          {isSetup ? 'Buat Akun Admin' : 'Masuk Admin'}
        </h1>
        <p className="mt-1 text-xs text-stone-600">
          {isSetup
            ? 'Belum ada akun admin di perangkat ini. Buat username dan password pengelola.'
            : 'Masuk untuk mengelola halaman dan iklan Harmoni Hermina.'}
        </p>

        <label htmlFor="admin-username" className="mt-4 block text-xs font-medium text-stone-700">
          Username
        </label>
        <input
          id="admin-username"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || isLocked ? 'admin-error' : undefined}
          type="text"
          autoComplete="username"
          autoFocus
          required
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
        />

        <label htmlFor="admin-password" className="mt-3 block text-xs font-medium text-stone-700">
          Password
        </label>
        <input
          id="admin-password"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || isLocked ? 'admin-error' : undefined}
          type="password"
          autoComplete={isSetup ? 'new-password' : 'current-password'}
          required
          minLength={isSetup ? MIN_PASSWORD_LENGTH : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
        />

        {isSetup && (
          <>
            <p className="mt-1 text-xs text-stone-600">
              Minimal {MIN_PASSWORD_LENGTH} karakter.
            </p>
            <label
              htmlFor="admin-password-confirm"
              className="mt-3 block text-xs font-medium text-stone-700"
            >
              Ulangi Password
            </label>
            <input
              id="admin-password-confirm"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || isLocked ? 'admin-error' : undefined}
              type="password"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-[#14532D] focus:outline-none"
            />
          </>
        )}

        {(error || isLocked) && (
          <p id="admin-error" role="alert" className="mt-3 text-xs font-medium text-red-700">
            {error}
            {isLocked && ` (${lockedSeconds} detik)`}
          </p>
        )}

        <button
          type="submit"
          disabled={isBusy || isLocked}
          className="mt-4 w-full rounded-lg bg-[#14532D] py-2.5 text-xs font-semibold text-[#FBF9F5] hover:bg-[#0F3F22] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {isSetup ? 'Buat Akun & Masuk' : 'Masuk'}
        </button>

        <a
          href="#/"
          className="mt-3 block text-center text-xs text-stone-600 hover:text-[#14532D] hover:underline underline-offset-4"
        >
          Kembali ke tampilan pembaca
        </a>
      </form>
    </div>
  );
};

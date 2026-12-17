import {lazy, Suspense, useEffect} from 'react';
import ReaderApp from './ReaderApp';
import {UpdateNotice} from './components/UpdateNotice';
import {useHashRoute} from './hooks/useHashRoute';

// Panel pengelola hanya dimuat saat dibuka lewat "#/admin".
const AdminApp = lazy(() => import('./AdminApp'));

const READER_TITLE = document.title;

export default function App() {
  const route = useHashRoute();

  // Judul dokumen mengikuti tampilan: berguna bagi pembaca layar dan riwayat peramban
  useEffect(() => {
    document.title = route === 'admin' ? 'Panel Pengelola — Harmoni Hermina' : READER_TITLE;
  }, [route]);

  return (
    <>
      {route === 'admin' ? (
        <Suspense
          fallback={<div className="p-6 text-sm text-stone-600">Memuat panel pengelola…</div>}
        >
          <AdminApp />
        </Suspense>
      ) : (
        <ReaderApp />
      )}
      <UpdateNotice />
    </>
  );
}
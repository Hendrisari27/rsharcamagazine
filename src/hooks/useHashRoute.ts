import {useEffect, useState} from 'react';

export type AppRoute = 'reader' | 'admin';

function readRoute(): AppRoute {
  return window.location.hash.replace(/^#\/?/, '').startsWith('admin') ? 'admin' : 'reader';
}

/** Rute sederhana berbasis hash: "#/admin" untuk pengelola, selain itu tampilan pembaca. */
export function useHashRoute(): AppRoute {
  const [route, setRoute] = useState<AppRoute>(() => readRoute());

  useEffect(() => {
    const handleChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', handleChange);
    return () => window.removeEventListener('hashchange', handleChange);
  }, []);

  return route;
}

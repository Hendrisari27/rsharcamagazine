import {useEffect, useState} from 'react';
import {AD_SETTINGS_STORAGE_KEY, AdSettings, readAdSettings} from '../data/adScheduling';

/** Pengaturan iklan; mengikuti perubahan dari tab lain (misalnya panel admin) tanpa muat ulang. */
export function useAdSettings(): AdSettings {
  const [settings, setSettings] = useState<AdSettings>(() => readAdSettings());

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === AD_SETTINGS_STORAGE_KEY || e.key === null) setSettings(readAdSettings());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return settings;
}

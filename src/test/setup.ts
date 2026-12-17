import {IDBFactory} from 'fake-indexeddb';
import {beforeEach} from 'vitest';

/**
 * Lingkungan uji berbasis Node: menyediakan sebagian API peramban yang dipakai modul data
 * (penyimpanan lokal, IndexedDB, FileReader). Tidak ada DOM.
 */
function createStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => Array.from(map.keys())[index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, String(value)),
  };
}

function define(name: string, value: unknown): void {
  Object.defineProperty(globalThis, name, {value, configurable: true, writable: true});
}

class TestFileReader {
  result: string | null = null;
  error: Error | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;

  readAsDataURL(blob: Blob): void {
    blob
      .arrayBuffer()
      .then((buffer) => {
        this.result = `data:${blob.type};base64,${Buffer.from(buffer).toString('base64')}`;
        this.onload?.();
      })
      .catch((error: Error) => {
        this.error = error;
        this.onerror?.();
      });
  }
}

define('window', globalThis);
define('FileReader', TestFileReader);

beforeEach(() => {
  define('localStorage', createStorage());
  define('sessionStorage', createStorage());
  // Database bersih untuk setiap pengujian
  define('indexedDB', new IDBFactory());
});

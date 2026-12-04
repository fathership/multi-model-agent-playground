// Çalıştırma geçmişi: tarayıcıda IndexedDB (sunucuya gitmez).
import type { RunConfig, RunEvent } from '@sandbox/core/shared';

export type RunStatus = 'running' | 'done' | 'error' | 'stopped';

export interface RunRecord {
  id: string;
  startedAt: number;
  question: string;
  config: RunConfig;
  events: RunEvent[];
  status: RunStatus;
  text?: string;
  tokens?: number;
  cost?: number;
  seconds?: number;
  warnings?: number;
}

const STORE = 'runs';
const MAX = 50;

/** Geçmiş deposu. Sandbox 'sbx', simülasyon 'sim' veritabanını kullanır (birbirine karışmaz). */
export function createHistory(DB: string) {
const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const tx = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const r = fn(db.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
};

const h = {
  async list(): Promise<RunRecord[]> {
    const all = await tx<RunRecord[]>('readonly', (s) => s.getAll());
    return all.sort((a, b) => b.startedAt - a.startedAt);
  },
  async put(r: RunRecord) {
    await tx('readwrite', (s) => s.put(r));
    const all = await h.list();
    for (const old of all.slice(MAX)) await h.remove(old.id);
  },
  remove: (id: string) => tx('readwrite', (s) => s.delete(id)),
  clear: () => tx('readwrite', (s) => s.clear()),
};
return h;
}

export const history = createHistory('sbx');

export function download(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

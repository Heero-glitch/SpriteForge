/** Persistência em IndexedDB. Os Uint8ClampedArray são gravados nativamente. */
import { migrate } from '../core/frames';
import type { Palette, Project } from '../core/types';

const NAME = 'spriteforge';
type Store = 'projects' | 'palettes' | 'settings';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('projects', { keyPath: 'id' });
      req.result.createObjectStore('palettes', { keyPath: 'id' });
      req.result.createObjectStore('settings');
    };
    req.onsuccess = () => {
      req.result.onclose = () => { opening = null; };
      resolve(req.result);
    };
    req.onerror = () => { opening = null; reject(req.error); };
  });
  return opening;
}

async function run<T>(store: Store, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = op(tx.objectStore(store));
    // Só resolve quando a transação é confirmada em disco.
    tx.oncomplete = () => resolve(req.result as T);
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

export const saveProject = (p: Project) => run<void>('projects', 'readwrite', (s) => s.put(p));
export const loadProject = async (id: string) => {
  const p = await run<Project | undefined>('projects', 'readonly', (s) => s.get(id));
  return p && migrate(p);
};
export const listProjects = async () =>
  (await run<Project[]>('projects', 'readonly', (s) => s.getAll())).map(migrate).sort((a, b) => b.updatedAt - a.updatedAt);
export const removeProject = (id: string) => run<void>('projects', 'readwrite', (s) => s.delete(id));

export const savePalette = (p: Palette) => run<void>('palettes', 'readwrite', (s) => s.put(p));
export const listPalettes = () => run<Palette[]>('palettes', 'readonly', (s) => s.getAll());
export const removePalette = (id: string) => run<void>('palettes', 'readwrite', (s) => s.delete(id));

export const setSetting = (key: string, value: unknown) => run<void>('settings', 'readwrite', (s) => s.put(value, key));
export const getSetting = <T>(key: string) => run<T | undefined>('settings', 'readonly', (s) => s.get(key));

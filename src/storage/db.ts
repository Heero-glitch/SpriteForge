/** Persistência em IndexedDB. Projetos são gravados em partes (ver pack.ts). */
import { migrate } from '../core/frames';
import type { Palette, Project } from '../core/types';
import { compress, pack, unpack, type Packed } from './pack';

const NAME = 'spriteforge';
type Store = 'projects' | 'cels' | 'palettes' | 'settings';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result, has = (s: string) => db.objectStoreNames.contains(s);
      if (!has('projects')) db.createObjectStore('projects', { keyPath: 'id' });
      if (!has('palettes')) db.createObjectStore('palettes', { keyPath: 'id' });
      if (!has('settings')) db.createObjectStore('settings');
      if (!has('cels')) db.createObjectStore('cels'); // chave: [projeto, imagem]
    };
    req.onsuccess = () => {
      req.result.onclose = () => { opening = null; };
      req.result.onversionchange = () => { req.result.close(); opening = null; };
      resolve(req.result);
    };
    req.onerror = () => { opening = null; reject(req.error); };
  });
  return opening;
}

const range = (id: string) => IDBKeyRange.bound([id], [id, []]);

/** Executa uma transação e só resolve quando ela é confirmada em disco. */
async function transact<T>(stores: Store[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => () => T): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const result = work(tx);
    tx.oncomplete = () => { try { resolve(result()); } catch (e) { reject(e); } };
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

const run = <T>(store: Store, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest) =>
  transact([store], mode, (tx) => { const req = op(tx.objectStore(store)); return () => req.result as T; });

export function saveProject(p: Project): Promise<void> {
  const { record, cels } = pack(p);
  return transact(['projects', 'cels'], 'readwrite', (tx) => {
    const store = tx.objectStore('cels');
    // As chaves gravadas são lidas na própria transação: não há estado que possa divergir.
    const keys = store.getAllKeys(range(p.id));
    keys.onsuccess = () => {
      const stored = new Set((keys.result as string[][]).map((k) => k[1]));
      for (const [id, data] of cels) if (!stored.has(id)) store.put(compress(data), [p.id, id]);
      for (const id of stored) if (!cels.has(id)) store.delete([p.id, id]);
      tx.objectStore('projects').put(record);
    };
    return () => {};
  });
}

type Saved = Project | Packed;

/** Projetos gravados antes da versão 1.4 estão inteiros em um só registro. */
async function hydrate(record: Saved): Promise<Project> {
  if (!('packed' in record)) return migrate(record);
  const stored = await transact(['cels'], 'readonly', (tx) => {
    const store = tx.objectStore('cels');
    const keys = store.getAllKeys(range(record.id)), values = store.getAll(range(record.id));
    return () => new Map((keys.result as string[][]).map((k, i) => [k[1], values.result[i] as Uint8Array]));
  });
  return unpack(record, stored);
}

export const loadProject = async (id: string) => {
  const r = await run<Saved | undefined>('projects', 'readonly', (s) => s.get(id));
  return r && hydrate(r);
};

export async function listProjects(): Promise<Project[]> {
  const records = await run<Saved[]>('projects', 'readonly', (s) => s.getAll());
  const out: Project[] = [];
  // Um projeto danificado não impede a abertura dos demais.
  for (const r of records) {
    try { out.push(await hydrate(r)); } catch (e) { console.warn('Projeto ilegível', r.id, e); }
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

export const removeProject = (id: string) => transact(['projects', 'cels'], 'readwrite', (tx) => {
  tx.objectStore('projects').delete(id);
  tx.objectStore('cels').delete(range(id));
  return () => {};
});

export const savePalette = (p: Palette) => run<void>('palettes', 'readwrite', (s) => s.put(p));
export const listPalettes = () => run<Palette[]>('palettes', 'readonly', (s) => s.getAll());
export const removePalette = (id: string) => run<void>('palettes', 'readwrite', (s) => s.delete(id));

export const setSetting = (key: string, value: unknown) => run<void>('settings', 'readwrite', (s) => s.put(value, key));
export const getSetting = <T>(key: string) => run<T | undefined>('settings', 'readonly', (s) => s.get(key));

import { openDB, type IDBPDatabase } from 'idb'

export const DB_NAME = 'kays-fitness-app'
/** Erhöhen und unten einen Migrationsschritt ergänzen, sobald sich das Datenschema ändert. */
export const DB_VERSION = 1
export const STORES = ['equipment', 'exercises', 'plans', 'sessions', 'measurements'] as const
export type StoreName = (typeof STORES)[number]

let dbp: Promise<IDBPDatabase> | null = null
export const db = () => (dbp ??= openDB(DB_NAME, DB_VERSION, {
  upgrade(d, from) {
    if (from < 1) {
      for (const s of STORES) d.createObjectStore(s, { keyPath: 'id' })
      d.createObjectStore('photos') // id → Blob
      d.createObjectStore('meta') // 'settings' → Settings
    }
  },
}))

/** Reaktive Vue-Proxys lassen sich nicht direkt in IndexedDB ablegen. */
export const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v))

export const getAll = async <T>(s: StoreName) => (await db()).getAll(s) as Promise<T[]>
export const put = async (s: StoreName, v: object) => { const c = plain(v); await (await db()).put(s, c) }
export const remove = async (s: StoreName, id: string) => { await (await db()).delete(s, id) }
export const getMeta = async <T>(k: string) => (await db()).get('meta', k) as Promise<T | undefined>
export const putMeta = async (k: string, v: unknown) => { const c = plain(v); await (await db()).put('meta', c, k) }
export const getPhoto = async (id: string) => (await db()).get('photos', id) as Promise<Blob | undefined>
export const putPhoto = async (id: string, b: Blob) => { await (await db()).put('photos', b, id) }
export const deletePhoto = async (id: string) => { await (await db()).delete('photos', id) }
export const allPhotos = async () => {
  const d = await db()
  const keys = (await d.getAllKeys('photos')) as string[]
  return Promise.all(keys.map(async (id) => ({ id, blob: (await d.get('photos', id)) as Blob })))
}

export interface Snapshot {
  settings: object
  stores: Record<StoreName, { id: string }[]>
  photos: { id: string; blob: Blob }[]
}
/** Ersetzt alles in einer einzigen Transaktion: entweder vollständig oder gar nicht. */
export async function replaceAll(s: Snapshot) {
  const tx = (await db()).transaction([...STORES, 'photos', 'meta'], 'readwrite')
  const jobs: Promise<unknown>[] = []
  for (const n of STORES) {
    jobs.push(tx.objectStore(n).clear())
    for (const r of s.stores[n]) jobs.push(tx.objectStore(n).put(plain(r)))
  }
  jobs.push(tx.objectStore('photos').clear())
  for (const p of s.photos) jobs.push(tx.objectStore('photos').put(p.blob, p.id))
  jobs.push(tx.objectStore('meta').clear(), tx.objectStore('meta').put(plain(s.settings), 'settings'))
  await Promise.all([...jobs, tx.done])
}

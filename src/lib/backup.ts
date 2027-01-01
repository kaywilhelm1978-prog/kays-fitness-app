import type { Session } from '../types'
import { STORES, type Snapshot, type StoreName } from './db'
import { exerciseVolume, sidesOf, STATUS_LABEL, statusOf } from './calc'
import { defaultSettings } from '../data/seed'
import { migrate, SCHEMA_VERSION, type Tables } from '../data/migrate'

/** Sicherungen tragen dieselbe Version wie das Datenschema. */
export const BACKUP_VERSION = SCHEMA_VERSION

interface BackupFile {
  app: 'kays-fitness-app'
  version: number
  exportedAt: string
  settings: object
  stores: Record<StoreName, { id: string }[]>
  photos: { id: string; type: string; base64: string }[]
}

const toBase64 = async (b: Blob) => {
  const u = new Uint8Array(await b.arrayBuffer())
  let s = ''
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(s)
}

export async function createBackup(s: Snapshot): Promise<string> {
  const f: BackupFile = {
    app: 'kays-fitness-app', version: BACKUP_VERSION, exportedAt: new Date().toISOString(),
    settings: s.settings, stores: s.stores,
    photos: await Promise.all(s.photos.map(async (p) => ({ id: p.id, type: p.blob.type, base64: await toBase64(p.blob) }))),
  }
  return JSON.stringify(f)
}

export function parseBackup(text: string): Snapshot {
  let f: BackupFile
  try { f = JSON.parse(text) } catch { throw new Error('Die Datei ist kein gültiges JSON.') }
  if (f?.app !== 'kays-fitness-app') throw new Error('Die Datei stammt nicht aus dieser App.')
  if (!(f.version >= 1 && f.version <= BACKUP_VERSION)) throw new Error('Die Sicherung stammt aus einer neueren App-Version.')
  const need: Record<StoreName, string[]> = {
    equipment: ['settings', 'primary'], exercises: ['primary'], plans: ['workouts'], sessions: ['exercises'], measurements: [],
  }
  for (const n of STORES) {
    const rows = f.stores?.[n]
    if (!Array.isArray(rows) || rows.some((r) => typeof r?.id !== 'string' || need[n].some((k) => !Array.isArray((r as never)[k]))))
      throw new Error(`Die Sicherung ist beschädigt (Bereich „${n}“).`)
  }
  if (!f.stores.plans.length) throw new Error('Die Sicherung enthält keinen Trainingsplan.')
  return {
    settings: { ...defaultSettings(), ...f.settings },
    stores: migrate(f.stores as unknown as Tables, f.version) as unknown as Snapshot['stores'],
    photos: (f.photos ?? []).map((p) => ({
      id: p.id, blob: new Blob([Uint8Array.from(atob(p.base64), (c) => c.charCodeAt(0))], { type: p.type }),
    })),
  }
}

/** Semikolon + Dezimalkomma + BOM: öffnet sich in deutschem Excel ohne Import-Assistent. */
export function sessionsToCsv(sessions: Session[]): string {
  const n = (v: number | null | undefined) => (v == null ? '' : String(Math.round(v * 100) / 100).replace('.', ','))
  const q = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const rows: string[][] = [[
    'Datum', 'Training', 'Ort', 'Dauer (min)', 'Übung', 'Gerät', 'Status', 'Satz', 'Seite', 'Gewicht (kg)', 'Wiederholungen', 'Sekunden', 'Erledigt',
    'Volumen Übung (kg)', 'Cardio (min)', 'Widerstand', 'km/h', 'Steigung (%)', 'Distanz (km)', 'kcal',
    'Kraftreserve (RIR)', 'Technik', 'Notiz Übung', 'Beschwerden', 'Notiz Training',
  ]]
  for (const s of sessions) for (const e of s.exercises) {
    const head = [s.date, s.title, s.location === 'home' ? 'Zuhause' : 'Studio', n(s.durationMin), e.name, e.equipmentName, STATUS_LABEL[statusOf(e, true)]]
    const tail = [n(e.rir), e.technique === 'clean' ? 'sauber' : e.technique === 'shaky' ? 'unsauber' : '', e.note, e.complaint, s.notes]
    const c = e.cardio
    if (c) rows.push([...head, '', '', '', '', '', e.done ? 'ja' : 'nein', '', n(c.minutes), n(c.resistance), n(c.speed), n(c.incline), n(c.distance), n(c.kcal), ...tail])
    else e.sets.forEach((x, i) => sidesOf(x).forEach((v, k) => rows.push([...head, String(i + 1), x.right ? (k ? 'rechts' : 'links') : '', n(v.weight),
      e.timed ? '' : n(v.reps), e.timed ? n(v.reps) : '', x.done ? 'ja' : 'nein', i || k ? '' : n(exerciseVolume(e)), '', '', '', '', '', '', ...tail])))
  }
  return '\ufeff' + rows.map((r) => r.map(q).join(';')).join('\r\n')
}

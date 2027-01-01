import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { openDB } from 'idb'
import { useData } from '../src/stores/data'
import { migrate, type Tables } from '../src/data/migrate'
import { parseBackup } from '../src/lib/backup'
import { MUSCLES } from '../src/types'

const v1 = () => JSON.parse(readFileSync('tests/v1-snapshot.json', 'utf8'))
const row = (id: string, perSide: string, primary: string[], weight: number) => ({
  id: `e-${id}`, exerciseId: id, name: 'Alter Name', kind: 'strength', equipmentId: 'mid-row', equipmentName: 'G', primary, secondary: [], perSide, repsMin: 10, repsMax: 12,
  sets: [{ weight, reps: 12, done: true }, { weight, reps: 9, done: false }], cardio: null, done: false, skipped: false, note: 'n', complaint: 'c',
})
const sess = (id: string, status: string) => ({ id, status, workoutId: 'mi', planName: 'P', title: 'T', location: 'studio', date: '2026-12-30', startedAt: 1, finishedAt: 2, activeMs: 3, lastActivityAt: 4,
  durationMin: 61, volume: 1092, restSeconds: null, exercises: [row('mid-row', '', ['Rücken'], 71), row('trizeps-einarmig', 'je Arm', ['Trizeps'], 10), row('eigen', '', ['Schultern'], 5)], notes: 'x', archived: false })

/** Stand aus Version 1 mit eigenen Änderungen. */
function used() {
  const d = v1()
  d.exercises.find((e: any) => e.id === 'preacher-curl').name = 'Mein Curl'
  d.exercises.find((e: any) => e.id === 'mid-row').primary = ['Rücken', 'Bizeps']
  d.exercises.push({ id: 'eigen', name: 'Cable Crunch', kind: 'strength', equipmentId: null, primary: ['Bauch'], secondary: [], perSide: '', hint: 'eigen', archived: false })
  d.equipment[0].photo = 'db:foto1'; d.equipment[0].notes = 'Sitz 4'
  d.plans[0].workouts[0].items[1].startWeight = 47.5
  return { ...d, sessions: [sess('s1', 'done'), sess('s2', 'active')], measurements: [{ id: 'm', date: '2026-12-30', weight: 88, waist: null, chest: null, armLeft: null, armRight: null }] }
}
function check(t: Tables, old: any) {
  const ex = new Map(t.exercises.map((e) => [e.id, e]))
  expect(t.exercises).toHaveLength(50) // 22 + eigene Übung + 28 neue, davon eine bereits selbst angelegt
  expect(ex.get('preacher-curl')!.name).toBe('Mein Curl'); expect(ex.get('preacher-curl')!.steps.length).toBeGreaterThan(2)
  expect(ex.get('lat-pulldown')!.name).toBe('Lat Pulldown mit breitem Griff')
  expect(ex.get('mid-row')!.primary).toEqual(['Latissimus', 'Oberer Rücken', 'Bizeps'])
  expect(ex.has('cable-crunch')).toBe(false); expect(ex.get('eigen')!.hint).toBe('eigen'); expect(ex.get('abdominal-crunch')!.alternatives[0]).toBe('eigen')
  for (const x of [...t.exercises, ...t.equipment, ...t.sessions.flatMap((s) => s.exercises)]) for (const m of [...x.primary, ...x.secondary]) expect(MUSCLES).toContain(m)
  expect(t.equipment.find((e) => e.id === old.equipment[0].id)).toMatchObject({ photo: 'db:foto1', notes: 'Sitz 4', step: null })
  expect(t.plans[0].workouts.slice(0, 3)).toEqual(old.plans[0].workouts.slice(0, 3))
  expect(t.plans[0].workouts[3].items.map((i) => i.exerciseId)).toEqual(['kb-hammer-curl', 'kb-rudern', 'kb-goblet-squat'])
  const s = t.sessions.find((x) => x.id === 's1')!, o = old.sessions[0]
  for (const k of ['date', 'durationMin', 'volume', 'notes', 'title'] as const) expect(s[k]).toBe(o[k])
  s.exercises.forEach((e, i) => {
    expect(e).toMatchObject({ name: 'Alter Name', note: 'n', complaint: 'c' })
    expect(e.sets.map(({ weight, reps, done }) => ({ weight, reps, done }))).toEqual(o.exercises[i].sets)
  })
  expect(s.exercises[1].sets[0].right).toEqual({ weight: 10, reps: 12 }); expect(s.exercises[0].sets[0].right).toBe(null)
  expect(t.measurements).toEqual(old.measurements)
}

it('Datenbank aus Version 1 wird beim Öffnen vollständig übernommen', async () => {
  const old = used()
  const d = await openDB('kays-fitness-app', 1, { upgrade(x) { for (const s of ['equipment', 'exercises', 'plans', 'sessions', 'measurements']) x.createObjectStore(s, { keyPath: 'id' }); x.createObjectStore('photos'); x.createObjectStore('meta') } })
  for (const s of ['equipment', 'exercises', 'plans', 'sessions', 'measurements']) for (const r of old[s]) await d.put(s, r)
  await d.put('meta', { ...old.settings, name: 'Test', weightStep: 1.25 }, 'settings'); await d.put('photos', new Blob(['x']), 'foto1')
  d.close()
  setActivePinia(createPinia()); const data = useData(); await data.load()
  expect(data.error).toBe('')
  expect(data.settings).toMatchObject({ name: 'Test', weightStep: 1.25, trackRir: true, catalogView: 'list' })
  expect(data.active?.id).toBe('s2')
  const snap = await data.snapshot()
  expect(snap.photos).toHaveLength(1)
  check(snap.stores as unknown as Tables, old)
})
it('Sicherung aus Version 1 wird beim Einspielen umgestellt', () => {
  const { settings, ...stores } = used()
  check(parseBackup(JSON.stringify({ app: 'kays-fitness-app', version: 1, settings, stores, photos: [] })).stores as unknown as Tables, used())
})
it('geänderte Heimtrainings bleiben unangetastet, aktuelle Daten werden nicht erneut umgestellt', () => {
  const old = used(); old.plans[0].workouts[3].items[2].sets = 4
  const t = migrate(old as Tables, 1)
  expect(t.plans[0].workouts[3]).toEqual(old.plans[0].workouts[3])
  expect(migrate(t, 2)).toBe(t)
})

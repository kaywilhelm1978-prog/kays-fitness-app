import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { seedExercises, seedPlan } from '../src/data/seed'
import * as c from '../src/lib/calc'
import * as d from '../src/lib/dates'
import { createBackup, parseBackup, sessionsToCsv } from '../src/lib/backup'
import type { Session, SessionExercise } from '../src/types'
import { useData } from '../src/stores/data'
import { useTraining } from '../src/stores/training'
import * as idb from '../src/lib/db'

const entry = (w: number, reps: number[], o: Partial<SessionExercise> = {}): SessionExercise => ({
  id: c.uid(), exerciseId: 'mid-row', name: 'Mid Row', kind: 'strength', equipmentId: 'mid-row', equipmentName: 'Nautilus Nitro Mid Row',
  primary: ['Rücken'], secondary: ['Bizeps'], perSide: '', repsMin: 10, repsMax: 12,
  sets: reps.map((r) => ({ weight: w, reps: r, done: true })), cardio: null, done: true, skipped: false, note: '', complaint: '', ...o,
})
const session = (date: string, exercises: SessionExercise[], o: Partial<Session> = {}): Session => ({
  id: c.uid(), status: 'done', workoutId: 'mi', planName: 'P', title: 'Rücken & Bizeps', location: 'studio', date, startedAt: d.parseIso(date).getTime(), finishedAt: 1,
  activeMs: 0, lastActivityAt: 0, durationMin: 60, volume: c.sessionVolume({ exercises }), restSeconds: null, exercises, notes: '', archived: false, ...o,
})

describe('Datum', () => {
  it('Woche beginnt montags, auch über Jahres- und Zeitumstellungsgrenzen', () => {
    expect(d.mondayOf('2027-01-03')).toBe('2026-12-28')
    expect(d.mondayOf('2027-01-04')).toBe('2027-01-04')
    expect(d.addDays('2027-03-27', 2)).toBe('2027-03-29')
    expect(d.addDays('2027-10-30', 2)).toBe('2027-11-01')
    expect(d.weekdayOf('2027-01-03')).toBe(7)
  })
})

describe('Berechnung', () => {
  it('liest deutsche Zahlen', () => {
    expect([c.parseNum('71,5'), c.parseNum('71.5'), c.parseNum(''), c.parseNum('abc'), c.parseNum('-3')]).toEqual([71.5, 71.5, null, undefined, undefined])
  })
  it('Volumen zählt nur erledigte Sätze und einseitige Übungen doppelt', () => {
    const e = entry(10, [10, 10]); e.sets[1].done = false
    expect(c.exerciseVolume(e)).toBe(100)
    expect(c.exerciseVolume({ ...e, perSide: 'je Arm' })).toBe(200)
  })
  it('Heimtraining bleibt bei 10 bis 15 Minuten', () => {
    const m = c.estimateMinutes(seedPlan().workouts[3], new Map(seedExercises().map((e) => [e.id, e])), 90)
    expect(m).toBeGreaterThanOrEqual(10); expect(m).toBeLessThanOrEqual(15)
  })
  it('alle Planübungen existieren im Katalog', () => {
    const ids = new Set(seedExercises().map((e) => e.id))
    for (const w of seedPlan().workouts) for (const i of w.items) expect(ids.has(i.exerciseId)).toBe(true)
  })
  it('übernimmt die letzten Werte', () => {
    const item = seedPlan().workouts[1].items[2]
    expect(c.buildSets(item, null).map((s) => s.weight)).toEqual([71, 71, 71])
    expect(c.buildSets(item, entry(75, [12, 11])).map((s) => [s.weight, s.reps, s.done])).toEqual([[75, 12, false], [75, 11, false], [75, 11, false]])
  })
  it('schlägt Steigerung nur nach zwei vollen Trainings ohne Beschwerden vor', () => {
    const full = () => entry(71, [12, 12, 12])
    const s = (...l: Session[]) => c.suggestWeight(l, 'mid-row', 12, 3, 2.5)
    expect(s(session('2027-01-06', [full()]))).toBe(null)
    expect(s(session('2027-01-13', [full()]), session('2027-01-06', [full()]))).toBe(73.5)
    expect(s(session('2027-01-13', [full()]), session('2027-01-06', [entry(71, [12, 12, 10])]))).toBe(null)
    expect(s(session('2027-01-13', [entry(71, [12, 12, 12], { complaint: 'Schulter' })]), session('2027-01-06', [full()]))).toBe(null)
  })
  it('bildet Zeiträume ohne Lücken', () => {
    expect(c.buckets(7, '2027-01-10', null)).toHaveLength(7)
    expect(c.buckets(30, '2027-01-10', null)[0].from).toBe('2026-12-07')
    expect(c.buckets(0, '2027-03-10', '2025-11-20').map((b) => b.from).slice(0, 3)).toEqual(['2025-11-01', '2025-12-01', '2026-01-01'])
    expect(c.inRange('2027-01-03', 7, '2027-01-10')).toBe(false)
    expect(c.inRange('2027-01-04', 7, '2027-01-10')).toBe(true)
  })
  it('Bestleistung: höchstes Gewicht, dann mehr Wiederholungen', () => {
    const b = c.personalBests([session('2027-01-13', [entry(75, [10])]), session('2027-01-06', [entry(75, [8]), entry(71, [12])])])
    expect(b).toMatchObject([{ weight: 75, reps: 10, date: '2027-01-13' }])
  })
})

describe('Sicherung', () => {
  it('Export und Import sind verlustfrei, inklusive Foto', async () => {
    const snap = { settings: { name: 'Kay' }, stores: { equipment: [], exercises: [], plans: [seedPlan()], sessions: [session('2027-01-06', [entry(71, [12])])], measurements: [] },
      photos: [{ id: 'x', blob: new Blob([new Uint8Array([0, 255, 128])], { type: 'image/jpeg' }) }] }
    const back = parseBackup(await createBackup(snap))
    expect(back.stores).toEqual(snap.stores)
    expect([...new Uint8Array(await back.photos[0].blob.arrayBuffer())]).toEqual([0, 255, 128])
  })
  it('lehnt fremde und beschädigte Dateien ab', () => {
    for (const t of ['x', '{}', 'null', '{"app":"kays-fitness-app","version":1}', '{"app":"kays-fitness-app","version":99}']) expect(() => parseBackup(t)).toThrow()
  })
  it('CSV mit Semikolon, Dezimalkomma und Maskierung', () => {
    const rows = sessionsToCsv([session('2027-01-06', [entry(71.5, [12], { note: 'eng; "gut"' })])]).split('\r\n')
    expect(rows[1]).toContain(';71,5;12;ja;858;'); expect(rows[1]).toContain('"eng; ""gut"""')
  })
})

describe('Speicher', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('speichert laufendes Training, setzt es fort und schützt die Historie vor Planänderungen', async () => {
    const data = useData(); await data.load()
    const t = useTraining()
    t.start(data.plan.workouts[1])
    const row = t.session!.exercises.find((e) => e.exerciseId === 'mid-row')!
    t.editWeight(row, 0, 80); t.toggleSet(row, 0); await nextTick()
    await new Promise((r) => setTimeout(r, 30))

    setActivePinia(createPinia())
    const d2 = useData(); await d2.load()
    const t2 = useTraining()
    const r2 = t2.session!.exercises.find((e) => e.exerciseId === 'mid-row')!
    expect(r2.sets.map((s) => [s.weight, s.done])).toEqual([[80, true], [80, false], [80, false]])
    t2.toggleSet(r2, 1); t2.toggleSet(r2, 2)
    expect(r2.done).toBe(true)
    const s = (await t2.finish(55))!
    expect(s.volume).toBe(80 * 36)

    const w = d2.plan.workouts[1]; w.title = 'Anders'; w.items = []
    d2.exById.get('mid-row')!.name = 'Umbenannt'
    await d2.upsert('plans', d2.plan)
    const stored = (await idb.getAll<Session>('sessions')).filter((x) => x.id === s.id)
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ status: 'done', title: 'Rücken & Bizeps', durationMin: 55 })
    expect(stored[0].exercises.find((e) => e.exerciseId === 'mid-row')!.name).toBe('Mid Row')
  })
  it('verworfenes Training taucht nicht wieder auf', async () => {
    const data = useData(); await data.load(); await data.reset()
    const t = useTraining(); t.start(data.plan.workouts[0]); await nextTick(); await t.discard()
    await new Promise((r) => setTimeout(r, 30))
    expect(await idb.getAll('sessions')).toHaveLength(0)
  })
})

import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { seedEquipment, seedExercises, seedPlan } from '../src/data/seed'
import * as c from '../src/lib/calc'
import * as d from '../src/lib/dates'
import { createBackup, parseBackup, sessionsToCsv } from '../src/lib/backup'
import { alternativesFor } from '../src/lib/alternatives'
import * as a from '../src/lib/analysis'
import { isFull, limitHint } from '../src/lib/planning'
import { validVideo } from '../src/lib/labels'
import type { Session, SessionExercise } from '../src/types'
import { useData } from '../src/stores/data'
import { useTraining } from '../src/stores/training'
import * as idb from '../src/lib/db'

const entry = (w: number, reps: number[], o: Partial<SessionExercise> = {}): SessionExercise => ({
  id: c.uid(), exerciseId: 'mid-row', name: 'Mid Row', kind: 'strength', equipmentId: 'mid-row', equipmentName: 'Nautilus Nitro Mid Row',
  primary: ['Latissimus'], secondary: ['Bizeps'], perSide: '', repsMin: 10, repsMax: 12,
  sets: reps.map((r) => ({ weight: w, reps: r, done: true, right: null })), cardio: null, done: true, skipped: false, note: '', complaint: '',
  pattern: 'pull', timed: false, itemId: null, replacedBy: null, rir: null, technique: null, ...o,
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
  it('Volumen zählt nur erledigte Sätze, links und rechts getrennt, Haltezeiten nicht', () => {
    const e = entry(10, [10, 10]); e.sets[1].done = false
    expect(c.exerciseVolume(e)).toBe(100)
    e.sets[0].right = { weight: 8, reps: 10 }
    expect(c.exerciseVolume(e)).toBe(180)
    expect(c.exerciseVolume({ ...e, timed: true })).toBe(0)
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
    const s = (...l: Session[]) => c.suggestWeight(l, 'mid-row', 12, 3, (w) => c.nextWeight(w, undefined, 2.5))
    expect(s(session('2027-01-06', [full()]))).toBe(null)
    expect(s(session('2027-01-13', [full()]), session('2027-01-06', [full()]))).toBe(73.5)
    expect(s(session('2027-01-13', [full()]), session('2027-01-06', [entry(71, [12, 12, 10])]))).toBe(null)
    expect(s(session('2027-01-13', [entry(71, [12, 12, 12], { complaint: 'Schulter' })]), session('2027-01-06', [full()]))).toBe(null)
    // Beschwerden zählen auch, wenn die Übung deshalb ausgelassen wurde
    expect(s(session('2027-01-20', [entry(71, [], { complaint: 'Schulter', done: false, skipped: true })]), session('2027-01-13', [full()]), session('2027-01-06', [full()]))).toBe(null)
    expect(s(session('2027-01-13', [entry(71, [12, 12, 12], { rir: 1 })]), session('2027-01-06', [full()]))).toBe(null)
    expect(s(session('2027-01-13', [entry(71, [12, 12, 12], { technique: 'shaky' })]), session('2027-01-06', [full()]))).toBe(null)
    expect(s(session('2027-01-13', [entry(71, [12, 12, 12], { rir: 2, technique: 'clean' })]), session('2027-01-06', [full()]))).toBe(73.5)
    const weak = full(); weak.sets[2].right = { weight: 71, reps: 9 }
    expect(s(session('2027-01-13', [weak]), session('2027-01-06', [full()]))).toBe(null)
  })
  it('Gewichtsschritt folgt dem Gerät und erfindet keine Gewichte', () => {
    const kb = seedEquipment().find((e) => e.id === 'kettlebell')!
    expect(c.nextWeight(12, kb, 2.5)).toBe(null)
    expect(c.nextWeight(12, { ...kb, weights: [16, 12] }, 2.5)).toBe(16)
    expect(c.nextWeight(40, { ...kb, weights: [], step: 5 }, 2.5)).toBe(45)
  })
  it('unterscheidet alle sechs Zustände', () => {
    const e = entry(10, [10, 10], { done: false }); e.sets[1].done = false
    expect(c.statusOf(e)).toBe('active'); expect(c.statusOf(e, true)).toBe('aborted'); expect(c.statusOf({ ...e, skipped: true })).toBe('aborted')
    const fresh = { ...e, sets: e.sets.map((x) => ({ ...x, done: false })) }
    expect(c.statusOf(fresh)).toBe('planned'); expect(c.statusOf(fresh, true)).toBe('skipped'); expect(c.statusOf({ ...fresh, skipped: true })).toBe('skipped')
    expect(c.statusOf({ ...e, done: true })).toBe('done'); expect(c.statusOf({ ...e, replacedBy: 'x' })).toBe('replaced')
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

describe('Katalog', () => {
  const all = seedExercises(), ids = new Set(all.map((e) => e.id))
  it('ist vollständig, ohne Duplikate und ohne erfundene Geräte oder Videos', () => {
    expect(all).toHaveLength(50); expect(ids.size).toBe(50)
    expect(new Set(all.map((e) => e.name.toLowerCase())).size).toBe(50)
    const eq = new Set(seedEquipment().map((e) => e.id))
    for (const e of all) {
      expect(e.equipmentId === null || eq.has(e.equipmentId), e.id).toBe(true)
      expect(e.primary.length && e.steps.length && e.mistakes.length && e.breathing && e.safety && e.description && e.nameEn, e.id).toBeTruthy()
      expect([...e.primary, ...e.secondary].every(Boolean), e.id).toBe(true)
      expect(e.primary.some((m) => e.secondary.includes(m)), e.id).toBe(false)
      expect(e.alternatives.every((x) => ids.has(x) && x !== e.id), e.id).toBe(true)
      expect(e.video).toBe('')
    }
  })
  it.each([
    ['chest-press', ['brustpresse-kabel']], ['pectoral-fly', ['cable-fly']], ['mid-row', ['t-bar-row', 'rudern-kabel-einarmig']], ['lat-pulldown', ['lat-pulldown-eng']],
    ['preacher-curl', ['bizeps-kabel', 'hammer-curl-kabel']], ['rear-deltoid', ['face-pull']], ['overhead-press', ['seitheben-kabel']], ['trizeps-seil', ['trizeps-einarmig']],
    ['trizeps-stange', ['trizeps-einarmig']], ['abdominal-crunch', ['cable-crunch']], ['kniebeugen', ['kb-goblet-squat', 'reverse-lunges']],
  ])('%s bietet die gewünschten Alternativen zuerst an', (id, want) => {
    expect(alternativesFor(all.find((e) => e.id === id)!, all, null).slice(0, want.length).map((x) => x.exercise.id)).toEqual(want)
  })
  it('kennzeichnet gleiche und ähnliche Muskelgruppen und achtet auf den Ort', () => {
    const get = (id: string) => alternativesFor(all.find((e) => e.id === id)!, all, null)
    expect(get('chest-press')[0].same).toBe(true)
    expect(get('overhead-press').find((x) => x.exercise.id === 'seitheben-kabel')!.same).toBe(false)
    const home = alternativesFor(all.find((e) => e.id === 'kb-goblet-squat')!, all, 'home').map((x) => x.exercise)
    expect(home.every((e) => e.place !== 'studio')).toBe(true)
    for (const id of ['kb-rdl', 'kb-deadlift', 'reverse-lunges', 'glute-bridge']) expect(home.some((e) => e.id === id), id).toBe(true)
  })
  it('Startplan hält alle Grenzen ein', () => {
    const m = new Map(all.map((e) => [e.id, e]))
    for (const w of seedPlan().workouts) expect(limitHint(w, m, 90)).toBe('')
    expect(seedPlan().workouts[3].items.map((i) => i.exerciseId)).toEqual(['kb-hammer-curl', 'kb-rudern', 'kb-goblet-squat'])
    expect(isFull(seedPlan().workouts[3])).toBe(true)
  })
  it('nimmt nur echte Weblinks als Video an', () => {
    expect(['', 'https://example.com/a', 'javascript:alert(1)', 'abc'].map(validVideo)).toEqual([true, true, false, false])
  })
})

describe('Analyse', () => {
  const ss = ['2027-01-04', '2027-01-08', '2027-01-11', '2027-01-15'].map((x) => session(x, [
    entry(50, [10, 10, 10, 10]), entry(0, [8], { pattern: 'mobility', primary: ['Brust'] }),
    entry(10, [12], { exerciseId: 'x', name: 'X', pattern: 'push', primary: ['Trizeps'], sets: [{ weight: 10, reps: 12, done: true, right: { weight: 10, reps: 9 } }] }),
  ]))
  it('zählt Arbeitssätze pro Woche ohne Mobilität, links und rechts als einen Satz', () => {
    expect(a.setsPerMuscle(ss, a.weeksIn(0, '2027-01-17', '2027-01-04'))).toEqual([['Latissimus', 8], ['Trizeps', 2]])
    expect(a.split(ss)).toMatchObject({ push: 4, pull: 16, upper: 20, lower: 0 })
  })
  it('vergleicht links und rechts und weist vorsichtig hin', () => {
    expect(a.sideBalance(ss)).toMatchObject([{ left: 480, right: 360, unit: 'kg' }])
    const h = a.hints(ss, 0, '2027-01-17')
    expect(h.enough).toBe(true)
    expect(h.list.join(' ')).toMatch(/Ziehen überwiegt: 80 %.*Nicht|Ziehen überwiegt: 80 %.*nicht direkt trainiert.*X: links 33 % mehr als rechts/)
    expect(a.hints(ss.slice(0, 2), 0, '2027-01-17')).toEqual({ enough: false, list: [] })
  })
  it('kennt den letzten Trainingstag je Muskel', () => {
    const l = new Map(a.lastTrained(ss))
    expect(l.get('Latissimus')).toBe('2027-01-15'); expect(l.get('Brust')).toBe(null)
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
    expect(rows[1]).toContain(';Abgeschlossen;1;;71,5;12;;ja;858;'); expect(rows[1]).toContain('"eng; ""gut"""')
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
  it('ersetzt im Training, ohne Gewichte zu übertragen, und hält die Historien getrennt', async () => {
    const data = useData(); await data.load(); await data.reset()
    const t = useTraining(); t.start(data.plan.workouts[0])
    const old = t.session!.exercises.find((e) => e.exerciseId === 'chest-press')!
    t.setWeight(old, 60); t.toggleSet(old, 0)
    const n = t.countable.length
    t.replace(old, 'brustpresse-kabel')
    const neu = t.replacement(old)!
    expect(neu.sets.map((x) => x.weight)).toEqual([null, null, null])
    expect(c.statusOf(old)).toBe('replaced'); expect(t.countable).toHaveLength(n)
    t.undoReplace(old); expect(old.replacedBy).toBe(null)
    t.replace(old, 'brustpresse-kabel')
    const again = t.replacement(old)!
    t.setWeight(again, 15); t.toggleExercise(again); expect(t.canUndoReplace(old)).toBe(false)
    await t.finish(40)
    const last = (id: string) => c.maxWeight(c.lastPerformance(data.sessions, id)!.entry)
    expect(last('chest-press')).toBe(60); expect(last('brustpresse-kabel')).toBe(15)
  })
  it('Heimtraining: höchstens drei Übungen, Kettlebell auch ohne Gewicht, Übersprungenes zählt nicht', async () => {
    const data = useData(); await data.load(); await data.reset()
    const t = useTraining(); t.start(data.plan.workouts[3])
    expect(t.full).toBe(true); t.addExercise('plank'); expect(t.session!.exercises).toHaveLength(3)
    const [curl, row, squat] = t.session!.exercises
    expect(curl.sets[0].weight).toBe(12); t.setWeight(curl, null); t.toggleExercise(curl)
    expect(c.exerciseVolume(curl)).toBe(0)
    t.editWeight(row, 0, 10, true); expect(row.sets[0]).toMatchObject({ weight: 12, right: { weight: 10 } })
    t.setSkipped(row, true); t.setSkipped(squat, true)
    expect(t.doneCount).toBe(1); expect(t.progress).toBeLessThan(100); expect(t.full).toBe(false)
    await t.discard()
  })
  it('komplett übersprungenes Training gilt nicht als erledigt', async () => {
    const data = useData(); await data.load(); await data.reset()
    const t = useTraining(); t.start(data.plan.workouts[0]); t.session!.exercises.forEach((e) => t.setSkipped(e, true))
    await t.finish(1)
    expect(data.week.some((x) => x.done.length)).toBe(false)
  })
})

import type { Exercise, PlanItem, Session, SessionExercise, SetEntry, Workout, CardioEntry, Muscle } from '../types'
import { addDays, daysBetween, fmtMonth, fmtShort, mondayOf } from './dates'

export const isCardio = (k: string) => k === 'crosstrainer' || k === 'treadmill'
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9)
export const num = (v: number | null | undefined, digits = 2) =>
  v == null ? '–' : v.toLocaleString('de-DE', { maximumFractionDigits: digits })

/** Deutsche und englische Eingabe ('71,5' / '71.5'); null bei leer, undefined bei ungültig. */
export function parseNum(s: string): number | null | undefined {
  const t = s.trim().replace(',', '.')
  if (!t) return null
  return /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : undefined
}

export const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

export const repsLabel = (i: { repsMin: number; repsMax: number }) =>
  i.repsMin === i.repsMax ? `${i.repsMax}` : `${i.repsMin}–${i.repsMax}`

export const exerciseVolume = (e: Pick<SessionExercise, 'sets' | 'perSide'>) =>
  e.sets.reduce((a, s) => a + (s.done ? (s.weight ?? 0) * (s.reps ?? 0) : 0), 0) * (e.perSide ? 2 : 1)
export const sessionVolume = (s: Pick<Session, 'exercises'>) => s.exercises.reduce((a, e) => a + exerciseVolume(e), 0)

/** Tatsächlich trainiert: mindestens ein erledigter Satz bzw. erledigtes Cardio. */
export const wasTrained = (e: SessionExercise) => (e.cardio ? e.done : e.sets.some((s) => s.done))
export const maxWeight = (e: SessionExercise) => {
  const w = e.sets.filter((s) => s.done && s.weight != null).map((s) => s.weight!)
  return w.length ? Math.max(...w) : null
}
export const cardioMinutes = (s: Session) =>
  s.exercises.reduce((a, e) => a + (e.cardio && e.done ? e.cardio.minutes ?? 0 : 0), 0)

export function estimateMinutes(w: Workout, exById: Map<string, Exercise>, rest: number) {
  let sec = 0
  for (const i of w.items) {
    const e = exById.get(i.exerciseId)
    if (!e) continue
    if (isCardio(e.kind)) sec += i.minutes * 60
    else sec += i.sets * ((e.perSide ? 60 : 40) + (w.restSeconds ?? rest)) + 30
  }
  return Math.round(sec / 60)
}

/** Abgeschlossene Trainings absteigend: Datum, dann Startzeit. */
export const byNewest = (a: Session, b: Session) => b.date.localeCompare(a.date) || b.startedAt - a.startedAt

/** Letzter protokollierter Durchgang einer Übung. `sessions` muss nach byNewest sortiert sein. */
export function lastPerformance(sessions: Session[], exerciseId: string) {
  for (const s of sessions) {
    const e = s.exercises.find((x) => x.exerciseId === exerciseId && wasTrained(x))
    if (e) return { session: s, entry: e }
  }
  return null
}

export function buildSets(item: PlanItem, last: SessionExercise | null): SetEntry[] {
  const prev = last?.sets.filter((s) => s.done) ?? []
  return Array.from({ length: item.sets }, (_, i) => {
    const p = prev[i] ?? prev[prev.length - 1]
    return { weight: p ? p.weight : item.startWeight, reps: p?.reps ?? item.repsMax, done: false }
  })
}

export function buildCardio(item: PlanItem, last: SessionExercise | null): CardioEntry {
  const c = last?.cardio
  return {
    plannedMinutes: item.minutes, minutes: null,
    resistance: c?.resistance ?? item.resistance, speed: c?.speed ?? item.speed, incline: c?.incline ?? item.incline,
    distance: null, kcal: null, elapsedMs: 0, runningSince: null,
  }
}

/**
 * Vorschlag nur, wenn die Übung in den letzten beiden Trainings mit gleichem Gewicht in allen
 * Sätzen die obere Wiederholungszahl erreicht hat und keine Beschwerden notiert waren.
 */
export function suggestWeight(sessions: Session[], exerciseId: string, repsMax: number, sets: number, step: number) {
  const runs: SessionExercise[] = []
  for (const s of sessions) {
    const e = s.exercises.find((x) => x.exerciseId === exerciseId)
    if (!e) continue
    if (e.complaint.trim()) return null
    if (wasTrained(e)) runs.push(e)
    if (runs.length === 2) break
  }
  if (runs.length < 2) return null
  const weight = runs[0].sets[0]?.weight
  if (!weight) return null
  const ok = runs.every((e) => e.sets.length >= sets &&
    e.sets.every((s) => s.done && s.weight === weight && (s.reps ?? 0) >= repsMax))
  return ok ? weight + step : null
}

// ---------- Auswertung ----------

export type Range = 7 | 30 | 90 | 365 | 0
export const RANGES: { value: Range; label: string; short: string }[] = [
  { value: 7, label: '7 Tage', short: '7 T' }, { value: 30, label: '30 Tage', short: '30 T' },
  { value: 90, label: '90 Tage', short: '90 T' }, { value: 365, label: '1 Jahr', short: '1 J' },
  { value: 0, label: 'Gesamt', short: 'Alle' },
]
export const inRange = (date: string, range: Range, today: string) =>
  date <= today && (!range || date > addDays(today, -range))

export interface Bucket { label: string; from: string; to: string }
/** Tage bei 7 Tagen, Monate ab gut einem Jahr, sonst Kalenderwochen. */
export function buckets(range: Range, today: string, first: string | null): Bucket[] {
  const start = range ? addDays(today, 1 - range) : first && first < today ? first : today
  const out: Bucket[] = []
  if (range === 7) {
    for (let d = start; d <= today; d = addDays(d, 1)) out.push({ label: fmtShort(d), from: d, to: d })
  } else if (!range && daysBetween(start, today) > 370) {
    for (let m = start.slice(0, 8) + '01'; m <= today;) {
      const next = addDays(m, 32).slice(0, 8) + '01'
      out.push({ label: fmtMonth(m), from: m, to: addDays(next, -1) }); m = next
    }
  } else {
    for (let m = mondayOf(start); m <= today; m = addDays(m, 7)) out.push({ label: fmtShort(m), from: m, to: addDays(m, 6) })
  }
  return out
}
export const sumBy = (bs: Bucket[], ss: Session[], f: (s: Session) => number) =>
  bs.map((b) => ss.reduce((a, s) => a + (s.date >= b.from && s.date <= b.to ? f(s) : 0), 0))

export function muscleFrequency(ss: Session[]) {
  const m = new Map<Muscle, number>()
  for (const s of ss) {
    const hit = new Set(s.exercises.filter(wasTrained).flatMap((e) => e.primary))
    hit.forEach((g) => m.set(g, (m.get(g) ?? 0) + 1))
  }
  return [...m].sort((a, b) => b[1] - a[1])
}

export interface Best { exerciseId: string; name: string; weight: number; reps: number; date: string }
export function personalBests(ss: Session[]): Best[] {
  const m = new Map<string, Best>()
  for (const s of [...ss].sort((a, b) => -byNewest(a, b))) for (const e of s.exercises) for (const x of e.sets) {
    if (!x.done || !x.weight || !x.reps) continue
    const b = m.get(e.exerciseId)
    if (!b || x.weight > b.weight || (x.weight === b.weight && x.reps > b.reps))
      m.set(e.exerciseId, { exerciseId: e.exerciseId, name: e.name, weight: x.weight, reps: x.reps, date: s.date })
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'))
}

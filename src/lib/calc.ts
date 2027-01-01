import type { Exercise, PlanItem, Session, SessionExercise, SetEntry, Workout, CardioEntry, Equipment, Muscle, SideEntry } from '../types'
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

export const sidesOf = (s: SetEntry): SideEntry[] => (s.right ? [s, s.right] : [s])
const sum = (l: number[]) => l.reduce((a, b) => a + b, 0)
/** Gewicht × Wiederholungen der erledigten Sätze, links und rechts getrennt gezählt. */
export const exerciseVolume = (e: Pick<SessionExercise, 'sets'> & { timed?: boolean }) =>
  e.timed ? 0 : sum(e.sets.filter((s) => s.done).flatMap(sidesOf).map((v) => (v.weight ?? 0) * (v.reps ?? 0)))
export const sessionVolume = (s: Pick<Session, 'exercises'>) => s.exercises.reduce((a, e) => a + exerciseVolume(e), 0)

/** Tatsächlich trainiert: mindestens ein erledigter Satz bzw. erledigtes Cardio. */
export const wasTrained = (e: SessionExercise) => (e.cardio ? e.done : e.sets.some((s) => s.done))
export const maxWeight = (e: SessionExercise) => {
  const w = e.sets.filter((s) => s.done).flatMap(sidesOf).map((v) => v.weight).filter((v) => v != null)
  return w.length ? Math.max(...w) : null
}
/** Durchschnittliche Wiederholungen (oder Sekunden) je erledigtem Satz und Seite. */
export const avgReps = (e: SessionExercise) => {
  const r = e.sets.filter((s) => s.done).flatMap(sidesOf).map((v) => v.reps).filter((v) => v != null)
  return r.length ? sum(r) / r.length : null
}

export type Status = 'planned' | 'active' | 'done' | 'skipped' | 'replaced' | 'aborted'
export const STATUS_LABEL: Record<Status, string> = {
  planned: 'Geplant', active: 'In Bearbeitung', done: 'Abgeschlossen', skipped: 'Übersprungen', replaced: 'Ersetzt', aborted: 'Abgebrochen',
}
/** In einem beendeten Training gilt Angefangenes als abgebrochen und Unberührtes als übersprungen. */
export function statusOf(e: SessionExercise, finished = false): Status {
  if (e.replacedBy) return 'replaced'
  if (e.done) return 'done'
  const begun = e.sets.some((s) => s.done) || !!e.cardio && (e.cardio.elapsedMs > 0 || e.cardio.runningSince != null)
  if (e.skipped || finished) return begun ? 'aborted' : 'skipped'
  return begun ? 'active' : 'planned'
}

/** Bereich für Übersichten, in denen 17 Einzelmuskeln zu kleinteilig wären. */
export const REGION: Record<Muscle, string> = {
  'Bizeps': 'Bizeps', 'Trizeps': 'Trizeps', 'Unterarme': 'Unterarme', 'Vordere Schulter': 'Schultern', 'Seitliche Schulter': 'Schultern', 'Hintere Schulter': 'Schultern',
  'Brust': 'Brust', 'Trapezmuskel': 'Rücken', 'Latissimus': 'Rücken', 'Oberer Rücken': 'Rücken', 'Unterer Rücken': 'Rücken', 'Bauch': 'Bauch und Rumpf',
  'Seitliche Bauchmuskulatur': 'Bauch und Rumpf', 'Gesäß': 'Beine und Gesäß', 'Vordere Oberschenkel': 'Beine und Gesäß', 'Hintere Oberschenkel': 'Beine und Gesäß', 'Waden': 'Beine und Gesäß', 'Ausdauer': 'Ausdauer',
}
/** In der Reihenfolge des Trainingsschwerpunkts. */
export const REGIONS = ['Bizeps', 'Trizeps', 'Schultern', 'Brust', 'Rücken', 'Bauch und Rumpf', 'Beine und Gesäß']
export const regionsOf = (m: Muscle[]) => [...new Set(m.map((x) => REGION[x]))].filter((r) => r !== 'Ausdauer')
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

export function buildSets(item: PlanItem, last: SessionExercise | null, perSide = false, ownWeight: number | null = null): SetEntry[] {
  const prev = last?.sets.filter((s) => s.done) ?? []
  return Array.from({ length: item.sets }, (_, i) => {
    const p = prev[i] ?? prev[prev.length - 1]
    const base = { weight: p ? p.weight : item.startWeight ?? ownWeight, reps: p?.reps ?? item.repsMax }
    return { ...base, done: false, right: perSide ? (p?.right ? { ...p.right } : { ...base }) : null }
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

/** Nächstkleiner Schritt am Gerät; bei festen Gewichten nur, was wirklich vorhanden ist. */
export function nextWeight(w: number, eq: Equipment | undefined, standard: number): number | null {
  if (eq?.weights.length) return [...eq.weights].sort((a, b) => a - b).find((x) => x > w) ?? null
  return Math.round((w + (eq?.step || standard)) * 100) / 100
}

/**
 * Double Progression: Vorschlag nur, wenn die Übung in den letzten beiden Trainings mit gleichem Gewicht in
 * allen Sätzen (und auf beiden Seiten) die obere Wiederholungszahl erreicht hat. Notierte Beschwerden,
 * unsaubere Technik oder weniger als zwei Wiederholungen Reserve verhindern ihn.
 */
export function suggestWeight(sessions: Session[], exerciseId: string, repsMax: number, sets: number, next: (w: number) => number | null) {
  const runs: SessionExercise[] = []
  for (const s of sessions) {
    const e = s.exercises.find((x) => x.exerciseId === exerciseId && (wasTrained(x) || x.complaint.trim()))
    if (!e) continue
    if (e.complaint.trim() || e.technique === 'shaky' || (e.rir != null && e.rir < 2)) return null
    runs.push(e)
    if (runs.length === 2) break
  }
  if (runs.length < 2) return null
  const weight = runs[0].sets[0]?.weight
  if (!weight) return null
  const ok = runs.every((e) => e.sets.length >= sets &&
    e.sets.every((s) => s.done && sidesOf(s).every((v) => v.weight === weight && (v.reps ?? 0) >= repsMax)))
  return ok ? next(weight) : null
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
  for (const s of [...ss].sort((a, b) => -byNewest(a, b))) for (const e of s.exercises) for (const x of e.sets.filter((y) => y.done).flatMap(sidesOf)) {
    if (!x.weight || !x.reps || e.timed) continue
    const b = m.get(e.exerciseId)
    if (!b || x.weight > b.weight || (x.weight === b.weight && x.reps > b.reps))
      m.set(e.exerciseId, { exerciseId: e.exerciseId, name: e.name, weight: x.weight, reps: x.reps, date: s.date })
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'))
}

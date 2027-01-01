import type { Muscle, Plan, Exercise, Session, SessionExercise } from '../types'
import { MUSCLES } from '../types'
import { REGION, REGIONS, isCardio, wasTrained } from './calc'
import { addDays, daysBetween } from './dates'

/** Arbeitssätze: erledigte Kraftsätze. Ein einseitiger Satz (links + rechts) zählt pro Muskel einmal. */
const isWork = (e: SessionExercise) => e.pattern !== 'mobility' && e.pattern !== 'cardio'
export const workSets = (e: SessionExercise) => (isWork(e) ? e.sets.filter((s) => s.done).length : 0)

/** Wochen im Zeitraum, frühestens ab dem ersten Training und mindestens eine. */
export function weeksIn(range: number, today: string, first: string | null) {
  if (!first) return 1
  const start = range && addDays(today, 1 - range) > first ? addDays(today, 1 - range) : first
  return Math.max(1, (daysBetween(start, today) + 1) / 7)
}

export function setsPerMuscle(ss: Session[], weeks: number): [Muscle, number][] {
  const m = new Map<Muscle, number>()
  for (const s of ss) for (const e of s.exercises) for (const g of e.primary) m.set(g, (m.get(g) ?? 0) + workSets(e))
  return [...m].filter(([, n]) => n > 0).map(([g, n]): [Muscle, number] => [g, n / weeks]).sort((a, b) => b[1] - a[1])
}

/** Tag des letzten Trainings pro Muskel, zuletzt trainierte zuerst; nie trainierte mit null am Ende. */
export function lastTrained(ss: Session[]): [Muscle, string | null][] {
  const m = new Map<Muscle, string>()
  for (const s of ss) for (const e of s.exercises) if (isWork(e) && wasTrained(e)) for (const g of e.primary) if ((m.get(g) ?? '') < s.date) m.set(g, s.date)
  return MUSCLES.filter((g) => g !== 'Ausdauer').map((g): [Muscle, string | null] => [g, m.get(g) ?? null]).sort((a, b) => (b[1] ?? '').localeCompare(a[1] ?? ''))
}

export function split(ss: Session[]) {
  const n = { push: 0, pull: 0, legs: 0, core: 0 }
  for (const s of ss) for (const e of s.exercises) if (e.pattern in n) n[e.pattern as keyof typeof n] += workSets(e)
  return { ...n, upper: n.push + n.pull, lower: n.legs }
}

export interface SideRow { exerciseId: string; name: string; timed: boolean; left: number; right: number; unit: string }
/** Links gegen rechts: Volumen, ohne Gewicht Wiederholungen bzw. Sekunden. */
export function sideBalance(ss: Session[]): SideRow[] {
  const m = new Map<string, { name: string; timed: boolean; v: [number, number]; r: [number, number] }>()
  for (const s of ss) for (const e of s.exercises) for (const x of e.sets) {
    if (!x.done || !x.right) continue
    const o = m.get(e.exerciseId) ?? { name: e.name, timed: e.timed, v: [0, 0], r: [0, 0] }
    ;[x, x.right].forEach((v, i) => { o.r[i] += v.reps ?? 0; o.v[i] += (v.weight ?? 0) * (v.reps ?? 0) })
    m.set(e.exerciseId, o)
  }
  return [...m].map(([exerciseId, o]) => {
    const w = !o.timed && o.v[0] + o.v[1] > 0, [left, right] = w ? o.v : o.r
    return { exerciseId, name: o.name, timed: o.timed, left, right, unit: w ? 'kg' : o.timed ? 's' : 'Wdh.' }
  })
}

/** Mögliche Ungleichgewichte. Nur Hinweise – der Plan wird nie verändert. */
export function hints(ss: Session[], range: number, today: string): { enough: boolean; list: string[] } {
  const trained = ss.filter((s) => s.exercises.some((e) => workSets(e) > 0))
  const span = trained.length ? daysBetween(trained.map((s) => s.date).sort()[0], today) + 1 : 0
  if (trained.length < 4 || span < 10) return { enough: false, list: [] }
  const list: string[] = [], n = split(ss), pct = (a: number, b: number) => Math.round((a / (a + b)) * 100)
  if (n.push + n.pull >= 12) {
    if (n.push > n.pull * 1.5) list.push(`Drücken überwiegt: ${pct(n.push, n.pull)} % der Oberkörpersätze sind Druckübungen. Mehr Zugübungen könnten ausgleichen.`)
    if (n.pull > n.push * 1.5) list.push(`Ziehen überwiegt: ${pct(n.pull, n.push)} % der Oberkörpersätze sind Zugübungen. Mehr Druckübungen könnten ausgleichen.`)
  }
  if (n.upper >= 12 && n.lower > 0 && n.lower < (n.upper + n.lower) * 0.1) list.push(`Der Unterkörper macht nur ${pct(n.lower, n.upper)} % der Sätze aus.`)
  const hit = new Set(ss.flatMap((s) => s.exercises.filter((e) => workSets(e) > 0).flatMap((e) => e.primary.map((m) => REGION[m]))))
  const missing = REGIONS.filter((r) => !hit.has(r))
  if (missing.length && (!range || range >= 14)) list.push(`In diesem Zeitraum nicht direkt trainiert: ${missing.join(', ')}.`)
  for (const r of sideBalance(ss)) {
    const max = Math.max(r.left, r.right), min = Math.min(r.left, r.right)
    if (max > 0 && (max - min) / max > 0.1) list.push(`${r.name}: ${r.left > r.right ? 'links' : 'rechts'} ${min ? `${Math.round((max / min - 1) * 100)} % mehr` : 'deutlich mehr'} als ${r.left > r.right ? 'rechts' : 'links'}.`)
  }
  return { enough: true, list }
}

/** Geplante Arbeitssätze pro Woche und Bereich, optionale Trainingstage eingeschlossen. */
export function plannedSets(plan: Plan, exById: Map<string, Exercise>): [string, number][] {
  const m = new Map(REGIONS.map((r) => [r, 0]))
  for (const w of plan.workouts) if (w.weekday != null) for (const i of w.items) {
    const e = exById.get(i.exerciseId)
    if (!e || isCardio(e.kind) || e.pattern === 'mobility') continue
    for (const r of new Set(e.primary.map((x) => REGION[x]))) if (m.has(r)) m.set(r, m.get(r)! + i.sets)
  }
  return [...m]
}

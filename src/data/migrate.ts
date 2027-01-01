import type { Equipment, Exercise, Measurement, Muscle, Pattern, Plan, Session } from '../types'
import { MUSCLES } from '../types'
import { catalog } from './catalog'
import { seedEquipment } from './seed'
import { V1_EQUIPMENT, V1_EXERCISES } from './v1'

export const SCHEMA_VERSION = 2
export interface Tables {
  equipment: Equipment[]; exercises: Exercise[]; plans: Plan[]; sessions: Session[]; measurements: Measurement[]
}

/** Grobe Muskelgruppen aus Version 1, sofern keine genauere Zuordnung bekannt ist. */
const COARSE: Record<string, Muscle[]> = {
  'Rücken': ['Latissimus', 'Oberer Rücken'], 'Schultern': ['Vordere Schulter', 'Seitliche Schulter'], 'Beine': ['Vordere Oberschenkel', 'Hintere Oberschenkel'],
}
const fine = (list: string[]): Muscle[] => [...new Set(list.flatMap((m) => COARSE[m] ?? (MUSCLES.includes(m as Muscle) ? [m as Muscle] : [])))]
export const guessPattern = (kind: string, primary: string[]): Pattern => {
  if (kind === 'crosstrainer' || kind === 'treadmill') return 'cardio'
  const has = (...m: string[]) => m.some((x) => primary.includes(x))
  if (has('Gesäß', 'Vordere Oberschenkel', 'Hintere Oberschenkel', 'Waden')) return 'legs'
  if (has('Bizeps', 'Unterarme', 'Latissimus', 'Oberer Rücken', 'Hintere Schulter', 'Trapezmuskel')) return 'pull'
  return has('Brust', 'Trizeps', 'Vordere Schulter', 'Seitliche Schulter') ? 'push' : 'core'
}
const same = (a: string[], b: string) => a.join(',') === b
const norm = (s: string) => s.trim().toLowerCase()

/**
 * Version 1 → 2. Ergänzt Felder und neue Katalogübungen; eigene Änderungen, Gewichte, Wiederholungen
 * und die Historie bleiben erhalten. Wird für die Datenbank und für ältere Sicherungen benutzt.
 */
function toV2(t: Tables): Tables {
  const cat = new Map(catalog().map((e) => [e.id, e]))
  const eqs = new Map(seedEquipment().map((e) => [e.id, e]))

  const muscles = (own: { primary: string[]; secondary: string[] }, old: [string, string] | undefined, next: { primary: Muscle[]; secondary: Muscle[] } | undefined) =>
    old && next && same(own.primary, old[0]) && same(own.secondary, old[1])
      ? { primary: [...next.primary], secondary: [...next.secondary] }
      : { primary: fine(own.primary), secondary: fine(own.secondary) }
  const exMuscles = (id: string, own: { primary: string[]; secondary: string[] }) => {
    const v = V1_EXERCISES[id]
    return muscles(own, v && [v[1], v[2]], cat.get(id))
  }

  const equipment = t.equipment.map((e): Equipment => ({
    ...e, step: null, weights: [...(eqs.get(e.id)?.weights ?? [])], ...muscles(e, V1_EQUIPMENT[e.id], eqs.get(e.id)),
  }))

  const exercises = t.exercises.map((e): Exercise => {
    const c = cat.get(e.id), m = exMuscles(e.id, e)
    const base: Exercise = c ?? {
      ...e, nameEn: '', accessory: '', place: 'both', level: 1, mechanic: 'isolation', pattern: guessPattern(e.kind, m.primary), timed: false,
      recSets: 3, recRepsMin: 12, recRepsMax: 12, recRest: 60, weight: null, description: '', steps: [], mistakes: [], breathing: '', safety: '',
      image: null, video: '', notes: '', favorite: false, alternatives: [],
    }
    const renamed = V1_EXERCISES[e.id]?.[0] !== e.name
    return { ...base, ...e, ...m, name: c && !renamed ? c.name : e.name, perSide: c && !renamed ? c.perSide : e.perSide }
  })
  // Selbst angelegte Übungen mit gleichem Namen gelten als vorhanden.
  const ids = new Set(exercises.map((e) => e.id)), byName = new Map(exercises.map((e) => [norm(e.name), e.id]))
  const alias = new Map<string, string>()
  for (const c of cat.values()) {
    if (ids.has(c.id)) continue
    const twin = byName.get(norm(c.name))
    if (twin) alias.set(c.id, twin)
    else exercises.push(c)
  }
  if (alias.size) for (const e of exercises) e.alternatives = [...new Set(e.alternatives.map((a) => alias.get(a) ?? a))].filter((a) => a !== e.id)

  // Das Heimtraining wird nur umgestellt, wenn es noch der Auslieferung entspricht.
  const plans = t.plans.map((p): Plan => ({
    ...p,
    workouts: p.workouts.map((w) => {
      const halo = w.items[2]
      if (w.location !== 'home' || w.items.map((i) => i.exerciseId).join() !== 'kb-hammer-curl,kb-rudern,halo' || halo.sets !== 2 || halo.repsMax !== 8) return w
      return { ...w, items: [w.items[0], w.items[1], { ...halo, exerciseId: alias.get('kb-goblet-squat') ?? 'kb-goblet-squat', sets: 3, repsMin: 12, repsMax: 12, startWeight: 12 }] }
    }),
  }))

  const sessions = t.sessions.map((s): Session => ({
    ...s,
    exercises: s.exercises.map((e) => {
      const m = exMuscles(e.exerciseId, e)
      return {
        ...e, ...m, pattern: cat.get(e.exerciseId)?.pattern ?? guessPattern(e.kind, m.primary), timed: false, itemId: null, replacedBy: null, rir: null, technique: null,
        // Version 1 kannte nur einen Wert „je Seite“ – er galt für beide Seiten.
        sets: e.sets.map((x) => ({ weight: x.weight, reps: x.reps, done: x.done, right: e.perSide ? { weight: x.weight, reps: x.reps } : null })),
      }
    }),
  }))
  return { ...t, equipment, exercises, plans, sessions }
}

export function migrate(t: Tables, from: number): Tables {
  let out = t
  if (from < 2) out = toV2(out)
  return out
}

import type { Exercise, PlanItem, Workout } from '../types'
import { estimateMinutes, isCardio, uid } from './calc'

export const HOME_MAX = 3
const STUDIO_MAX = 6, STUDIO_MINUTES = 90, HOME_MINUTES = 15

/** Neuer Planeintrag mit den Empfehlungen der Übung; Gewichte kommen nur aus deren eigener Historie. */
export function itemFor(e: Exercise): PlanItem {
  const c = isCardio(e.kind), t = e.kind === 'treadmill'
  return { id: uid(), exerciseId: e.id, sets: c ? 0 : e.recSets || 3, repsMin: e.recRepsMin || 12, repsMax: e.recRepsMax || 12, startWeight: null,
    minutes: c ? (t ? 20 : 10) : 0, speed: t ? 4.5 : null, incline: t ? 6 : null, resistance: null }
}
/** Tauscht die Übung an derselben Stelle im Plan, Satzzahl bzw. Dauer bleiben. */
export function swapItem(i: PlanItem, e: Exercise) {
  const n = itemFor(e)
  Object.assign(i, { ...n, id: i.id, sets: isCardio(e.kind) ? 0 : i.sets || n.sets, minutes: isCardio(e.kind) ? i.minutes || n.minutes : 0 })
}
export const isFull = (w: Workout) => w.location === 'home' && w.items.length >= HOME_MAX

/** Hinweis, wenn ein Trainingstag die vereinbarten Grenzen überschreitet – keine Sperre. */
export function limitHint(w: Workout, exById: Map<string, Exercise>, rest: number): string {
  const strength = w.items.filter((i) => { const e = exById.get(i.exerciseId); return e && !isCardio(e.kind) && e.pattern !== 'mobility' }).length
  const min = estimateMinutes(w, exById, rest)
  if (w.location === 'home') return w.items.length > HOME_MAX ? 'Mehr als drei Übungen. Das Heimtraining soll kurz bleiben.' : min > HOME_MINUTES ? `Etwa ${min} Minuten. Das Heimtraining soll höchstens 15 Minuten dauern.` : ''
  if (strength > STUDIO_MAX) return `${strength} Kraftübungen. Vorgesehen sind höchstens sechs pro Studiotraining.`
  return min > STUDIO_MINUTES ? `Etwa ${min} Minuten. Vorgesehen sind höchstens 90.` : ''
}

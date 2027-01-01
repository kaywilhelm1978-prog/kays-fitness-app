import type { Exercise, Location } from '../types'
import { REGION } from './calc'

export interface Alternative { exercise: Exercise; same: boolean }

/** Trainiert die Alternative alle Hauptmuskeln der ursprünglichen Übung? */
export const samePrimary = (a: Exercise, b: Exercise) => a.primary.length > 0 && a.primary.every((m) => b.primary.includes(m))
export const fitsPlace = (e: Exercise, at: Location) => e.place === 'both' || e.place === at

/**
 * Erst die hinterlegten Alternativen, dann weitere mit denselben Hauptmuskeln, dann ähnliche.
 * Die hinterlegte Reihenfolge bleibt innerhalb ihrer Gruppe erhalten.
 */
export function alternativesFor(e: Exercise, all: Exercise[], at: Location | null): Alternative[] {
  const regions = new Set(e.primary.map((m) => REGION[m]))
  return all
    .filter((x) => x.id !== e.id && !x.archived && (!at || fitsPlace(x, at)))
    .map((x) => {
      const named = e.alternatives.indexOf(x.id), same = samePrimary(e, x)
      const near = (x.pattern === 'mobility') === (e.pattern === 'mobility') && (x.pattern === 'cardio') === (e.pattern === 'cardio') && x.primary.some((m) => regions.has(REGION[m]))
      return { exercise: x, same, rank: named >= 0 ? named : same && near ? 100 : near ? 200 : -1 }
    })
    .filter((x) => x.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.exercise.name.localeCompare(b.exercise.name, 'de'))
}

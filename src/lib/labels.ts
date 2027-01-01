import type { Mechanic, Pattern, Place } from '../types'
export const PLACES: Record<Place, string> = { studio: 'Studio', home: 'Zuhause', both: 'Studio und Zuhause' }
export const LEVELS = ['Leicht', 'Mittel', 'Anspruchsvoll']
export const MECHANICS: Record<Mechanic, string> = { compound: 'Mehrgelenkübung', isolation: 'Isolationsübung', none: 'Keine Zuordnung' }
export const PATTERNS: Record<Pattern, string> = { push: 'Drücken', pull: 'Ziehen', legs: 'Beine und Gesäß', core: 'Rumpf', mobility: 'Mobilität', cardio: 'Cardio' }
export const options = (r: Record<string, string>) => Object.entries(r).map(([value, title]) => ({ value, title }))
/** Nur echte Weblinks, damit kein Skript als Link ausgeführt werden kann. */
export const validVideo = (s: string) => { if (!s.trim()) return true; try { return /^https?:$/.test(new URL(s.trim()).protocol) } catch { return false } }

import type { Equipment, Plan, PlanItem, Settings, Workout } from '../types'
import { catalog, muscles } from './catalog'

const eq = (
  id: string, name: string, manufacturer: string, photo: string | null,
  primary: string, secondary: string, settings: [string, string][] = [['Sitzhöhe', '']], weights: number[] = [],
): Equipment => ({
  id, name, manufacturer, photo: photo ? `builtin:${photo}` : null, primary: muscles(primary), secondary: muscles(secondary),
  settings: settings.map(([label, value]) => ({ label, value })), step: null, weights, notes: '', archived: false,
})

export const seedEquipment = (): Equipment[] => [
  eq('pectoral-fly', 'Pectoral Fly', 'SportsArt', 'pectoral-fly', 'br', 'vs'),
  eq('rear-deltoid', 'Rear Deltoid', 'SportsArt', 'rear-deltoid', 'hs', 'or tz'),
  eq('lat-pulldown', 'Nitro Lat Pulldown', 'Nautilus', 'lat-pulldown', 'la', 'bi or hs',
    [['Gerätenummer', '8'], ['Sitzhöhe', ''], ['Oberschenkelpolster', '']]),
  eq('mid-row', 'Nitro Mid Row', 'Nautilus', 'mid-row', 'la or', 'bi hs',
    [['Sitzhöhe', ''], ['Brustpolster', '']]),
  eq('preacher-curl', 'Nitro Preacher Curl', 'Nautilus', 'preacher-curl', 'bi', 'ua'),
  eq('overhead-press', 'Nitro Overhead Press', 'Nautilus', 'overhead-press', 'vs ss', 'tr tz'),
  eq('lower-back', 'Nitro Lower Back', 'Nautilus', 'lower-back', 'ur', 'ge',
    [['Gerätenummer', '7'], ['Sitzhöhe', ''], ['Fußstütze', '']]),
  eq('abdominal-crunch', 'Abdominal Crunch', 'Nautilus', 'abdominal-crunch', 'ba', ''),
  eq('chest-press', 'Chest Press', '', 'chest-press', 'br', 'tr vs'),
  eq('t-bar-row', 'T-Bar Row', '', 't-bar-row', 'la or', 'bi hs', [['Griff', '']]),
  eq('kabelzugstation', 'Kabelzugstation', 'Precor', 'kabelzugstation', 'tr bi', 'la or hs ss ba',
    [['Rollenhöhe', ''], ['Griff', '']]),
  eq('dual-pulley', 'Dual Adjustable Pulley', '', null, 'br vs', 'tr bi',
    [['Rollenhöhe', ''], ['Griff', '']]),
  eq('crosstrainer', 'Crosstrainer', '', null, 'au', 'vo ge', []),
  eq('laufband', 'Laufband', 'Precor', null, 'au', 'wa ge ho', []),
  eq('kettlebell', 'Kettlebell 12 kg', '', null, 'bi la ge vo', 'ua or ho', [], [12]),
]

export const seedExercises = catalog

let n = 0
const it = (exerciseId: string, sets: number, repsMin: number, repsMax = repsMin, startWeight: number | null = null): PlanItem => ({
  id: `seed-${++n}`, exerciseId, sets, repsMin, repsMax, startWeight, minutes: 0, speed: null, incline: null, resistance: null,
})
const warmup = (): PlanItem => ({ ...it('crosstrainer', 0, 0), minutes: 10 })
const uphill = (): PlanItem => ({ ...it('laufband', 0, 0), minutes: 20, speed: 4.5, incline: 6 })
const w = (id: string, title: string, weekday: number, items: PlanItem[], o: Partial<Workout> = {}): Workout => ({
  id, title, weekday, items, location: 'studio', optional: false, restSeconds: null, ...o,
})

export const seedPlan = (): Plan => {
  n = 0
  return {
    id: 'plan-standard', name: 'Mein Trainingsplan', archived: false,
    workouts: [
      w('mo', 'Brust & Trizeps', 1, [
        warmup(), it('chest-press', 3, 10, 12), it('pectoral-fly', 3, 12), it('cable-fly', 3, 12),
        it('trizeps-seil', 3, 12), it('trizeps-einarmig', 3, 12), it('abdominal-crunch', 3, 15), uphill(),
      ]),
      w('mi', 'Rücken & Bizeps', 3, [
        warmup(), it('lat-pulldown', 3, 10, 12), it('mid-row', 3, 10, 12, 71), it('rear-deltoid', 3, 12),
        it('preacher-curl', 3, 12), it('hammer-curl-kabel', 3, 12), it('lower-back', 3, 15), uphill(),
      ]),
      w('fr', 'Schultern, Arme & Beine', 5, [
        warmup(), it('overhead-press', 3, 10, 12), it('seitheben-kabel', 3, 12, 15), it('preacher-curl', 3, 12),
        it('trizeps-seil', 3, 12), it('kniebeugen', 3, 15), it('ausfallschritte', 3, 10), uphill(),
      ]),
      w('sa', 'Kettlebell zu Hause', 6, [
        it('kb-hammer-curl', 3, 10, 12, 12), it('kb-rudern', 3, 10, 10, 12), it('kb-goblet-squat', 3, 12, 12, 12),
      ], { location: 'home', optional: true, restSeconds: 45 }),
    ],
  }
}

export const defaultSettings = (): Settings => ({
  name: 'Kay', theme: 'dark', activePlanId: 'plan-standard', restSeconds: 90, restAuto: true, restPerExercise: false, sound: true,
  vibration: true, keepAwake: true, weightStep: 2.5, suggestions: true, trackKcal: true, trackBody: true, trackRir: true, catalogView: 'list',
  moves: {}, lastBackup: null,
})

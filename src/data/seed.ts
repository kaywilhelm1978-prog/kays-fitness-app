import type { Equipment, Exercise, Muscle, Plan, PlanItem, Settings, Workout, ExerciseKind } from '../types'

const eq = (
  id: string, name: string, manufacturer: string, photo: string | null,
  primary: Muscle[], secondary: Muscle[], settings: [string, string][] = [['Sitzhöhe', '']],
): Equipment => ({
  id, name, manufacturer, photo: photo ? `builtin:${photo}` : null, primary, secondary,
  settings: settings.map(([label, value]) => ({ label, value })), notes: '', archived: false,
})

export const seedEquipment = (): Equipment[] => [
  eq('pectoral-fly', 'Pectoral Fly', 'SportsArt', 'pectoral-fly', ['Brust'], ['Schultern']),
  eq('rear-deltoid', 'Rear Deltoid', 'SportsArt', 'rear-deltoid', ['Schultern'], ['Rücken']),
  eq('lat-pulldown', 'Nitro Lat Pulldown', 'Nautilus', 'lat-pulldown', ['Rücken'], ['Bizeps', 'Schultern'],
    [['Gerätenummer', '8'], ['Sitzhöhe', ''], ['Oberschenkelpolster', '']]),
  eq('mid-row', 'Nitro Mid Row', 'Nautilus', 'mid-row', ['Rücken'], ['Bizeps', 'Schultern'],
    [['Sitzhöhe', ''], ['Brustpolster', '']]),
  eq('preacher-curl', 'Nitro Preacher Curl', 'Nautilus', 'preacher-curl', ['Bizeps'], ['Unterarme']),
  eq('overhead-press', 'Nitro Overhead Press', 'Nautilus', 'overhead-press', ['Schultern'], ['Trizeps', 'Rücken']),
  eq('lower-back', 'Nitro Lower Back', 'Nautilus', 'lower-back', ['Unterer Rücken'], [],
    [['Gerätenummer', '7'], ['Sitzhöhe', ''], ['Fußstütze', '']]),
  eq('abdominal-crunch', 'Abdominal Crunch', 'Nautilus', 'abdominal-crunch', ['Bauch'], []),
  eq('chest-press', 'Chest Press', '', 'chest-press', ['Brust'], ['Trizeps', 'Schultern']),
  eq('t-bar-row', 'T-Bar Row', '', 't-bar-row', ['Rücken'], ['Bizeps', 'Unterer Rücken'], [['Griff', '']]),
  eq('kabelzugstation', 'Kabelzugstation', 'Precor', 'kabelzugstation', ['Trizeps', 'Bizeps'], ['Rücken', 'Schultern'],
    [['Rollenhöhe', ''], ['Griff', '']]),
  eq('dual-pulley', 'Dual Adjustable Pulley', '', null, ['Brust', 'Schultern'], ['Trizeps', 'Bizeps'],
    [['Rollenhöhe', ''], ['Griff', '']]),
  eq('crosstrainer', 'Crosstrainer', '', null, ['Ausdauer'], ['Beine'], []),
  eq('laufband', 'Laufband', 'Precor', null, ['Ausdauer'], ['Beine', 'Gesäß'], []),
  eq('kettlebell', 'Kettlebell 12 kg', '', null, ['Bizeps', 'Rücken'], ['Unterarme', 'Schultern'], [['Gewicht', '12 kg']]),
]

const ex = (
  id: string, name: string, equipmentId: string | null, primary: Muscle[], secondary: Muscle[],
  o: { kind?: ExerciseKind; perSide?: string; hint?: string } = {},
): Exercise => ({
  id, name, equipmentId, primary, secondary, kind: o.kind ?? 'strength',
  perSide: o.perSide ?? '', hint: o.hint ?? '', archived: false,
})

export const seedExercises = (): Exercise[] => [
  ex('crosstrainer', 'Crosstrainer', 'crosstrainer', ['Ausdauer'], ['Beine'], { kind: 'crosstrainer', hint: 'Locker einsteigen, gleichmäßig atmen.' }),
  ex('laufband', 'Laufband bergauf', 'laufband', ['Ausdauer'], ['Beine', 'Gesäß'], { kind: 'treadmill', hint: 'Richtwert: 4–5 km/h bei 6–10 % Steigung.' }),
  ex('chest-press', 'Chest Press', 'chest-press', ['Brust'], ['Trizeps', 'Schultern'], { hint: 'Schulterblätter am Polster lassen, beim Drücken ausatmen.' }),
  ex('pectoral-fly', 'Pectoral Fly', 'pectoral-fly', ['Brust'], ['Schultern'], { hint: 'Griffe auf Schulterhöhe, Rücken am Polster.' }),
  ex('cable-fly', 'Cable Fly', 'dual-pulley', ['Brust'], ['Schultern'], { hint: 'Ellbogen leicht gebeugt halten, langsam zurückführen.' }),
  ex('trizeps-seil', 'Trizepsdrücken am Seil', 'kabelzugstation', ['Trizeps'], [], { hint: 'Oberarme eng am Körper, nur der Unterarm bewegt sich.' }),
  ex('trizeps-einarmig', 'Einarmiges Trizepsdrücken', 'kabelzugstation', ['Trizeps'], [], { perSide: 'je Arm', hint: 'Oberarm bleibt ruhig am Körper.' }),
  ex('abdominal-crunch', 'Abdominal Crunch', 'abdominal-crunch', ['Bauch'], [], { hint: 'Beim Einrollen ausatmen, nicht mit den Armen ziehen.' }),
  ex('lat-pulldown', 'Lat Pulldown', 'lat-pulldown', ['Rücken'], ['Bizeps', 'Schultern'], { hint: 'Griffe zur Brust ziehen, Schultern bleiben hinten und tief.' }),
  ex('mid-row', 'Mid Row', 'mid-row', ['Rücken'], ['Bizeps', 'Schultern'], { hint: 'Griffe langsam zum Oberkörper ziehen, kontrolliert zurück.' }),
  ex('rear-deltoid', 'Rear Deltoid', 'rear-deltoid', ['Schultern'], ['Rücken'], { hint: 'Brust am Polster, Griffe auf Schulterhöhe.' }),
  ex('preacher-curl', 'Preacher Curl', 'preacher-curl', ['Bizeps'], ['Unterarme'], { hint: 'Oberarme flach auf dem Armpolster lassen.' }),
  ex('hammer-curl-kabel', 'Hammer Curls am Kabelzug', 'kabelzugstation', ['Bizeps'], ['Unterarme'], { hint: 'Neutraler Griff, Ellbogen bleiben am Körper.' }),
  ex('lower-back', 'Lower Back', 'lower-back', ['Unterer Rücken'], [], { hint: 'Langsam bewegen, am Ende nicht überstrecken.' }),
  ex('overhead-press', 'Overhead Press', 'overhead-press', ['Schultern'], ['Trizeps', 'Rücken'], { hint: 'Rücken am Polster, Arme oben nicht ganz durchstrecken.' }),
  ex('seitheben-kabel', 'Seitheben am Kabelzug', 'kabelzugstation', ['Schultern'], [], { hint: 'Bis Schulterhöhe heben, ohne Schwung.' }),
  ex('t-bar-row', 'T-Bar Row', 't-bar-row', ['Rücken'], ['Bizeps', 'Unterer Rücken'], { hint: 'Brust bleibt am Polster.' }),
  ex('kniebeugen', 'Kniebeugen mit Körpergewicht', null, ['Beine', 'Gesäß'], [], { kind: 'bodyweight', hint: 'Fersen am Boden, Knie zeigen in Richtung der Fußspitzen.' }),
  ex('ausfallschritte', 'Ausfallschritte', null, ['Beine', 'Gesäß'], [], { kind: 'bodyweight', perSide: 'je Bein', hint: 'Oberkörper aufrecht, kontrolliert absenken.' }),
  ex('kb-hammer-curl', 'Beidhändige Kettlebell Hammer Curls', 'kettlebell', ['Bizeps'], ['Unterarme'], { hint: 'Kettlebell mit beiden Händen am Griff halten.' }),
  ex('kb-rudern', 'Einarmiges Kettlebell-Rudern', 'kettlebell', ['Rücken'], ['Bizeps'], { perSide: 'je Seite', hint: 'Freie Hand abstützen, Rücken gerade.' }),
  ex('halo', 'Halo ohne Gewicht', null, ['Schultern'], [], { kind: 'bodyweight', perSide: 'je Richtung', hint: 'Große, ruhige Kreise um den Kopf.' }),
]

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
        it('kb-hammer-curl', 3, 10, 12, 12), it('kb-rudern', 3, 10, 10, 12), it('halo', 2, 8),
      ], { location: 'home', optional: true, restSeconds: 45 }),
    ],
  }
}

export const defaultSettings = (): Settings => ({
  name: 'Kay', theme: 'dark', activePlanId: 'plan-standard', restSeconds: 90, restAuto: true, sound: true,
  vibration: true, keepAwake: true, weightStep: 2.5, suggestions: true, trackKcal: true, trackBody: true,
  moves: {}, lastBackup: null,
})

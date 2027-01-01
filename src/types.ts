export const MUSCLES = [
  'Brust', 'Rücken', 'Unterer Rücken', 'Schultern', 'Bizeps', 'Trizeps',
  'Unterarme', 'Bauch', 'Beine', 'Gesäß', 'Ausdauer',
] as const
export type Muscle = (typeof MUSCLES)[number]
export type Location = 'studio' | 'home'
export type ExerciseKind = 'strength' | 'bodyweight' | 'crosstrainer' | 'treadmill'

export interface Equipment {
  id: string
  name: string
  manufacturer: string
  /** 'builtin:<datei>' für mitgelieferte, 'db:<id>' für selbst aufgenommene Fotos */
  photo: string | null
  primary: Muscle[]
  secondary: Muscle[]
  settings: { label: string; value: string }[]
  notes: string
  archived: boolean
}

export interface Exercise {
  id: string
  name: string
  kind: ExerciseKind
  equipmentId: string | null
  primary: Muscle[]
  secondary: Muscle[]
  /** '' = normal, sonst z. B. 'je Arm' – das Volumen zählt dann beide Seiten */
  perSide: string
  hint: string
  archived: boolean
}

export interface PlanItem {
  id: string
  exerciseId: string
  sets: number
  repsMin: number
  repsMax: number
  /** Startgewicht, solange noch kein Training protokolliert ist */
  startWeight: number | null
  minutes: number
  speed: number | null
  incline: number | null
  resistance: number | null
}

export interface Workout {
  id: string
  title: string
  location: Location
  optional: boolean
  /** 1 = Montag … 7 = Sonntag, null = ohne festen Tag */
  weekday: number | null
  /** eigene Pausendauer, null = Standard aus den Einstellungen */
  restSeconds: number | null
  items: PlanItem[]
}

export interface Plan {
  id: string
  name: string
  archived: boolean
  workouts: Workout[]
}

export interface SetEntry { weight: number | null; reps: number | null; done: boolean }

export interface CardioEntry {
  plannedMinutes: number
  minutes: number | null
  resistance: number | null
  speed: number | null
  incline: number | null
  distance: number | null
  kcal: number | null
  /** Timer: bereits gelaufene Millisekunden + Startzeitpunkt, falls er läuft */
  elapsedMs: number
  runningSince: number | null
}

/** Momentaufnahme: unabhängig von späteren Änderungen an Plan, Übung oder Gerät. */
export interface SessionExercise {
  id: string
  exerciseId: string
  name: string
  kind: ExerciseKind
  equipmentId: string | null
  equipmentName: string
  primary: Muscle[]
  secondary: Muscle[]
  perSide: string
  repsMin: number
  repsMax: number
  sets: SetEntry[]
  cardio: CardioEntry | null
  done: boolean
  skipped: boolean
  note: string
  complaint: string
}

export interface Session {
  id: string
  status: 'active' | 'done'
  workoutId: string | null
  planName: string
  title: string
  location: Location
  /** lokales Datum JJJJ-MM-TT */
  date: string
  startedAt: number
  finishedAt: number | null
  activeMs: number
  lastActivityAt: number
  durationMin: number
  volume: number
  restSeconds: number | null
  exercises: SessionExercise[]
  notes: string
  archived: boolean
}

export interface Measurement {
  id: string
  date: string
  weight: number | null
  waist: number | null
  chest: number | null
  armLeft: number | null
  armRight: number | null
}

export interface Settings {
  name: string
  theme: 'dark' | 'light'
  activePlanId: string
  restSeconds: number
  restAuto: boolean
  sound: boolean
  vibration: boolean
  keepAwake: boolean
  weightStep: number
  suggestions: boolean
  trackKcal: boolean
  trackBody: boolean
  /** Verschiebungen nur für eine Woche: 'Montagsdatum|workoutId' → Wochentag */
  moves: Record<string, number>
  lastBackup: string | null
}

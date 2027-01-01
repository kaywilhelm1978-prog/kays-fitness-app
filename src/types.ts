export const MUSCLES = [
  'Brust', 'Bizeps', 'Trizeps', 'Unterarme', 'Vordere Schulter', 'Seitliche Schulter', 'Hintere Schulter',
  'Trapezmuskel', 'Latissimus', 'Oberer Rücken', 'Unterer Rücken', 'Bauch', 'Seitliche Bauchmuskulatur',
  'Gesäß', 'Vordere Oberschenkel', 'Hintere Oberschenkel', 'Waden', 'Ausdauer',
] as const
export type Muscle = (typeof MUSCLES)[number]
export type Place = 'studio' | 'home' | 'both'
export type Mechanic = 'compound' | 'isolation' | 'none'
export type Pattern = 'push' | 'pull' | 'legs' | 'core' | 'mobility' | 'cardio'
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
  /** eigene Gewichtsschritte in kg, null = Standard aus den Einstellungen */
  step: number | null
  /** feste verfügbare Gewichte (z. B. eine Kettlebell); leer = frei einstellbar */
  weights: number[]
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
  /** Kurzhinweis in der Checkliste */
  hint: string
  archived: boolean
  nameEn: string
  accessory: string
  place: Place
  /** 1 = leicht, 2 = mittel, 3 = anspruchsvoll */
  level: number
  mechanic: Mechanic
  pattern: Pattern
  /** Haltezeit in Sekunden statt Wiederholungen */
  timed: boolean
  recSets: number
  recRepsMin: number
  recRepsMax: number
  recRest: number
  /** persönliches Gewicht, solange für die Übung noch nichts protokolliert ist */
  weight: number | null
  description: string
  steps: string[]
  mistakes: string[]
  breathing: string
  safety: string
  /** eigenes Übungsbild 'db:<id>'; sonst gilt das Gerätefoto */
  image: string | null
  /** vom Nutzer eingetragener Link */
  video: string
  notes: string
  favorite: boolean
  /** bevorzugte Alternativen; weitere ergeben sich aus den Muskelgruppen */
  alternatives: string[]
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

export interface SideEntry { weight: number | null; reps: number | null }
/** Bei einseitigen Übungen gelten weight/reps für links, `right` für rechts. */
export interface SetEntry extends SideEntry { done: boolean; right: SideEntry | null }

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
  pattern: Pattern
  timed: boolean
  /** Position im Plan, aus der die Übung stammt */
  itemId: string | null
  /** id des Eintrags, der diese Übung im Training ersetzt */
  replacedBy: string | null
  /** Kraftreserve: geschätzte weitere Wiederholungen nach dem letzten Satz */
  rir: number | null
  technique: 'clean' | 'shaky' | null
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
  /** empfohlene Pause der Übung statt der Standardpause */
  restPerExercise: boolean
  sound: boolean
  vibration: boolean
  keepAwake: boolean
  weightStep: number
  suggestions: boolean
  trackKcal: boolean
  trackBody: boolean
  trackRir: boolean
  catalogView: 'list' | 'cards'
  /** Verschiebungen nur für eine Woche: 'Montagsdatum|workoutId' → Wochentag */
  moves: Record<string, number>
  lastBackup: string | null
}

import { defineStore } from 'pinia'
import { computed, reactive, ref, toRaw, watch } from 'vue'
import type { Equipment, Exercise, Measurement, Plan, Session, Settings, Workout } from '../types'
import * as idb from '../lib/db'
import { defaultSettings, seedEquipment, seedExercises, seedPlan } from '../data/seed'
import { addDays, isoDate, mondayOf } from '../lib/dates'
import { byNewest, uid } from '../lib/calc'

export interface DayStatus {
  date: string
  weekday: number
  workouts: Workout[]
  done: Session[]
  state: 'done' | 'planned' | 'open' | 'optional' | 'rest'
}

export const useData = defineStore('data', () => {
  const ready = ref(false)
  const error = ref('')
  const toast = ref('')
  const settings = reactive<Settings>(defaultSettings())
  const equipment = ref<Equipment[]>([])
  const exercises = ref<Exercise[]>([])
  const plans = ref<Plan[]>([])
  const sessions = ref<Session[]>([])
  const active = ref<Session | null>(null)
  const measurements = ref<Measurement[]>([])
  const today = ref(isoDate())

  const refreshDay = () => { const d = isoDate(); if (d !== today.value) today.value = d }

  /** Jeder Schreibfehler wird sichtbar gemacht, statt still Daten zu verlieren. */
  const guard = (p: Promise<unknown>) => p.catch((e) => {
    console.error(e)
    error.value = 'Speichern fehlgeschlagen. Möglicherweise ist der Gerätespeicher voll. Bitte sichere deine Daten.'
  })
  const save = (s: idb.StoreName, v: { id: string }) => guard(idb.put(s, toRaw(v)))

  async function load() {
    ready.value = false
    try {
      const saved = await idb.getMeta<Settings>('settings')
      if (!saved) {
        for (const e of seedEquipment()) await idb.put('equipment', e)
        for (const e of seedExercises()) await idb.put('exercises', e)
        await idb.put('plans', seedPlan())
        await idb.putMeta('settings', defaultSettings())
      }
      Object.assign(settings, defaultSettings(), saved ?? {})
      const [eq, ex, pl, se, me] = await Promise.all([
        idb.getAll<Equipment>('equipment'), idb.getAll<Exercise>('exercises'), idb.getAll<Plan>('plans'),
        idb.getAll<Session>('sessions'), idb.getAll<Measurement>('measurements'),
      ])
      equipment.value = eq
      exercises.value = ex
      plans.value = pl
      sessions.value = se.filter((s) => s.status === 'done').sort(byNewest)
      active.value = se.find((s) => s.status === 'active') ?? null
      measurements.value = me.sort((a, b) => a.date.localeCompare(b.date))
      // Wochenverschiebungen vergangener Wochen werden nicht mehr gebraucht.
      for (const k of Object.keys(settings.moves)) if (k.slice(0, 10) < mondayOf(today.value)) delete settings.moves[k]
      ready.value = true
      void navigator.storage?.persist?.().catch(() => false)
    } catch (e) {
      console.error(e)
      error.value = 'Der lokale Speicher ist nicht verfügbar. Im privaten Modus oder bei blockierten Websitedaten kann die App nichts speichern.'
    }
  }

  watch(settings, (s) => { if (ready.value) guard(idb.putMeta('settings', toRaw(s))) }, { deep: true })
  // Läuft vor jedem Rendern, also praktisch bei jeder Eingabe – ohne Verzögerung, damit nichts verloren geht.
  watch(active, (s) => { if (ready.value && s) save('sessions', s) }, { deep: true })

  const exById = computed(() => new Map(exercises.value.map((e) => [e.id, e])))
  const eqById = computed(() => new Map(equipment.value.map((e) => [e.id, e])))
  const plan = computed(() =>
    plans.value.find((p) => p.id === settings.activePlanId) ?? plans.value.find((p) => !p.archived) ?? plans.value[0])

  // ---------- Trainingswoche (ergibt sich jede Woche automatisch aus dem Plan) ----------
  const moveKey = (monday: string, id: string) => `${monday}|${id}`
  const effectiveDay = (w: Workout, monday: string) => settings.moves[moveKey(monday, w.id)] ?? w.weekday
  function moveThisWeek(w: Workout, day: number) {
    const k = moveKey(mondayOf(today.value), w.id)
    if (day === w.weekday) delete settings.moves[k]
    else settings.moves[k] = day
  }
  const week = computed<DayStatus[]>(() => {
    const monday = mondayOf(today.value)
    const inWeek = sessions.value.filter((s) => s.date >= monday && s.date <= addDays(monday, 6))
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(monday, i)
      const done = inWeek.filter((s) => s.date === date)
      // Diese Woche schon (auch an einem anderen Tag) erledigte Trainings stehen nicht mehr offen.
      const workouts = plan.value.workouts.filter((w) => effectiveDay(w, monday) === i + 1 && !inWeek.some((s) => s.workoutId === w.id))
      const must = workouts.some((w) => !w.optional)
      const state = done.length && (!must || date < today.value) ? 'done'
        : must ? (date < today.value ? 'open' : 'planned')
        : workouts.length && date >= today.value ? 'optional' : 'rest'
      return { date, weekday: i + 1, workouts, done, state }
    })
  })

  // ---------- Stammdaten ----------
  async function upsert(s: 'equipment' | 'exercises' | 'plans' | 'measurements' | 'sessions', v: { id: string }) {
    const list = { equipment, exercises, plans, measurements, sessions }[s].value as { id: string }[]
    const i = list.findIndex((x) => x.id === v.id)
    if (i < 0) list.push(v)
    else if (toRaw(list[i]) !== toRaw(v)) list[i] = v
    if (s === 'measurements') measurements.value.sort((a, b) => a.date.localeCompare(b.date))
    if (s === 'sessions') sessions.value.sort(byNewest)
    await save(s, v)
  }
  async function removeRow(s: 'plans' | 'measurements' | 'sessions', id: string) {
    const r = { plans, measurements, sessions }[s] as { value: { id: string }[] }
    r.value = r.value.filter((x) => x.id !== id)
    await guard(idb.remove(s, id))
  }

  async function setPhoto(e: Equipment, blob: Blob | null) {
    const old = e.photo
    if (blob) { const id = uid(); await idb.putPhoto(id, blob); e.photo = `db:${id}` }
    else e.photo = null
    await save('equipment', e)
    if (old?.startsWith('db:')) await guard(idb.deletePhoto(old.slice(3)))
  }

  async function snapshot(): Promise<idb.Snapshot> {
    return {
      settings: idb.plain(toRaw(settings)),
      stores: {
        equipment: idb.plain(equipment.value), exercises: idb.plain(exercises.value), plans: idb.plain(plans.value),
        sessions: idb.plain([...sessions.value, ...(active.value ? [active.value] : [])]), measurements: idb.plain(measurements.value),
      },
      photos: await idb.allPhotos(),
    }
  }
  async function restore(s: idb.Snapshot) {
    await idb.replaceAll(s)
    await load()
  }
  const reset = () => restore({
    settings: defaultSettings(),
    stores: { equipment: seedEquipment(), exercises: seedExercises(), plans: [seedPlan()], sessions: [], measurements: [] },
    photos: [],
  })

  return {
    ready, error, toast, settings, equipment, exercises, plans, sessions, active, measurements, today, refreshDay, load, save,
    exById, eqById, plan, week, effectiveDay, moveThisWeek, upsert, removeRow, setPhoto, snapshot, restore, reset,
  }
})

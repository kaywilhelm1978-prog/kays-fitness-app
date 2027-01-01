import { defineStore } from 'pinia'
import { computed } from 'vue'
import type { CardioEntry, PlanItem, Session, SessionExercise, Workout } from '../types'
import * as idb from '../lib/db'
import { buildCardio, buildSets, byNewest, isCardio, lastPerformance, sessionVolume, statusOf, uid } from '../lib/calc'
import { useData } from './data'
import { useRest } from './rest'
import { isoDate } from '../lib/dates'
import { signal } from '../lib/device'
import { HOME_MAX } from '../lib/planning'


/** Längere Lücken zählen nicht als Trainingszeit (App geschlossen, Training später fortgesetzt). */
const MAX_GAP = 30 * 60_000

export const useTraining = defineStore('training', () => {
  const data = useData()
  const rest = useRest()
  const session = computed(() => data.active)

  const cardioMs = (c: CardioEntry) => c.elapsedMs + (c.runningSince ? Math.max(0, rest.now - c.runningSince) : 0)
  const anyCardioRunning = (s: Session) => s.exercises.some((e) => e.cardio?.runningSince)
  const gap = (s: Session, now: number) => {
    const g = Math.max(0, now - s.lastActivityAt)
    return g <= MAX_GAP || anyCardioRunning(s) ? g : 0
  }
  const elapsed = computed(() => (session.value ? session.value.activeMs + gap(session.value, rest.now) : 0))
  // Ersetzte Übungen zählen nicht doppelt; übersprungene bleiben in der Gesamtzahl, gelten aber nie als erledigt.
  const countable = computed(() => session.value?.exercises.filter((e) => !e.replacedBy) ?? [])
  const doneCount = computed(() => countable.value.filter((e) => e.done).length)
  const openCount = computed(() => countable.value.filter((e) => !e.done && !e.skipped).length)
  const skippedCount = computed(() => countable.value.filter((e) => e.skipped).length)
  const progress = computed(() => {
    const s = session.value
    if (!s) return 0
    let all = 0, done = 0
    for (const e of countable.value) {
      const n = e.cardio ? 1 : e.sets.length || 1
      all += n
      done += e.cardio || !e.sets.length ? (e.done ? 1 : 0) : e.sets.filter((x) => x.done).length
    }
    return all ? Math.round((done / all) * 100) : 0
  })

  function touch() {
    const s = session.value
    if (!s) return
    const now = Date.now()
    s.activeMs += gap(s, now)
    s.lastActivityAt = now
  }

  function snapshotItem(item: PlanItem): SessionExercise | null {
    const e = data.exById.get(item.exerciseId)
    if (!e) return null
    const eq = e.equipmentId ? data.eqById.get(e.equipmentId) : undefined
    const last = lastPerformance(data.sessions, e.id)?.entry ?? null
    const cardio = isCardio(e.kind)
    return {
      id: uid(), exerciseId: e.id, name: e.name, kind: e.kind, equipmentId: e.equipmentId,
      equipmentName: eq ? [eq.manufacturer, eq.name].filter(Boolean).join(' ') : '',
      primary: [...e.primary], secondary: [...e.secondary], perSide: e.perSide, repsMin: item.repsMin, repsMax: item.repsMax,
      sets: cardio ? [] : buildSets(item, last, !!e.perSide, e.weight), cardio: cardio ? buildCardio(item, last) : null,
      done: false, skipped: false, note: '', complaint: '',
      pattern: e.pattern, timed: e.timed, itemId: item.id || null, replacedBy: null, rir: null, technique: null,
    }
  }

  function start(w: Workout | null) {
    if (session.value) return
    const now = Date.now()
    data.active = {
      id: uid(), status: 'active', workoutId: w?.id ?? null, planName: w ? data.plan.name : '', title: w?.title ?? 'Freies Training',
      location: w?.location ?? 'studio', date: isoDate(), startedAt: now, finishedAt: null, activeMs: 0, lastActivityAt: now,
      durationMin: 0, volume: 0, restSeconds: w?.restSeconds ?? null,
      exercises: (w?.items ?? []).map(snapshotItem).filter((x) => x != null), notes: '', archived: false,
    }
  }
  /** Im Heimtraining sind höchstens drei Übungen vorgesehen. */
  const full = computed(() => session.value?.location === 'home' && countable.value.filter((e) => !e.skipped).length >= HOME_MAX)
  function adHoc(exerciseId: string, sets?: number, itemId = '') {
    const e = data.exById.get(exerciseId)
    if (!e) return null
    return snapshotItem({
      id: itemId, exerciseId, sets: sets || e.recSets || 3, repsMin: e.recRepsMin || 12, repsMax: e.recRepsMax || 12, startWeight: null,
      minutes: lastPerformance(data.sessions, exerciseId)?.entry.cardio?.plannedMinutes ?? (e.kind === 'crosstrainer' ? 10 : 20), speed: null, incline: null, resistance: null,
    })
  }
  function addExercise(exerciseId: string) {
    if (!session.value || full.value) return
    const s = adHoc(exerciseId)
    if (s) { session.value.exercises.push(s); touch() }
  }
  /** Ersetzt eine Übung im laufenden Training. Gewichte stammen nur aus der Historie der neuen Übung. */
  function replace(e: SessionExercise, exerciseId: string) {
    const list = session.value?.exercises
    const n = adHoc(exerciseId, e.sets.length, e.itemId ?? '')
    if (!list || !n) return
    if (e.cardio) { stopCardio(e.cardio); if (n.cardio) n.cardio.plannedMinutes = e.cardio.plannedMinutes }
    e.replacedBy = n.id
    e.skipped = false
    list.splice(list.indexOf(e) + 1, 0, n)
    touch()
  }
  const replacement = (e: SessionExercise) => session.value?.exercises.find((x) => x.id === e.replacedBy)
  const canUndoReplace = (e: SessionExercise) => { const r = replacement(e); return !r || statusOf(r) === 'planned' }
  function undoReplace(e: SessionExercise) {
    const r = replacement(e)
    if (!canUndoReplace(e)) return
    if (r) session.value!.exercises.splice(session.value!.exercises.indexOf(r), 1)
    e.replacedBy = null
    touch()
  }

  function toggleSet(e: SessionExercise, i: number) {
    const s = e.sets[i]
    s.done = !s.done
    e.done = e.sets.every((x) => x.done)
    if (s.done) {
      e.skipped = false
      const s0 = session.value!
      const finished = countable.value.every((x) => x.done || x.skipped)
      if (data.settings.restAuto && !finished) rest.start(s0.restSeconds ?? ((data.settings.restPerExercise && data.exById.get(e.exerciseId)?.recRest) || data.settings.restSeconds))
    }
    touch()
  }
  function toggleExercise(e: SessionExercise) {
    e.done = !e.done
    e.sets.forEach((s) => { s.done = e.done })
    if (e.done) e.skipped = false
    if (e.cardio && e.done) {
      stopCardio(e.cardio)
      e.cardio.minutes ??= e.cardio.plannedMinutes
    }
    touch()
  }
  /** Gewicht für alle noch offenen Sätze setzen, bei einseitigen Übungen auf beiden Seiten. */
  const setWeight = (e: SessionExercise, v: number | null) => { e.sets.forEach((s) => { if (!s.done) { s.weight = v; if (s.right) s.right.weight = v } }); touch() }
  /** Ein geänderter Wert gilt auch für die folgenden offenen Sätze, solange sie noch den alten Wert haben. */
  function editWeight(e: SessionExercise, i: number, v: number | null, right = false) {
    const first = right ? e.sets[i].right! : e.sets[i], old = first.weight
    e.sets.forEach((s, j) => {
      if (j < i || (j > i && s.done)) return
      const a = right ? s.right! : s
      if (a.weight === old) a.weight = v
      if (!right && s.right && s.right.weight === old) s.right.weight = v
    })
    first.weight = v
    touch()
  }
  const addSet = (e: SessionExercise) => {
    const l = e.sets[e.sets.length - 1]
    const base = { weight: l?.weight ?? null, reps: l?.reps ?? e.repsMax }
    e.sets.push({ ...base, done: false, right: e.perSide ? { ...(l?.right ?? base) } : null }); e.done = false; touch()
  }
  const removeSet = (e: SessionExercise) => { e.sets.pop(); e.done = e.sets.length > 0 && e.sets.every((s) => s.done); touch() }
  function setSkipped(e: SessionExercise, v: boolean) {
    e.skipped = v
    if (v && e.cardio) stopCardio(e.cardio)
    touch()
  }

  function stopCardio(c: CardioEntry) {
    if (!c.runningSince) return
    c.elapsedMs += Math.max(0, Date.now() - c.runningSince)
    c.runningSince = null
    c.minutes = Math.max(1, Math.round(c.elapsedMs / 60_000))
  }
  function toggleCardio(c: CardioEntry) {
    touch()
    if (c.runningSince) stopCardio(c)
    else { rest.now = Date.now(); c.runningSince = Date.now() }
  }
  const resetCardio = (c: CardioEntry) => { c.elapsedMs = 0; c.runningSince = null; c.minutes = null }

  const announced = new Set<string>()
  /** Meldet einmalig, wenn die geplante Cardio-Zeit erreicht ist. Der Timer läuft weiter. */
  function tick() {
    for (const e of session.value?.exercises ?? []) {
      const c = e.cardio
      if (!c?.runningSince || !c.plannedMinutes || announced.has(e.id)) continue
      const over = cardioMs(c) - c.plannedMinutes * 60_000
      if (over >= 0) {
        announced.add(e.id)
        if (over < 60_000) { signal(data.settings.sound, data.settings.vibration); data.toast = `${e.name}: ${c.plannedMinutes} Minuten geschafft.` }
      }
    }
  }

  async function finish(durationMin: number) {
    const s = session.value
    if (!s) return null
    s.exercises.forEach((e) => { if (e.cardio) stopCardio(e.cardio) })
    touch()
    const done: Session = idb.plain({ ...s, status: 'done', finishedAt: Date.now(), durationMin, volume: sessionVolume(s) })
    data.active = null
    rest.skip()
    await data.upsert('sessions', done)
    data.sessions.sort(byNewest)
    return done
  }
  /** Hakt die ganze Einheit ab; ohne laufendes Training wird die geplante Einheit direkt gespeichert. */
  async function complete(w: Workout | null, durationMin: number, date: string) {
    if (!session.value) {
      if (!w) return null
      start(w)
      session.value!.date = date
    }
    for (const e of countable.value) if (!e.done && !e.skipped) toggleExercise(e)
    return finish(durationMin)
  }
  /** Nimmt den Abschluss zurück: Das Training läuft mit allen Werten weiter. */
  async function reopen(s: Session) {
    if (session.value) return
    const now = Date.now()
    data.sessions = data.sessions.filter((x) => x.id !== s.id)
    data.active = { ...idb.plain(s), status: 'active', finishedAt: null, activeMs: s.durationMin * 60_000, lastActivityAt: now }
    await data.save('sessions', data.active)
  }
  async function discard() {
    const s = session.value
    if (!s) return
    data.active = null
    rest.skip()
    await idb.remove('sessions', s.id)
  }

  return {
    session, elapsed, countable, doneCount, openCount, skippedCount, full, progress, replace, canUndoReplace, undoReplace, replacement, cardioMs, start, addExercise, toggleSet, toggleExercise, setWeight, editWeight,
    addSet, removeSet, setSkipped, toggleCardio, resetCardio, tick, finish, complete, reopen, discard, touch,
  }
})

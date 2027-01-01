import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { signal } from '../lib/device'
import { useData } from './data'

const KEY = 'kfa-rest'

/** Pausentimer. Rechnet mit Zeitstempeln und übersteht deshalb Seitenwechsel und Neustart. */
export const useRest = defineStore('rest', () => {
  const data = useData()
  const endsAt = ref<number | null>(null)
  const pausedLeft = ref<number | null>(null)
  const total = ref(0)
  const now = ref(Date.now())

  const visible = computed(() => endsAt.value != null || pausedLeft.value != null)
  const paused = computed(() => pausedLeft.value != null)
  const left = computed(() => pausedLeft.value ?? Math.max(0, (endsAt.value ?? 0) - now.value))

  const persist = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ e: endsAt.value, p: pausedLeft.value, t: total.value })) } catch { /* nur Komfort */ }
  }
  function start(sec: number) {
    now.value = Date.now(); total.value = sec * 1000; pausedLeft.value = null; endsAt.value = now.value + total.value; persist()
  }
  function toggle() {
    now.value = Date.now()
    if (pausedLeft.value != null) { endsAt.value = now.value + pausedLeft.value; pausedLeft.value = null }
    else { pausedLeft.value = left.value; endsAt.value = null }
    persist()
  }
  function skip() { endsAt.value = pausedLeft.value = null; persist() }
  function tick() {
    now.value = Date.now()
    if (endsAt.value != null && now.value >= endsAt.value) {
      const late = now.value - endsAt.value
      skip()
      // Nach langer Abwesenheit nicht nachträglich piepen.
      if (late < 60_000) { signal(data.settings.sound, data.settings.vibration); data.toast = 'Pause vorbei. Weiter geht’s.' }
    }
  }
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (s) { endsAt.value = s.e; pausedLeft.value = s.p; total.value = s.t }
  } catch { /* beschädigter Wert: ohne Timer starten */ }
  return { visible, paused, left, total, now, start, toggle, skip, tick }
})

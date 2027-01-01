<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronRight, Plus, Trash2 } from '@lucide/vue'
import type { Measurement } from '../types'
import { useData } from '../stores/data'
import { avgReps, buckets, cardioMinutes, inRange, maxWeight, muscleFrequency, num, personalBests, RANGES, sumBy, uid, wasTrained, type Range } from '../lib/calc'
import { fmtDate, fmtLong, fmtShort } from '../lib/dates'
import ChartBox from '../components/ChartBox.vue'
import AnalysisPanel from '../components/AnalysisPanel.vue'
import NumField from '../components/NumField.vue'

const data = useData()
const tab = ref<'statistik' | 'analyse' | 'historie' | 'koerper'>('statistik')
const range = ref<Range>(30)
const ss = computed(() => data.sessions.filter((s) => inRange(s.date, range.value, data.today)))
const first = computed(() => data.sessions[data.sessions.length - 1]?.date ?? null)
const bs = computed(() => buckets(range.value, data.today, first.value))
const labels = computed(() => bs.value.map((b) => b.label))
const per = computed(() => (range.value === 7 ? 'pro Tag' : bs.value[0] && bs.value[0].to > bs.value[0].from && bs.value[0].from.endsWith('-01') && !range.value && bs.value.length > 11 ? 'pro Monat' : 'pro Woche'))
const sum = (f: (s: (typeof ss.value)[number]) => number) => ss.value.reduce((a, s) => a + f(s), 0)
const tiles = computed(() => [
  { l: 'Trainings', v: num(ss.value.length) }, { l: 'Volumen', v: `${num(sum((s) => s.volume), 0)} kg` },
  { l: 'Trainingszeit', v: `${num(sum((s) => s.durationMin) / 60, 1)} h` }, { l: 'Cardio', v: `${num(sum(cardioMinutes), 0)} min` },
])
// Übungen mit protokolliertem Gewicht, inklusive inzwischen archivierter
const weighted = computed(() => {
  const m = new Map<string, string>()
  for (const s of data.sessions) for (const e of s.exercises) if (!m.has(e.exerciseId) && maxWeight(e) != null) m.set(e.exerciseId, data.exById.get(e.exerciseId)?.name ?? e.name)
  return [...m].map(([value, title]) => ({ value, title })).sort((a, b) => a.title.localeCompare(b.title, 'de'))
})
const chosen = ref<string | null>(null)
const exId = computed(() => chosen.value ?? weighted.value[0]?.value ?? null)
const curve = computed(() => [...ss.value].reverse().flatMap((s) => s.exercises.filter((e) => e.exerciseId === exId.value && wasTrained(e)).map((e) => ({ l: fmtShort(s.date), v: maxWeight(e) })).filter((p) => p.v != null)))
const repsCurve = computed(() => [...ss.value].reverse().flatMap((s) => s.exercises.filter((e) => e.exerciseId === exId.value && wasTrained(e)).map((e) => ({ l: fmtShort(s.date), v: avgReps(e) }))))
const muscles = computed(() => muscleFrequency(ss.value))
const bests = computed(() => personalBests(ss.value))

const showArchived = ref(false), limit = ref(20)
const hist = computed(() => data.sessions.filter((s) => s.archived === showArchived.value && inRange(s.date, range.value, data.today)))

const fields = [['weight', 'Körpergewicht', 'kg'], ['waist', 'Bauchumfang', 'cm'], ['chest', 'Brustumfang', 'cm'], ['armLeft', 'Oberarm links', 'cm'], ['armRight', 'Oberarm rechts', 'cm']] as const
type F = (typeof fields)[number][0]
const used = computed(() => (data.settings.trackBody ? fields : fields.slice(0, 1)))
const blank = (): Measurement => ({ id: uid(), date: data.today, weight: null, waist: null, chest: null, armLeft: null, armRight: null })
const form = ref(blank())
const canSave = computed(() => !!form.value.date && form.value.date <= data.today && fields.some(([k]) => form.value[k] != null))
async function saveM() {
  const same = data.measurements.find((m) => m.date === form.value.date)
  const entered = Object.fromEntries(Object.entries(form.value).filter(([k, v]) => k !== 'id' && v != null))
  await data.upsert('measurements', same ? { ...same, ...entered } : form.value)
  form.value = blank(); data.toast = 'Messung gespeichert.'
}
const ms = computed(() => data.measurements.filter((m) => inRange(m.date, range.value, data.today)))
const body = (k: F) => ms.value.filter((m) => m[k] != null)
</script>

<template>
  <div class="page">
    <h1>Fortschritt</h1>
    <v-tabs v-model="tab" color="primary" grow class="tabs"><v-tab value="statistik">Statistik</v-tab><v-tab value="analyse">Analyse</v-tab><v-tab value="historie">Historie</v-tab><v-tab value="koerper">Körper</v-tab></v-tabs>
    <div class="seg" role="group" aria-label="Zeitraum"><button v-for="r in RANGES" :key="r.value" type="button" :aria-pressed="range === r.value" :aria-label="r.label" @click="range = r.value">{{ r.short }}</button></div>

    <template v-if="tab === 'statistik'">
      <div class="tiles"><v-card v-for="t in tiles" :key="t.l" class="pad"><span class="small muted">{{ t.l }}</span><div class="num tv">{{ t.v }}</div></v-card></div>
      <div class="cols">
        <ChartBox title="Trainingsgewicht pro Übung" type="line" unit="kg" :labels="curve.map((p) => p.l)" :values="curve.map((p) => p.v)" empty="Sobald du Gewichte abhakst, erscheint hier der Verlauf.">
          <v-select v-if="weighted.length" :model-value="exId" :items="weighted" label="Übung" @update:model-value="chosen = $event" />
        </ChartBox>
        <ChartBox title="Wiederholungen pro Satz" type="line" :labels="repsCurve.map((p) => p.l)" :values="repsCurve.map((p) => p.v)"><p v-if="exId" class="small muted">{{ weighted.find((w) => w.value === exId)?.title }}, Durchschnitt je Training</p></ChartBox>
        <ChartBox title="Körpergewicht" type="line" unit="kg" :labels="body('weight').map((m) => fmtShort(m.date))" :values="body('weight').map((m) => m.weight)" empty="Trage dein Gewicht im Reiter „Körper“ ein." />
        <ChartBox :title="`Trainingsvolumen ${per}`" type="bar" unit="kg" :labels="labels" :values="sumBy(bs, ss, (s) => s.volume)" />
        <ChartBox :title="`Trainingseinheiten ${per}`" type="bar" integer :labels="labels" :values="sumBy(bs, ss, () => 1)" />
        <ChartBox :title="`Trainingsdauer ${per}`" type="bar" unit="min" :labels="labels" :values="sumBy(bs, ss, (s) => s.durationMin)" />
        <ChartBox :title="`Cardio-Dauer ${per}`" type="bar" unit="min" :labels="labels" :values="sumBy(bs, ss, cardioMinutes)" />
        <ChartBox title="Trainings pro Muskelgruppe" type="hbar" integer :labels="muscles.map((m) => m[0])" :values="muscles.map((m) => m[1])" />
        <v-card class="pad stack">
          <h3>Persönliche Bestleistungen</h3>
          <table v-if="bests.length" class="data">
            <thead><tr><th>Übung</th><th class="r">Bestwert</th><th class="r">Datum</th></tr></thead>
            <tbody><tr v-for="b in bests" :key="b.exerciseId"><td>{{ b.name }}</td><td class="r num">{{ num(b.weight) }} kg × {{ b.reps }}</td><td class="r">{{ fmtShort(b.date) }}</td></tr></tbody>
          </table>
          <p v-else class="muted">Noch keine Bestleistung in diesem Zeitraum.</p>
        </v-card>
      </div>
    </template>

    <AnalysisPanel v-else-if="tab === 'analyse'" :sessions="ss" :range="range" />

    <template v-else-if="tab === 'historie'">
      <v-switch v-model="showArchived" label="Archivierte Trainings zeigen" />
      <p v-if="!hist.length" class="muted">{{ showArchived ? 'In diesem Zeitraum ist nichts archiviert.' : 'In diesem Zeitraum gibt es kein abgeschlossenes Training.' }}</p>
      <div class="cols" style="gap: 10px 16px">
        <v-card v-for="s in hist.slice(0, limit)" :key="s.id" :to="`/historie/${s.id}`" class="pad">
          <div class="row"><div class="grow"><span class="small muted">{{ fmtLong(s.date) }}</span><h3>{{ s.title }}</h3>
            <span class="small muted">{{ s.durationMin }} min · {{ num(s.volume, 0) }} kg · {{ s.exercises.filter(wasTrained).length }} Übungen</span></div><ChevronRight :size="20" /></div>
        </v-card>
      </div>
      <v-btn v-if="hist.length > limit" variant="tonal" @click="limit += 30">Mehr anzeigen</v-btn>
    </template>

    <template v-else>
      <v-card class="pad"><form class="stack" @submit.prevent="saveM">
        <h2>Neue Messung</h2>
        <div class="mf"><v-text-field v-model="form.date" type="date" label="Datum" :max="data.today" class="d" />
          <NumField v-for="[k, l, u] in used" :key="k" v-model="form[k]" :label="l" :unit="u" :max="400" show-label /></div>
        <v-btn type="submit" color="primary" size="large" :prepend-icon="Plus" :disabled="!canSave">Messung speichern</v-btn>
      </form></v-card>
      <div class="cols"><ChartBox v-for="[k, l, u] in used" :key="k" :title="l" type="line" :unit="u" :labels="body(k).map((m) => fmtShort(m.date))" :values="body(k).map((m) => m[k])" /></div>
      <v-card v-if="ms.length" class="pad stack"><h2>Messungen</h2>
        <div v-for="m in [...ms].reverse()" :key="m.id" class="row"><div class="grow"><b>{{ fmtDate(m.date) }}</b><br /><span class="small muted">{{ fields.filter(([k]) => m[k] != null).map(([k, l, u]) => `${l} ${num(m[k])} ${u}`).join(' · ') }}</span></div>
          <v-btn :icon="Trash2" variant="text" :aria-label="`Messung vom ${fmtDate(m.date)} löschen`" @click="data.removeRow('measurements', m.id)" /></div>
      </v-card>
    </template>
  </div>
</template>

<style scoped>
.tabs :deep(.v-tab) { min-width: 0; padding: 0 8px; }
.seg { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); background: rgb(var(--v-theme-surface)); border-radius: 14px; padding: 4px; }
.seg button { min-height: 44px; border: 0; background: none; color: inherit; border-radius: 11px; font: 700 1.1rem var(--num); cursor: pointer; }
.seg button[aria-pressed=true] { background: rgb(var(--v-theme-primary)); color: rgb(var(--v-theme-on-primary)); }
.tv { font-size: 1.9rem; line-height: 1.15; }
.mf { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); align-items: end; }
.d { grid-column: 1 / -1; max-width: 260px; }
</style>

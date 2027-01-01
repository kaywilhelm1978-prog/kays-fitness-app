<script setup lang="ts">
import { computed } from 'vue'
import { Scale } from '@lucide/vue'
import type { Session } from '../types'
import { useData } from '../stores/data'
import { hints, lastTrained, setsPerMuscle, sideBalance, split, weeksIn } from '../lib/analysis'
import { num } from '../lib/calc'
import { daysBetween } from '../lib/dates'
import ChartBox from './ChartBox.vue'

const props = defineProps<{ sessions: Session[]; range: number }>()
const data = useData()
const first = computed(() => data.sessions[data.sessions.length - 1]?.date ?? null)
const weeks = computed(() => weeksIn(props.range, data.today, first.value))
const sets = computed(() => setsPerMuscle(props.sessions, weeks.value))
const h = computed(() => hints(props.sessions, props.range, data.today))
const n = computed(() => split(props.sessions))
const bars = computed(() => [{ t: 'Oberkörper und Unterkörper', a: 'Oberkörper', b: 'Unterkörper', x: n.value.upper, y: n.value.lower }, { t: 'Drücken und Ziehen', a: 'Drücken', b: 'Ziehen', x: n.value.push, y: n.value.pull }])
const recent = computed(() => lastTrained(data.sessions))
const ago = (d: string | null) => { if (!d) return 'noch nie'; const x = daysBetween(d, data.today); return x <= 0 ? 'heute' : x === 1 ? 'gestern' : `vor ${x} Tagen` }
const sides = computed(() => sideBalance(props.sessions))
</script>

<template>
  <v-card class="pad stack"><div class="row"><Scale :size="22" aria-hidden="true" /><h2>Mögliche Ungleichgewichte</h2></div>
    <p v-if="!h.enough" class="muted">Für eine Einschätzung braucht es in diesem Zeitraum mindestens vier Trainings über zehn Tage.</p>
    <ul v-else-if="h.list.length"><li v-for="x in h.list" :key="x">{{ x }}</li></ul><p v-else>In diesem Zeitraum fällt nichts auf.</p>
    <p class="small muted">Das sind nur Hinweise. Dein Trainingsplan wird nicht verändert.</p></v-card>
  <div class="cols">
    <ChartBox title="Arbeitssätze pro Muskel und Woche" type="hbar" :labels="sets.map((s) => s[0])" :values="sets.map((s) => s[1])"><p class="small muted">Durchschnitt im Zeitraum, nur Hauptmuskeln. Ein Satz links und rechts zählt einmal.</p></ChartBox>
    <div class="stack" style="gap: 16px">
      <v-card v-for="b in bars" :key="b.t" class="pad stack"><h3>{{ b.t }}</h3>
        <template v-if="b.x + b.y"><div class="bar" aria-hidden="true"><i :style="{ flexGrow: b.x }" /><i class="o" :style="{ flexGrow: b.y }" /></div>
          <div class="row" style="justify-content: space-between"><span><i class="k" />{{ b.a }} <b class="num">{{ Math.round(b.x / (b.x + b.y) * 100) }} %</b><br /><span class="small muted">{{ b.x }} Sätze</span></span><span style="text-align: end"><i class="k o" />{{ b.b }} <b class="num">{{ 100 - Math.round(b.x / (b.x + b.y) * 100) }} %</b><br /><span class="small muted">{{ b.y }} Sätze</span></span></div></template>
        <p v-else class="muted">In diesem Zeitraum gibt es noch keine Daten.</p></v-card>
      <v-card class="pad stack"><h3>Links und rechts</h3>
        <table v-if="sides.length" class="data"><thead><tr><th>Übung</th><th class="r">Links</th><th class="r">Rechts</th></tr></thead><tbody><tr v-for="s in sides" :key="s.exerciseId"><td>{{ s.name }}</td><td class="r num">{{ num(s.left, 0) }} {{ s.unit }}</td><td class="r num">{{ num(s.right, 0) }} {{ s.unit }}</td></tr></tbody></table>
        <p v-else class="muted">Noch keine einseitigen Übungen in diesem Zeitraum.</p></v-card>
    </div>
    <v-card class="pad stack"><h3>Zuletzt trainiert</h3><table class="data"><tbody><tr v-for="[m, d] in recent" :key="m"><td>{{ m }}</td><td class="r">{{ ago(d) }}</td></tr></tbody></table></v-card>
  </div>
</template>

<style scoped>
.num { white-space: nowrap; }
ul { margin: 0; padding-left: 20px; display: grid; gap: 8px; }
.bar { display: flex; gap: 2px; height: 18px; } .bar i { flex: 0 1 0; border-radius: 4px; background: rgb(var(--v-theme-primary)); } .bar i.o, .k.o { background: rgb(var(--v-theme-info)); }
.k { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; background: rgb(var(--v-theme-primary)); }
</style>

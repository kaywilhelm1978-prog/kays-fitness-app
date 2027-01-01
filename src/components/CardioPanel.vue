<script setup lang="ts">
import { computed } from 'vue'
import { Pause, Play, RotateCcw } from '@lucide/vue'
import type { SessionExercise } from '../types'
import { useTraining } from '../stores/training'
import { useData } from '../stores/data'
import { clock, num } from '../lib/calc'
import { unlockAudio } from '../lib/device'
import NumField from './NumField.vue'

const props = defineProps<{ entry: SessionExercise }>()
const t = useTraining(), data = useData()
const c = computed(() => props.entry.cardio!)
const ms = computed(() => t.cardioMs(c.value))
const pct = computed(() => Math.min(100, (ms.value / (c.value.plannedMinutes * 60_000 || 1)) * 100))
const distHint = computed(() => {
  const min = c.value.minutes ?? c.value.plannedMinutes
  return c.value.speed && min ? `≈ ${num((c.value.speed * min) / 60, 2)}` : '–'
})
</script>

<template>
  <div class="stack">
    <div class="row">
      <div class="grow">
        <span class="num time" role="timer">{{ clock(ms) }}</span>
        <span class="muted"> von {{ c.plannedMinutes }} min</span>
      </div>
      <v-btn v-if="ms > 0 && !c.runningSince" :icon="RotateCcw" variant="text" aria-label="Timer zurücksetzen" @click="t.resetCardio(c)" />
      <v-btn :prepend-icon="c.runningSince ? Pause : Play" :color="c.runningSince ? 'surface-variant' : 'primary'" size="large"
        :disabled="entry.done" @click="unlockAudio(); t.toggleCardio(c)">{{ c.runningSince ? 'Pause' : ms ? 'Weiter' : 'Start' }}</v-btn>
    </div>
    <v-progress-linear :model-value="pct" color="primary" height="8" rounded :aria-label="`Zeitfortschritt ${entry.name}`" />
    <div class="grid">
      <NumField v-model="c.minutes" label="Dauer" unit="min" :max="600" show-label :placeholder="String(c.plannedMinutes)" />
      <NumField v-if="entry.kind === 'crosstrainer'" v-model="c.resistance" label="Widerstand" :max="100" show-label />
      <template v-else>
        <NumField v-model="c.speed" label="Tempo" unit="km/h" :max="30" show-label />
        <NumField v-model="c.incline" label="Steigung" unit="%" :max="40" show-label />
        <NumField v-model="c.distance" label="Distanz" unit="km" :max="200" show-label :placeholder="distHint" />
      </template>
      <NumField v-if="data.settings.trackKcal" v-model="c.kcal" label="Kalorien" unit="kcal" :max="5000" integer show-label />
    </div>
  </div>
</template>

<style scoped>
.time { font-size: 2.6rem; line-height: 1; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 12px; }
</style>

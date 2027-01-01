<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronDown, ChevronUp, MessageSquarePlus, Minus, Plus, SkipForward, TrendingUp, Undo2 } from '@lucide/vue'
import type { SessionExercise } from '../types'
import { useData } from '../stores/data'
import { useTraining } from '../stores/training'
import { lastPerformance, maxWeight, num, repsLabel, suggestWeight } from '../lib/calc'
import { fmtDate } from '../lib/dates'
import { unlockAudio } from '../lib/device'
import EquipmentPhoto from './EquipmentPhoto.vue'
import NumField from './NumField.vue'
import CardioPanel from './CardioPanel.vue'

const props = defineProps<{ entry: SessionExercise }>()
const data = useData(), t = useTraining()
const open = ref(!props.entry.done && !props.entry.skipped)
const notes = ref(!!(props.entry.note || props.entry.complaint))
watch(() => props.entry.done || props.entry.skipped, (v) => { open.value = !v })

const eq = computed(() => (props.entry.equipmentId ? data.eqById.get(props.entry.equipmentId) : undefined))
const settings = computed(() => eq.value?.settings.filter((s) => s.value.trim()) ?? [])
const hint = computed(() => data.exById.get(props.entry.exerciseId)?.hint)
const last = computed(() => lastPerformance(data.sessions, props.entry.exerciseId))
const lastText = computed(() => {
  const l = last.value
  if (!l) return ''
  const c = l.entry.cardio
  const w = maxWeight(l.entry)
  const what = c
    ? [`${num(c.minutes)} min`, c.speed && `${num(c.speed)} km/h`, c.incline && `${num(c.incline)} %`, c.resistance && `Stufe ${num(c.resistance)}`].filter(Boolean).join(', ')
    : (w != null ? `${num(w)} kg × ` : '') + l.entry.sets.filter((s) => s.done).map((s) => num(s.reps)).join('/')
  return `${what} am ${fmtDate(l.session.date)}`
})
const doneSets = computed(() => props.entry.sets.filter((s) => s.done).length)
const current = computed(() => (props.entry.sets.find((s) => !s.done) ?? props.entry.sets[props.entry.sets.length - 1])?.weight ?? null)
const suggestion = computed(() => {
  if (!data.settings.suggestions || props.entry.kind !== 'strength' || !props.entry.sets.length || doneSets.value) return null
  const s = suggestWeight(data.sessions, props.entry.exerciseId, props.entry.repsMax, props.entry.sets.length, data.settings.weightStep)
  return s != null && s > (current.value ?? 0) ? s : null
})
const target = computed(() => props.entry.cardio
  ? `${props.entry.cardio.plannedMinutes} min`
  : `${props.entry.sets.length} × ${repsLabel(props.entry)}${props.entry.perSide ? ` ${props.entry.perSide}` : ''}`)
</script>

<template>
  <v-card class="ex" :class="{ done: entry.done, skipped: entry.skipped }">
    <div class="head">
      <div class="photo"><EquipmentPhoto :photo="eq?.photo" :alt="`Gerät: ${entry.equipmentName}`" :kind="entry.kind" /></div>
      <button class="tap grow" type="button" :aria-expanded="open" @click="open = !open">
        <h3>{{ entry.name }}</h3>
        <span class="small muted">{{ target }}<template v-if="entry.skipped"> · übersprungen</template>
          <template v-else-if="entry.sets.length && !entry.done && doneSets"> · {{ doneSets }} erledigt</template></span>
        <span class="small muted row" style="gap: 4px">{{ entry.primary.join(', ') }}<component :is="open ? ChevronUp : ChevronDown" :size="18" aria-hidden="true" /></span>
      </button>
      <label class="check big"><input type="checkbox" :checked="entry.done" :aria-label="`${entry.name} komplett erledigt`"
        @change="unlockAudio(); t.toggleExercise(entry)" /><span /></label>
    </div>

    <v-expand-transition>
      <div v-if="open">
        <div class="body stack">
          <p v-if="lastText" class="small"><span class="muted">Letztes Training:</span> {{ lastText }}</p>
          <p v-else-if="!entry.cardio" class="small muted">Noch kein Eintrag. Wähle ein Gewicht, bei dem etwa zwei Wiederholungen in Reserve bleiben.</p>
          <p v-if="settings.length" class="small"><span class="muted">Einstellung:</span> {{ settings.map((s) => `${s.label} ${s.value}`).join(' · ') }}</p>
          <p v-if="hint" class="small muted">{{ hint }}</p>

          <CardioPanel v-if="entry.cardio" :entry="entry" />
          <template v-else>
            <v-btn v-if="suggestion" variant="tonal" color="primary" :prepend-icon="TrendingUp" class="suggest" @click="t.setWeight(entry, suggestion)">
              Optional {{ num(suggestion) }} kg probieren
            </v-btn>
            <div v-if="entry.kind === 'strength'" class="row">
              <span class="grow small muted">Aktuelles Gewicht<br />für offene Sätze</span>
              <NumField style="width: 190px" :model-value="current" label="Aktuelles Trainingsgewicht" unit="kg" :step="data.settings.weightStep" :max="999" stepper
                @update:model-value="t.setWeight(entry, $event)" />
            </div>
            <div class="sets" role="group" :aria-label="`Sätze ${entry.name}`">
              <div class="set hd small muted" aria-hidden="true"><span>Satz</span><span>Gewicht (kg)</span><span>Wdh.</span><span>Erledigt</span></div>
              <div v-for="(s, i) in entry.sets" :key="i" class="set" :class="{ ok: s.done }">
                <span class="num n">{{ i + 1 }}</span>
                <NumField :model-value="s.weight" :label="`Satz ${i + 1} Gewicht`" unit="kg" :max="999" @update:model-value="t.editWeight(entry, i, $event)" />
                <NumField v-model="s.reps" :label="`Satz ${i + 1} Wiederholungen`" :max="999" integer @update:model-value="t.touch()" />
                <label class="check"><input type="checkbox" :checked="s.done" :aria-label="`Satz ${i + 1} erledigt`" @change="unlockAudio(); t.toggleSet(entry, i)" /><span /></label>
              </div>
            </div>
            <div class="row wrap" style="gap: 4px">
              <v-btn variant="text" size="small" :prepend-icon="Plus" @click="t.addSet(entry)">Satz</v-btn>
              <v-btn variant="text" size="small" :prepend-icon="Minus" :disabled="entry.sets.length < 2" @click="t.removeSet(entry)">Satz</v-btn>
            </div>
          </template>

          <template v-if="notes">
            <v-textarea v-model="entry.note" label="Notiz" />
            <v-textarea v-model="entry.complaint" label="Schmerzen oder Beschwerden"
              hint="Bei Schmerzen die Übung beenden. Halten sie an, lass sie ärztlich abklären." persistent-hint />
          </template>
          <div class="row wrap" style="gap: 4px">
            <v-btn v-if="!notes" variant="text" size="small" :prepend-icon="MessageSquarePlus" @click="notes = true">Notiz oder Beschwerden</v-btn>
            <v-btn v-if="!entry.skipped && !entry.done" variant="text" size="small" :prepend-icon="SkipForward" @click="t.setSkipped(entry, true)">
              {{ doneSets ? 'Übung abbrechen' : 'Überspringen' }}</v-btn>
            <v-btn v-if="entry.skipped" variant="text" size="small" :prepend-icon="Undo2" @click="t.setSkipped(entry, false)">Doch machen</v-btn>
          </div>
        </div>
      </div>
    </v-expand-transition>
  </v-card>
</template>

<style scoped>
.head { display: flex; align-items: center; gap: 12px; padding: 12px; }
.photo { flex: none; width: 76px; height: 76px; border-radius: 14px; overflow: hidden; }
.body { padding: 0 12px 12px; }
.tap > * { display: block; }
.tap > .row { display: flex; }
.done .photo, .skipped .photo { width: 52px; height: 52px; }
.skipped { opacity: .8; }
.suggest { align-self: flex-start; }
.sets { display: grid; gap: 8px; }
.set { display: grid; grid-template-columns: 30px minmax(0, 1fr) minmax(0, 1fr) 56px; gap: 10px; align-items: center; }
.hd { text-align: center; }
.hd span:first-child { text-align: start; }
.n { font-size: 1.3rem; text-align: center; }
.set.ok .n { color: rgb(var(--v-theme-primary)); }
.check { display: grid; place-items: center; width: 48px; height: 48px; flex: none; position: relative; cursor: pointer; justify-self: center; }
.check input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.check span { width: 34px; height: 34px; border-radius: 10px; border: 2px solid rgba(var(--v-theme-on-surface), .6); display: grid; place-items: center; transition: background .15s, border-color .15s; }
.check.big span { border-radius: 50%; }
.check span::after { content: ''; width: 9px; height: 16px; margin-top: -4px; border: solid rgb(var(--v-theme-on-primary)); border-width: 0 3px 3px 0; transform: rotate(45deg) scale(0); transition: transform .15s; }
.check input:checked + span { background: rgb(var(--v-theme-primary)); border-color: rgb(var(--v-theme-primary)); }
.check input:checked + span::after { transform: rotate(45deg) scale(1); }
.check input:focus-visible + span { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 3px; }
</style>

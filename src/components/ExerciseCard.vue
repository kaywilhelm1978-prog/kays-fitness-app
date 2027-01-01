<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronDown, ChevronUp, Info, MessageSquarePlus, Minus, Plus, Replace, SkipForward, TrendingUp, Undo2 } from '@lucide/vue'
import type { SessionExercise } from '../types'
import { useData } from '../stores/data'
import { useTraining } from '../stores/training'
import { lastPerformance, maxWeight, num, repsLabel, sidesOf, STATUS_LABEL, statusOf, suggestWeight } from '../lib/calc'
import { swapItem } from '../lib/planning'
import { fmtDate } from '../lib/dates'
import { unlockAudio } from '../lib/device'
import EquipmentPhoto from './EquipmentPhoto.vue'
import NumField from './NumField.vue'
import CardioPanel from './CardioPanel.vue'
import SetRows from './SetRows.vue'
import ReplaceDialog from './ReplaceDialog.vue'

const props = defineProps<{ entry: SessionExercise }>()
const data = useData(), t = useTraining()
const open = ref(!props.entry.done && !props.entry.skipped)
const notes = ref(!!(props.entry.note || props.entry.complaint)), swap = ref(false)
watch(() => props.entry.done || props.entry.skipped, (v) => { open.value = !v })

const eq = computed(() => (props.entry.equipmentId ? data.eqById.get(props.entry.equipmentId) : undefined))
const exercise = computed(() => data.exById.get(props.entry.exerciseId))
const status = computed(() => statusOf(props.entry))
const settings = computed(() => eq.value?.settings.filter((s) => s.value.trim()) ?? [])
const last = computed(() => lastPerformance(data.sessions, props.entry.exerciseId))
const lastText = computed(() => {
  const l = last.value
  if (!l) return ''
  const c = l.entry.cardio, w = maxWeight(l.entry), sets = l.entry.sets.filter((s) => s.done)
  const reps = (right: boolean) => sets.map((s) => num((right ? s.right : s)?.reps)).join('/')
  const two = sets.some((s) => sidesOf(s).length > 1)
  const what = c
    ? [`${num(c.minutes)} min`, c.speed && `${num(c.speed)} km/h`, c.incline && `${num(c.incline)} %`, c.resistance && `Stufe ${num(c.resistance)}`].filter(Boolean).join(', ')
    : (w != null ? `${num(w)} kg × ` : '') + (two ? `L ${reps(false)}, R ${reps(true)}` : reps(false)) + (l.entry.timed ? ' s' : '')
  return `${what} am ${fmtDate(l.session.date)}`
})
const current = computed(() => (props.entry.sets.find((s) => !s.done) ?? props.entry.sets[props.entry.sets.length - 1])?.weight ?? null)
const suggestion = computed(() => {
  if (!data.settings.suggestions || props.entry.kind !== 'strength' || !props.entry.sets.length || props.entry.sets.some((s) => s.done) || props.entry.complaint.trim()) return null
  const s = suggestWeight(data.sessions, props.entry.exerciseId, props.entry.repsMax, props.entry.sets.length, data.stepUp(props.entry.equipmentId))
  return s != null && s > (current.value ?? 0) ? s : null
})
const target = computed(() => props.entry.cardio
  ? `${props.entry.cardio.plannedMinutes} min`
  : `${props.entry.sets.length} × ${repsLabel(props.entry)}${props.entry.timed ? ' s' : ''}${props.entry.perSide ? ` ${props.entry.perSide}` : ''}`)
const rate = computed(() => data.settings.trackRir && !props.entry.cardio && props.entry.pattern !== 'mobility' && !props.entry.replacedBy && props.entry.sets.length > 0 && props.entry.sets.every((s) => s.done))

const planItem = computed(() => {
  const s = t.session
  for (const p of data.plans) for (const w of p.workouts) if (w.id === s?.workoutId) {
    const item = w.items.find((i) => i.id === props.entry.itemId)
    if (item) return { plan: p, workout: w, item }
  }
  return null
})
async function replace(id: string, permanent: boolean) {
  const hit = planItem.value, ex = data.exById.get(id)
  t.replace(props.entry, id)
  if (permanent && hit && ex) { swapItem(hit.item, ex); await data.save('plans', hit.plan) }
  data.toast = permanent ? `${ex?.name} steht jetzt dauerhaft im Plan.` : `${ex?.name} ersetzt die Übung nur heute.`
}
</script>

<template>
  <v-card v-if="entry.replacedBy" class="ex swapped row">
    <div class="grow"><h3>{{ entry.name }}</h3><span class="small muted">Ersetzt durch {{ t.replacement(entry)?.name }}<template v-if="entry.sets.some((s) => s.done)">, {{ entry.sets.filter((s) => s.done).length }} Sätze gemacht</template></span></div>
    <v-btn v-if="t.canUndoReplace(entry)" variant="text" :prepend-icon="Undo2" @click="t.undoReplace(entry)">Rückgängig</v-btn>
  </v-card>
  <v-card v-else class="ex" :class="{ done: entry.done, skipped: entry.skipped }">
    <div class="head">
      <div class="photo"><EquipmentPhoto :photo="exercise?.image ?? eq?.photo" :alt="`Gerät: ${entry.equipmentName}`" :kind="entry.kind" /></div>
      <button class="tap grow" type="button" :aria-expanded="open" @click="open = !open">
        <h3>{{ entry.name }}</h3>
        <span class="small muted">{{ target }}<template v-if="status !== 'planned'"> · <b class="st" :class="status">{{ STATUS_LABEL[status] }}</b></template></span>
        <span class="small muted row" style="gap: 4px">{{ entry.primary.join(', ') }}<component :is="open ? ChevronUp : ChevronDown" :size="18" aria-hidden="true" /></span>
      </button>
      <label class="check big cap"><input type="checkbox" :checked="entry.done" :aria-label="`${entry.name} komplett erledigt`"
        @change="unlockAudio(); t.toggleExercise(entry)" /><span /><small aria-hidden="true">{{ entry.done ? 'Fertig' : 'Übung' }}</small></label>
    </div>

    <div v-if="rate" class="rate stack" style="gap: 6px">
      <div class="row wrap" style="gap: 6px" role="group" :aria-label="`Kraftreserve ${entry.name}`"><span class="small muted lab">Noch möglich (RIR)</span>
        <button v-for="n in [0, 1, 2, 3, 4]" :key="n" type="button" class="pill num" :aria-pressed="entry.rir === n" :aria-label="`${n}${n === 4 ? ' oder mehr' : ''} Wiederholungen Reserve`" @click="entry.rir = entry.rir === n ? null : n">{{ n }}{{ n === 4 ? '+' : '' }}</button></div>
      <div class="row wrap" style="gap: 6px" role="group" :aria-label="`Technik ${entry.name}`"><span class="small muted lab">Technik</span>
        <button v-for="[v, l] in ([['clean', 'sauber'], ['shaky', 'unsauber']] as const)" :key="v" type="button" class="pill" :aria-pressed="entry.technique === v" @click="entry.technique = entry.technique === v ? null : v">{{ l }}</button></div>
    </div>

    <v-expand-transition>
      <div v-if="open">
        <div class="body stack">
          <p v-if="lastText" class="small"><span class="muted">Letztes Training:</span> {{ lastText }}</p>
          <p v-else-if="!entry.cardio" class="small muted">Noch kein Eintrag. Wähle ein Gewicht, bei dem etwa zwei Wiederholungen in Reserve bleiben.</p>
          <p v-if="settings.length" class="small"><span class="muted">Einstellung:</span> {{ settings.map((s) => `${s.label} ${s.value}`).join(' · ') }}</p>
          <p v-if="exercise?.hint" class="small muted">{{ exercise.hint }}</p>

          <CardioPanel v-if="entry.cardio" :entry="entry" />
          <template v-else>
            <div v-if="suggestion" class="stack" style="gap: 4px">
              <v-btn variant="tonal" color="primary" :prepend-icon="TrendingUp" class="suggest" @click="t.setWeight(entry, suggestion)">Optional {{ num(suggestion) }} kg probieren</v-btn>
              <span class="small muted">Nur bei sauberer Technik und zwei Wiederholungen Reserve.</span>
            </div>
            <div v-if="entry.kind === 'strength'" class="row">
              <span class="grow small muted">Aktuelles Gewicht<br />für offene Sätze</span>
              <div v-if="eq?.weights.length" class="row" style="gap: 6px" role="group" aria-label="Aktuelles Trainingsgewicht">
                <button type="button" class="pill" :aria-pressed="!current" @click="t.setWeight(entry, null)">Ohne</button>
                <button v-for="w in eq.weights" :key="w" type="button" class="pill" :aria-pressed="current === w" @click="t.setWeight(entry, w)">{{ num(w) }} kg</button>
              </div>
              <NumField v-else style="width: 190px" :model-value="current" label="Aktuelles Trainingsgewicht" unit="kg" :step="eq?.step || data.settings.weightStep" :max="999" stepper
                @update:model-value="t.setWeight(entry, $event)" />
            </div>
            <SetRows :entry="entry" checks @weight="(i, v, r) => t.editWeight(entry, i, v, r)" @reps="t.touch()" @toggle="unlockAudio(); t.toggleSet(entry, $event)" />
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
            <v-btn v-if="!entry.done" variant="text" size="small" :prepend-icon="Replace" @click="swap = true">Übung ersetzen</v-btn>
            <v-btn v-if="!entry.skipped && !entry.done" variant="text" size="small" :prepend-icon="SkipForward" @click="t.setSkipped(entry, true)">
              {{ status === 'active' ? 'Übung abbrechen' : 'Überspringen' }}</v-btn>
            <v-btn v-if="entry.skipped" variant="text" size="small" :prepend-icon="Undo2" @click="t.setSkipped(entry, false)">{{ status === 'aborted' ? 'Fortsetzen' : 'Doch machen' }}</v-btn>
            <v-btn v-if="exercise" variant="text" size="small" :prepend-icon="Info" :to="`/uebung/${exercise.id}`">Anleitung</v-btn>
          </div>
        </div>
      </div>
    </v-expand-transition>
    <ReplaceDialog v-model="swap" :exercise-id="entry.exerciseId" :location="t.session?.location ?? 'studio'" :used="t.countable.map((e) => e.exerciseId)" in-training :can-permanent="!!planItem" @replace="replace" />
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
.swapped { padding: 12px 8px 12px 14px; display: flex; }
.st { font-weight: 600; }
.st.done, .st.active { color: rgb(var(--v-theme-primary)); }
.st.aborted, .st.skipped { color: rgb(var(--v-theme-warning)); }
.rate { padding: 0 12px 12px; }
.lab { flex: 0 0 132px; }
</style>

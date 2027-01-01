<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Flag, Plus, Timer, Trash2 } from '@lucide/vue'
import { useTraining } from '../stores/training'
import { useRest } from '../stores/rest'
import { useData } from '../stores/data'
import { clock, wasTrained } from '../lib/calc'
import { fmtLong } from '../lib/dates'
import { unlockAudio } from '../lib/device'
import ExerciseCard from '../components/ExerciseCard.vue'
import ExercisePicker from '../components/ExercisePicker.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import NumField from '../components/NumField.vue'

const t = useTraining(), rest = useRest(), data = useData(), router = useRouter()
const picker = ref(false), finish = ref(false), discard = ref(false)
const duration = ref<number | null>(0)
const open = computed(() => t.openCount)
const anything = computed(() => t.session?.exercises.some((e) => wasTrained(e) || e.cardio?.elapsedMs || e.cardio?.runningSince) ?? false)
function askFinish() { duration.value = Math.max(1, Math.round(t.elapsed / 60_000)); finish.value = true }
async function doFinish() {
  finish.value = false
  const s = await t.finish(duration.value ?? 0)
  if (s) await router.replace(`/historie/${s.id}`)
  data.toast = 'Training gespeichert. Gut gemacht.'
}
async function doDiscard() { await t.discard(); await router.replace('/') }
</script>

<template>
  <div v-if="t.session" class="page">
    <header class="top">
      <div class="row">
        <div class="grow">
          <h1>{{ t.session.title }}</h1>
          <p v-if="t.session.date !== data.today" class="small muted">Begonnen am {{ fmtLong(t.session.date) }}</p>
        </div>
        <div class="num time" role="timer" aria-label="Trainingsdauer">{{ clock(t.elapsed) }}</div>
      </div>
      <div class="row">
        <v-progress-linear class="grow" :model-value="t.progress" color="primary" height="10" rounded aria-label="Trainingsfortschritt" />
        <span class="num">{{ t.doneCount }}/{{ t.countable.length }} · {{ t.progress }} %</span>
      </div>
    </header>
    <p class="small muted">Bewege das Gewicht kontrolliert, atme gleichmäßig ohne Pressatmung und behalte zwei Wiederholungen in Reserve.</p>

    <div class="cols"><ExerciseCard v-for="e in t.session.exercises" :key="e.id" :entry="e" /></div>
    <p v-if="!t.session.exercises.length" class="muted">Noch keine Übung im Training. Füge die erste hinzu.</p>

    <div class="row wrap">
      <v-btn variant="tonal" :prepend-icon="Plus" :disabled="t.full" @click="picker = true">Übung hinzufügen</v-btn>
      <v-btn variant="tonal" :prepend-icon="Timer" @click="unlockAudio(); rest.start(t.session.restSeconds ?? data.settings.restSeconds)">Pausentimer</v-btn>
    </div>
    <p v-if="t.full" class="small muted">Zu Hause sind höchstens drei Übungen vorgesehen. Du kannst einzelne Übungen ersetzen.</p>
    <v-textarea v-model="t.session.notes" label="Notizen zum Training" />
    <v-btn size="x-large" color="primary" :prepend-icon="Flag" block @click="askFinish">Training abschließen</v-btn>
    <v-btn variant="text" color="error" :prepend-icon="Trash2" @click="discard = true">Training verwerfen</v-btn>

    <ExercisePicker v-model="picker" :location="t.session.location" @pick="t.addExercise" />
    <v-dialog v-model="finish" aria-label="Training abschließen">
      <v-card class="pad stack">
        <h2>Training abschließen</h2>
        <p v-if="!anything" class="muted">Du hast noch nichts abgehakt. Gespeichert wird dann ein leeres Training.</p>
        <p v-else-if="open" class="muted">{{ open === 1 ? 'Eine Übung ist' : `${open} Übungen sind` }} noch offen. Nicht abgehakte Sätze zählen nicht mit.</p>
        <p v-else-if="t.skippedCount" class="muted">{{ t.skippedCount === 1 ? 'Eine Übung wurde' : `${t.skippedCount} Übungen wurden` }} übersprungen oder abgebrochen und {{ t.skippedCount === 1 ? 'zählt' : 'zählen' }} nicht als absolviert.</p>
        <p v-else class="muted">Alles erledigt.</p>
        <NumField v-model="duration" label="Trainingsdauer" unit="min" :max="600" integer stepper show-label required />
        <div class="row" style="justify-content: flex-end"><v-btn variant="text" @click="finish = false">Weiter trainieren</v-btn><v-btn color="primary" @click="doFinish">Speichern</v-btn></div>
      </v-card>
    </v-dialog>
    <ConfirmDialog v-model="discard" title="Training verwerfen?" text="Alle Eingaben dieses Trainings werden gelöscht." action="Verwerfen" danger @confirm="doDiscard" />
  </div>
  <div v-else class="page">
    <h1>Kein laufendes Training</h1>
    <p class="muted">Starte ein Training im Bereich „Heute“.</p>
    <v-btn color="primary" to="/" style="align-self: flex-start">Zu Heute</v-btn>
  </div>
</template>

<style scoped>
.top { position: sticky; top: 0; z-index: 5; background: rgb(var(--v-theme-background)); padding: 12px 0; display: grid; gap: 10px; margin-top: -12px; }
.top h1 { font-size: 1.7rem; }
.time { font-size: 1.7rem; }
</style>

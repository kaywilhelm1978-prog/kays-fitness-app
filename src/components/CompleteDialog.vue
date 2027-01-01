<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Workout } from '../types'
import { useData } from '../stores/data'
import { useTraining } from '../stores/training'
import { estimateMinutes } from '../lib/calc'
import { fmtLong } from '../lib/dates'
import NumField from './NumField.vue'
/** Ganze Einheit abhaken: das laufende Training oder direkt eine geplante Einheit. */
const open = defineModel<boolean>({ required: true })
const props = defineProps<{ workout: Workout | null; date: string }>()
const data = useData(), t = useTraining()
const minutes = ref<number | null>(0), busy = ref(false)
watch(open, (v) => {
  if (!v) return
  minutes.value = t.session ? Math.max(1, Math.round(t.elapsed / 60_000)) : props.workout ? estimateMinutes(props.workout, data.exById, data.settings.restSeconds) : 0
})
const title = computed(() => t.session?.title ?? props.workout?.title ?? '')
const day = computed(() => t.session?.date ?? props.date)
async function save() {
  if (busy.value) return
  busy.value = true
  await t.complete(props.workout, minutes.value ?? 0, props.date)
  busy.value = false; open.value = false
  data.toast = 'Einheit abgeschlossen. Gut gemacht.'
}
</script>

<template>
  <v-dialog v-model="open" aria-label="Einheit abschließen">
    <v-card class="pad stack">
      <h2>{{ title }} abschließen</h2>
      <p class="muted">{{ fmtLong(day) }}</p>
      <p>Alle noch offenen Übungen werden mit den eingetragenen Gewichten und Wiederholungen als erledigt gespeichert. Übersprungene bleiben übersprungen.</p>
      <NumField v-model="minutes" label="Trainingsdauer" unit="min" :max="600" integer stepper show-label required />
      <div class="row" style="justify-content: flex-end"><v-btn variant="text" @click="open = false">Abbrechen</v-btn><v-btn color="primary" :loading="busy" @click="save">Abschließen</v-btn></div>
    </v-card>
  </v-dialog>
</template>

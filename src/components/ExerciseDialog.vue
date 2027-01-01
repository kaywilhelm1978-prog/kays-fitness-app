<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Exercise } from '../types'
import { MUSCLES } from '../types'
import { useData } from '../stores/data'
import { uid } from '../lib/calc'
import { plain } from '../lib/db'
import { LEVELS, MECHANICS, PATTERNS, PLACES, options, validVideo } from '../lib/labels'
import NumField from './NumField.vue'
const open = defineModel<boolean>({ required: true })
const props = defineProps<{ exercise: Exercise | null; equipmentId?: string }>()
const emit = defineEmits<{ saved: [id: string] }>()
const data = useData()
const blank = (): Exercise => ({
  id: uid(), name: '', nameEn: '', kind: 'strength', equipmentId: props.equipmentId ?? null, accessory: '', place: 'studio', level: 1, primary: [], secondary: [],
  mechanic: 'isolation', pattern: 'push', perSide: '', timed: false, recSets: 3, recRepsMin: 10, recRepsMax: 12, recRest: 60, weight: null, hint: '', description: '',
  steps: [], mistakes: [], breathing: '', safety: '', image: null, video: '', notes: '', favorite: false, alternatives: [], archived: false,
})
const f = ref(blank()), steps = ref(''), mistakes = ref('')
watch(open, (v) => { if (v) { f.value = props.exercise ? plain(props.exercise) : blank(); steps.value = f.value.steps.join('\n'); mistakes.value = f.value.mistakes.join('\n') } }, { immediate: true })
const kinds = [{ value: 'strength', title: 'Kraft mit Gewicht' }, { value: 'bodyweight', title: 'Körpergewicht' }, { value: 'crosstrainer', title: 'Cardio mit Widerstand' }, { value: 'treadmill', title: 'Cardio mit Tempo und Steigung' }]
const sides = [{ value: '', title: 'Nein' }, ...['je Arm', 'je Bein', 'je Seite', 'je Richtung'].map((v) => ({ value: v, title: v }))]
const equipment = computed(() => [{ value: null, title: 'Ohne Gerät' }, ...data.equipment.filter((e) => !e.archived || e.id === f.value.equipmentId).map((e) => ({ value: e.id, title: data.equipmentName(e.id) }))])
const others = computed(() => data.exercises.filter((e) => e.id !== f.value.id && !e.archived).map((e) => ({ value: e.id, title: e.name })).sort((a, b) => a.title.localeCompare(b.title, 'de')))
const twin = computed(() => data.exercises.some((e) => e.id !== f.value.id && e.name.trim().toLowerCase() === f.value.name.trim().toLowerCase()))
const ok = computed(() => !!f.value.name.trim() && !twin.value && validVideo(f.value.video))
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
async function save() {
  if (!ok.value) return
  const e: Exercise = { ...plain(f.value), name: f.value.name.trim(), video: f.value.video.trim(), steps: lines(steps.value), mistakes: lines(mistakes.value), recRepsMin: Math.min(f.value.recRepsMin, f.value.recRepsMax) }
  await data.upsert('exercises', e)
  open.value = false
  emit('saved', e.id)
}
</script>

<template>
  <v-dialog v-model="open" scrollable :aria-label="exercise ? 'Übung bearbeiten' : 'Neue Übung'">
    <v-card>
      <form class="pad stack" style="overflow-y: auto; gap: 16px" @submit.prevent="save">
        <h2>{{ exercise ? 'Übung bearbeiten' : 'Neue Übung' }}</h2>
        <v-text-field v-model="f.name" label="Name" required :error-messages="twin && f.name ? 'Eine Übung mit diesem Namen gibt es schon.' : ''" />
        <v-text-field v-model="f.nameEn" label="Englischer Name" />
        <v-select v-model="f.kind" :items="kinds" label="Art" />
        <v-select v-model="f.equipmentId" :items="equipment" label="Gerät" />
        <v-text-field v-model="f.accessory" label="Zubehör" />
        <v-select v-model="f.primary" :items="[...MUSCLES]" label="Primäre Muskelgruppen" multiple chips />
        <v-select v-model="f.secondary" :items="[...MUSCLES]" label="Sekundäre Muskelgruppen" multiple chips />
        <v-select v-model="f.place" :items="options(PLACES)" label="Trainingsort" />
        <v-select v-model="f.level" :items="LEVELS.map((title, i) => ({ value: i + 1, title }))" label="Schwierigkeitsgrad" />
        <v-select v-model="f.mechanic" :items="options(MECHANICS)" label="Übungstyp" />
        <v-select v-model="f.pattern" :items="options(PATTERNS)" label="Bewegung" />
        <v-select v-model="f.perSide" :items="sides" label="Links und rechts getrennt?" />
        <v-switch v-model="f.timed" label="Haltezeit in Sekunden" />
        <div class="g"><NumField :model-value="f.recSets" label="Sätze" :min="0" :max="20" integer required show-label @update:model-value="f.recSets = $event!" />
          <NumField :model-value="f.recRepsMin" :label="f.timed ? 'Sek. von' : 'Wdh. von'" :max="600" integer required show-label @update:model-value="f.recRepsMin = $event!" />
          <NumField :model-value="f.recRepsMax" :label="f.timed ? 'Sek. bis' : 'Wdh. bis'" :max="600" integer required show-label @update:model-value="f.recRepsMax = $event!" />
          <NumField :model-value="f.recRest" label="Pause" unit="s" :max="600" integer required show-label @update:model-value="f.recRest = $event!" /></div>
        <v-text-field v-model="f.hint" label="Kurzhinweis in der Checkliste" />
        <v-textarea v-model="f.description" label="Beschreibung" />
        <v-textarea v-model="steps" label="Ausführung, ein Schritt pro Zeile" />
        <v-textarea v-model="mistakes" label="Typische Fehler, einer pro Zeile" />
        <v-textarea v-model="f.breathing" label="Atmung" /><v-textarea v-model="f.safety" label="Sicherheit" />
        <v-text-field v-model="f.video" label="Link zum Anleitungsvideo" type="url" placeholder="https://" :error-messages="validVideo(f.video) ? '' : 'Bitte einen vollständigen Link mit https:// eingeben.'" />
        <v-autocomplete v-model="f.alternatives" :items="others" label="Bevorzugte Alternativen" multiple chips />
        <v-switch v-if="exercise" v-model="f.archived" label="Archiviert (bleibt in der Historie)" />
        <div class="row" style="justify-content: flex-end">
          <v-btn variant="text" @click="open = false">Abbrechen</v-btn>
          <v-btn type="submit" color="primary" :disabled="!ok">Speichern</v-btn>
        </div>
      </form>
    </v-card>
  </v-dialog>
</template>

<style scoped>.g { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 10px; }</style>

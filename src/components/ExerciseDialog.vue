<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Exercise } from '../types'
import { MUSCLES } from '../types'
import { useData } from '../stores/data'
import { uid } from '../lib/calc'
import { plain } from '../lib/db'
const open = defineModel<boolean>({ required: true })
const props = defineProps<{ exercise: Exercise | null; equipmentId?: string }>()
const data = useData()
const blank = (): Exercise => ({ id: uid(), name: '', kind: 'strength', equipmentId: props.equipmentId ?? null, primary: [], secondary: [], perSide: '', hint: '', archived: false })
const f = ref(blank())
watch(open, (v) => { if (v) f.value = props.exercise ? plain(props.exercise) : blank() }, { immediate: true })
const kinds = [{ value: 'strength', title: 'Kraft mit Gewicht' }, { value: 'bodyweight', title: 'Körpergewicht' }, { value: 'crosstrainer', title: 'Cardio mit Widerstand' }, { value: 'treadmill', title: 'Cardio mit Tempo und Steigung' }]
const sides = [{ value: '', title: 'Nein' }, ...['je Arm', 'je Bein', 'je Seite', 'je Richtung'].map((v) => ({ value: v, title: v }))]
const equipment = computed(() => [{ value: null, title: 'Ohne Gerät' }, ...data.equipment.filter((e) => !e.archived || e.id === f.value.equipmentId)
  .map((e) => ({ value: e.id, title: [e.manufacturer, e.name].filter(Boolean).join(' ') }))])
async function save() {
  if (!f.value.name.trim()) return
  f.value.name = f.value.name.trim()
  await data.upsert('exercises', plain(f.value))
  open.value = false
}
</script>

<template>
  <v-dialog v-model="open" scrollable :aria-label="exercise ? 'Übung bearbeiten' : 'Neue Übung'">
    <v-card>
      <form class="pad stack" style="overflow-y: auto; gap: 16px" @submit.prevent="save">
        <h2>{{ exercise ? 'Übung bearbeiten' : 'Neue Übung' }}</h2>
        <v-text-field v-model="f.name" label="Name" required />
        <v-select v-model="f.kind" :items="kinds" label="Art" />
        <v-select v-model="f.equipmentId" :items="equipment" label="Gerät" />
        <v-select v-model="f.primary" :items="[...MUSCLES]" label="Primäre Muskelgruppen" multiple chips />
        <v-select v-model="f.secondary" :items="[...MUSCLES]" label="Sekundäre Muskelgruppen" multiple chips />
        <v-select v-model="f.perSide" :items="sides" label="Wiederholungen pro Seite?" />
        <v-textarea v-model="f.hint" label="Hinweis zur Ausführung" />
        <v-switch v-if="exercise" v-model="f.archived" label="Archiviert (bleibt in der Historie)" />
        <div class="row" style="justify-content: flex-end">
          <v-btn variant="text" @click="open = false">Abbrechen</v-btn>
          <v-btn type="submit" color="primary" :disabled="!f.name.trim()">Speichern</v-btn>
        </div>
      </form>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Location } from '../types'
import { useData } from '../stores/data'
import { alternativesFor, fitsPlace, type Alternative } from '../lib/alternatives'
import { lastPerformance, maxWeight, num } from '../lib/calc'
import EquipmentPhoto from './EquipmentPhoto.vue'

const open = defineModel<boolean>({ required: true })
const props = defineProps<{
  exerciseId: string
  location: Location
  /** Übungen, die schon im Training stehen */
  used: string[]
  /** Auswahl „nur dieses Training / dauerhaft“ anbieten */
  inTraining?: boolean
  canPermanent?: boolean
}>()
const emit = defineEmits<{ replace: [exerciseId: string, permanent: boolean] }>()
const data = useData()
const chosen = ref<Alternative | null>(null), anywhere = ref(false)
watch(open, (v) => { if (v) { chosen.value = null; anywhere.value = false } })
const current = computed(() => data.exById.get(props.exerciseId))
const list = computed(() => current.value ? alternativesFor(current.value, data.exercises, anywhere.value ? null : props.location).filter((a) => !props.used.includes(a.exercise.id)) : [])
const hidden = computed(() => current.value ? alternativesFor(current.value, data.exercises, null).some((a) => !fitsPlace(a.exercise, props.location) && !props.used.includes(a.exercise.id)) : false)
const last = (id: string) => { const l = lastPerformance(data.sessions, id), w = l && maxWeight(l.entry); return w != null ? `zuletzt ${num(w)} kg` : 'noch ohne Gewicht' }
function pick(a: Alternative) { if (props.inTraining) chosen.value = a; else done(a, true) }
function done(a: Alternative, permanent: boolean) { open.value = false; emit('replace', a.exercise.id, permanent) }
</script>

<template>
  <v-dialog v-model="open" scrollable aria-label="Übung ersetzen">
    <v-card>
      <template v-if="!chosen">
        <div class="pad stack" style="gap: 6px"><h2>{{ current?.name }} ersetzen</h2><p class="small muted">Jede Übung behält ihre eigene Historie. Gewichte werden nicht übertragen.</p></div>
        <div class="list">
          <button v-for="a in list" :key="a.exercise.id" type="button" class="tap item" @click="pick(a)">
            <span class="p"><EquipmentPhoto :photo="data.photoOf(a.exercise)" alt="" :kind="a.exercise.kind" /></span>
            <span class="grow"><b>{{ a.exercise.name }}</b>
              <span class="small muted">{{ [data.equipmentName(a.exercise.equipmentId) || 'Ohne Gerät', a.exercise.kind === 'strength' ? last(a.exercise.id) : ''].filter(Boolean).join(' · ') }}</span>
              <span class="chip" :class="{ main: a.same }">{{ a.same ? 'Gleiche Hauptmuskeln' : 'Ähnliche Muskelgruppe' }}</span></span>
          </button>
          <p v-if="!list.length" class="pad muted">Keine passende Alternative gefunden.</p>
        </div>
        <div class="pad row wrap" style="justify-content: space-between">
          <v-btn v-if="hidden && !anywhere" variant="text" @click="anywhere = true">{{ location === 'home' ? 'Auch Studioübungen' : 'Auch Heimübungen' }}</v-btn><span v-else />
          <v-btn variant="text" @click="open = false">Abbrechen</v-btn></div>
      </template>
      <div v-else class="pad stack">
        <h2>Mit {{ chosen.exercise.name }} ersetzen</h2>
        <p class="muted">Wie lange soll der Tausch gelten?</p>
        <v-btn size="large" color="primary" @click="done(chosen, false)">Nur für dieses Training</v-btn>
        <v-btn v-if="canPermanent" size="large" variant="tonal" @click="done(chosen, true)">Dauerhaft im Trainingsplan</v-btn>
        <v-btn variant="text" @click="chosen = null">Andere Übung wählen</v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.list { overflow-y: auto; }
.item { display: flex; gap: 12px; align-items: center; padding: 10px 16px; }
.item .grow > * { display: block; width: fit-content; }
.item .chip { margin-top: 5px; }
.p { width: 60px; height: 60px; border-radius: 12px; overflow: hidden; flex: none; }
</style>

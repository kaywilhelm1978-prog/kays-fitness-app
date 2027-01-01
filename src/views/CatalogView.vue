<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus } from '@lucide/vue'
import type { Equipment, Exercise } from '../types'
import { useData } from '../stores/data'
import { uid } from '../lib/calc'
import EquipmentPhoto from '../components/EquipmentPhoto.vue'
import ExerciseDialog from '../components/ExerciseDialog.vue'

const data = useData(), router = useRouter()
const tab = ref<'geraete' | 'uebungen'>('geraete')
const q = ref(''), archived = ref(false)
const hit = (s: string) => s.toLowerCase().includes((q.value ?? '').trim().toLowerCase())
const equipment = computed(() => data.equipment.filter((e) => e.archived === archived.value && hit(`${e.manufacturer} ${e.name} ${e.primary.join(' ')}`)).sort((a, b) => a.name.localeCompare(b.name, 'de')))
const exercises = computed(() => data.exercises.filter((e) => e.archived === archived.value && hit(`${e.name} ${e.primary.join(' ')}`)).sort((a, b) => a.name.localeCompare(b.name, 'de')))
const dialog = ref(false), current = ref<Exercise | null>(null)
async function addEquipment() {
  const e: Equipment = { id: uid(), name: 'Neues Gerät', manufacturer: '', photo: null, primary: [], secondary: [], settings: [{ label: 'Sitzhöhe', value: '' }], notes: '', archived: false }
  await data.upsert('equipment', e); await router.push({ path: `/geraet/${e.id}`, query: { edit: '1' } })
}
function add() { if (tab.value === 'geraete') void addEquipment(); else { current.value = null; dialog.value = true } }
</script>

<template>
  <div class="page">
    <header class="row"><h1 class="grow">Übungen und Geräte</h1><v-btn color="primary" :prepend-icon="Plus" @click="add">Neu</v-btn></header>
    <v-tabs v-model="tab" color="primary" grow><v-tab value="geraete">Geräte</v-tab><v-tab value="uebungen">Übungen</v-tab></v-tabs>
    <div class="row wrap"><v-text-field v-model="q" class="grow" style="flex-basis: 220px" label="Name oder Muskelgruppe suchen" clearable /><v-switch v-model="archived" label="Archiv" /></div>
    <div v-if="tab === 'geraete'" class="grid">
      <router-link v-for="e in equipment" :key="e.id" :to="`/geraet/${e.id}`" class="g">
        <EquipmentPhoto :photo="e.photo" :alt="`Foto ${e.name}`" :kind="e.primary.includes('Ausdauer') ? 'treadmill' : 'strength'" />
        <span class="cap"><b>{{ e.name }}</b><span class="small">{{ [e.manufacturer, e.primary.join(', ')].filter(Boolean).join(' · ') }}</span></span>
      </router-link>
    </div>
    <div v-else class="list">
      <button v-for="e in exercises" :key="e.id" type="button" class="tap row li" :aria-label="`${e.name} bearbeiten`" @click="current = e; dialog = true">
        <span class="p"><EquipmentPhoto :photo="e.equipmentId ? data.eqById.get(e.equipmentId)?.photo : null" alt="" :kind="e.kind" /></span>
        <span class="grow"><b>{{ e.name }}</b><br /><span class="small muted">{{ [...e.primary, ...e.secondary].join(', ') }}</span></span>
      </button>
    </div>
    <p v-if="!(tab === 'geraete' ? equipment : exercises).length" class="muted">{{ archived ? 'Das Archiv ist leer.' : 'Nichts gefunden.' }}</p>
    <ExerciseDialog v-model="dialog" :exercise="current" />
  </div>
</template>

<style scoped>
.grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(155px, 1fr)); }
.g { position: relative; aspect-ratio: 4 / 5; border-radius: 20px; overflow: hidden; color: #fff; text-decoration: none; }
.cap { position: absolute; inset: auto 0 0; padding: 44px 12px 12px; background: linear-gradient(transparent, rgba(6, 12, 8, .9) 45%); display: flex; flex-direction: column; line-height: 1.25; }
.list { display: grid; gap: 4px 20px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); }
.li { display: flex; padding: 6px 0; }
.p { width: 56px; height: 56px; border-radius: 12px; overflow: hidden; flex: none; }
</style>

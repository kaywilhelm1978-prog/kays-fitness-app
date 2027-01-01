<script lang="ts">
import { reactive } from 'vue'
import type { Muscle } from '../types'
/** Bleibt beim Öffnen einer Übung und beim Zurückgehen erhalten. */
const f = reactive({ tab: 'uebungen' as 'uebungen' | 'muskeln' | 'geraete', q: '', muscle: null as Muscle | null, equipment: null as string | null, place: null as 'studio' | 'home' | null,
  level: null as number | null, mechanic: null as string | null, trained: null as 'yes' | 'no' | null, fav: false, archived: false, open: false })
</script>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { CalendarPlus, LayoutGrid, List, Plus, SlidersHorizontal } from '@lucide/vue'
import type { Equipment, Exercise } from '../types'
import { MUSCLES } from '../types'
import { useData } from '../stores/data'
import { maxWeight, num, uid, wasTrained } from '../lib/calc'
import { fitsPlace } from '../lib/alternatives'
import { LEVELS } from '../lib/labels'
import EquipmentPhoto from '../components/EquipmentPhoto.vue'
import ExerciseDialog from '../components/ExerciseDialog.vue'
import AddToPlanDialog from '../components/AddToPlanDialog.vue'
import MuscleMap from '../components/MuscleMap.vue'
import FavButton from '../components/FavButton.vue'

const data = useData(), router = useRouter()
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'de')
const hit = (s: string) => (f.q ?? '').trim().toLowerCase().split(/\s+/).every((w) => s.toLowerCase().includes(w))
const equipment = computed(() => data.equipment.filter((e) => e.archived === f.archived && hit(`${e.manufacturer} ${e.name} ${e.primary.join(' ')}`)).sort(byName))
/** Letztes Gewicht je Übung; Eintrag vorhanden = schon trainiert. */
const last = computed(() => {
  const m = new Map<string, number | null>()
  for (const s of data.sessions) for (const e of s.exercises) if (wasTrained(e) && m.get(e.exerciseId) == null) m.set(e.exerciseId, maxWeight(e))
  return m
})
const exercises = computed(() => data.exercises.filter((e) => e.archived === f.archived
  && hit(`${e.name} ${e.nameEn} ${e.primary.join(' ')} ${data.equipmentName(e.equipmentId)}`)
  && (!f.muscle || e.primary.includes(f.muscle) || e.secondary.includes(f.muscle))
  && (!f.equipment || (f.equipment === 'none' ? !e.equipmentId : e.equipmentId === f.equipment))
  && (!f.place || fitsPlace(e, f.place)) && (!f.level || e.level === f.level) && (!f.mechanic || e.mechanic === f.mechanic)
  && (!f.trained || last.value.has(e.id) === (f.trained === 'yes')) && (!f.fav || e.favorite))
  .sort((a, b) => (f.muscle ? Number(b.primary.includes(f.muscle)) - Number(a.primary.includes(f.muscle)) : 0) || byName(a, b)))
const active = computed(() => [f.muscle, f.equipment, f.place, f.level, f.mechanic, f.trained, f.fav, f.archived].filter(Boolean).length)
function reset() { Object.assign(f, { muscle: null, equipment: null, place: null, level: null, mechanic: null, trained: null, fav: false, archived: false, q: '' }) }
const forMuscle = computed(() => {
  const m = f.muscle
  if (!m) return []
  const all = data.exercises.filter((e) => !e.archived).sort(byName)
  return [{ t: 'Trainiert als Hauptmuskel', l: all.filter((e) => e.primary.includes(m)) }, { t: 'Hilft mit', l: all.filter((e) => e.secondary.includes(m)) }].filter((g) => g.l.length)
})
const any = (title: string) => ({ value: null, title })
const items = {
  muscle: [any('Alle Muskelgruppen'), ...MUSCLES.map((m) => ({ value: m, title: m }))], place: [any('Alle Orte'), { value: 'studio', title: 'Studio' }, { value: 'home', title: 'Zuhause' }],
  level: [any('Alle'), ...LEVELS.map((title, i) => ({ value: i + 1, title }))], mechanic: [any('Alle Typen'), { value: 'compound', title: 'Mehrgelenkübungen' }, { value: 'isolation', title: 'Isolationsübungen' }],
  trained: [any('Alle'), { value: 'yes', title: 'Bereits trainiert' }, { value: 'no', title: 'Noch nicht trainiert' }],
}
const eqItems = computed(() => [any('Alle Geräte'), { value: 'none', title: 'Ohne Gerät' }, ...data.equipment.filter((e) => !e.archived).sort(byName).map((e) => ({ value: e.id, title: data.equipmentName(e.id) }))])
const info = (e: Exercise) => [e.primary.join(', '), data.equipmentName(e.equipmentId)].filter(Boolean).join(' · ')
const weight = (e: Exercise) => { const w = last.value.get(e.id); return w != null ? `zuletzt ${num(w)} kg` : last.value.has(e.id) ? 'bereits trainiert' : '' }

const dialog = ref(false), addOpen = ref(false), adding = ref<Exercise | null>(null)
function plan(e: Exercise) { adding.value = e; addOpen.value = true }
async function addEquipment() {
  const e: Equipment = { id: uid(), name: 'Neues Gerät', manufacturer: '', photo: null, primary: [], secondary: [], settings: [{ label: 'Sitzhöhe', value: '' }], step: null, weights: [], notes: '', archived: false }
  await data.upsert('equipment', e); await router.push({ path: `/geraet/${e.id}`, query: { edit: '1' } })
}
</script>

<template>
  <div class="page">
    <header class="row"><h1 class="grow">Übungen</h1><v-btn color="primary" :prepend-icon="Plus" @click="f.tab === 'geraete' ? addEquipment() : (dialog = true)">{{ f.tab === 'geraete' ? 'Gerät' : 'Übung' }}</v-btn></header>
    <v-tabs v-model="f.tab" color="primary" grow><v-tab value="uebungen">Katalog</v-tab><v-tab value="muskeln">Muskeln</v-tab><v-tab value="geraete">Geräte</v-tab></v-tabs>

    <template v-if="f.tab === 'uebungen'">
      <div class="row" style="gap: 6px"><v-text-field v-model="f.q" class="grow" label="Übung suchen" clearable />
        <v-btn :icon="SlidersHorizontal" :color="active ? 'primary' : undefined" variant="tonal" :aria-expanded="f.open" :aria-label="`Filter, ${active} aktiv`" @click="f.open = !f.open" />
        <v-btn :icon="data.settings.catalogView === 'list' ? LayoutGrid : List" variant="tonal" :aria-label="data.settings.catalogView === 'list' ? 'Kartenansicht' : 'Listenansicht'" @click="data.settings.catalogView = data.settings.catalogView === 'list' ? 'cards' : 'list'" /></div>
      <v-card v-if="f.open" class="pad fl">
        <v-select v-model="f.muscle" :items="items.muscle" label="Muskelgruppe" persistent-placeholder /><v-select v-model="f.equipment" :items="eqItems" label="Fitnessgerät" />
        <v-select v-model="f.place" :items="items.place" label="Trainingsort" /><v-select v-model="f.level" :items="items.level" label="Schwierigkeitsgrad" />
        <v-select v-model="f.mechanic" :items="items.mechanic" label="Übungstyp" /><v-select v-model="f.trained" :items="items.trained" label="Trainingsstand" />
        <v-switch v-model="f.fav" label="Nur Favoriten" /><v-switch v-model="f.archived" label="Archiv" />
      </v-card>
      <div class="row"><span class="grow muted" aria-live="polite">{{ exercises.length }} {{ exercises.length === 1 ? 'Übung' : 'Übungen' }}</span><v-btn v-if="active || f.q" variant="text" @click="reset">Filter zurücksetzen</v-btn></div>
      <div v-if="data.settings.catalogView === 'list'" class="list">
        <div v-for="e in exercises" :key="e.id" class="row li">
          <router-link :to="`/uebung/${e.id}`" class="tap row grow"><span class="p"><EquipmentPhoto :photo="data.photoOf(e)" alt="" :kind="e.kind" /></span>
            <span class="grow"><b>{{ e.name }}</b><br /><span class="small muted">{{ info(e) }}<template v-if="weight(e)"><br />{{ weight(e) }}</template></span></span></router-link>
          <FavButton :exercise="e" /><v-btn :icon="CalendarPlus" variant="text" :aria-label="`${e.name} zum Trainingsplan hinzufügen`" @click="plan(e)" />
        </div>
      </div>
      <div v-else class="grid">
        <v-card v-for="e in exercises" :key="e.id" class="cd">
          <router-link :to="`/uebung/${e.id}`" class="tap"><span class="cp"><EquipmentPhoto :photo="data.photoOf(e)" alt="" :kind="e.kind" /></span><span class="ct"><b>{{ e.name }}</b><span class="small muted">{{ info(e) }}</span><span v-if="weight(e)" class="small">{{ weight(e) }}</span></span></router-link>
          <div class="row" style="justify-content: space-between"><FavButton :exercise="e" /><v-btn :icon="CalendarPlus" variant="text" :aria-label="`${e.name} zum Trainingsplan hinzufügen`" @click="plan(e)" /></div>
        </v-card>
      </div>
      <p v-if="!exercises.length" class="muted">{{ f.archived ? 'Im Archiv ist nichts Passendes.' : 'Keine Übung passt zu dieser Auswahl.' }}</p>
    </template>

    <div v-else-if="f.tab === 'muskeln'" class="cols">
      <v-card class="pad stack"><MuscleMap interactive :selected="f.muscle" @select="f.muscle = f.muscle === $event ? null : $event" />
        <v-select v-model="f.muscle" :items="items.muscle.filter((m) => m.value !== 'Ausdauer').map((m) => (m.value ? m : { value: null, title: 'Keine Auswahl' }))" label="Muskelgruppe" /></v-card>
      <div class="stack" aria-live="polite">
        <p v-if="!f.muscle" class="muted">Tippe auf einen Muskel, um passende Übungen zu sehen.</p>
        <template v-else><h2>{{ f.muscle }}</h2>
          <section v-for="g in forMuscle" :key="g.t" class="stack" style="gap: 2px"><h3>{{ g.t }}</h3>
            <router-link v-for="e in g.l" :key="e.id" :to="`/uebung/${e.id}`" class="tap row li"><span class="p"><EquipmentPhoto :photo="data.photoOf(e)" alt="" :kind="e.kind" /></span><span class="grow"><b>{{ e.name }}</b><br /><span class="small muted">{{ data.equipmentName(e.equipmentId) || 'Ohne Gerät' }}</span></span></router-link></section>
          <p v-if="!forMuscle.length" class="muted">Für diesen Muskel gibt es noch keine Übung.</p></template>
      </div>
    </div>

    <template v-else>
      <div class="row wrap"><v-text-field v-model="f.q" class="grow" style="flex-basis: 220px" label="Gerät suchen" clearable /><v-switch v-model="f.archived" label="Archiv" /></div>
      <div class="grid">
        <router-link v-for="e in equipment" :key="e.id" :to="`/geraet/${e.id}`" class="g">
          <EquipmentPhoto :photo="e.photo" :alt="`Foto ${e.name}`" :kind="e.primary.includes('Ausdauer') ? 'treadmill' : 'strength'" />
          <span class="cap"><b>{{ e.name }}</b><span class="small">{{ [e.manufacturer, e.primary.join(', ')].filter(Boolean).join(' · ') }}</span></span>
        </router-link>
      </div>
      <p v-if="!equipment.length" class="muted">{{ f.archived ? 'Das Archiv ist leer.' : 'Nichts gefunden.' }}</p>
    </template>
    <ExerciseDialog v-model="dialog" :exercise="null" @saved="router.push(`/uebung/${$event}`)" /><AddToPlanDialog v-model="addOpen" :exercise="adding" />
  </div>
</template>

<style scoped>
.grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 155px), 1fr)); }
.g { position: relative; aspect-ratio: 4 / 5; border-radius: 20px; overflow: hidden; color: #fff; text-decoration: none; }
.cap { position: absolute; inset: auto 0 0; padding: 44px 12px 12px; background: linear-gradient(transparent, rgba(6, 12, 8, .9) 45%); display: flex; flex-direction: column; line-height: 1.25; }
.fl { display: grid; gap: 14px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr)); align-items: center; }
.list { display: grid; gap: 4px 20px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr)); }
.li { display: flex; padding: 6px 0; gap: 2px; }
a.li, .li > a { display: flex; gap: 12px; }
.p { width: 56px; height: 56px; border-radius: 12px; overflow: hidden; flex: none; }
.cd { display: flex; flex-direction: column; justify-content: space-between; }
.li b, .cd b { hyphens: auto; overflow-wrap: anywhere; }
.cp { display: block; aspect-ratio: 4 / 3; } .ct { display: flex; flex-direction: column; gap: 3px; padding: 10px 12px 0; }
</style>

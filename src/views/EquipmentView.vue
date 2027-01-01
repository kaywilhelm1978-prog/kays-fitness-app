<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Archive, ArchiveRestore, ArrowLeft, Camera, ImageOff, Pencil, Plus, X } from '@lucide/vue'
import { MUSCLES } from '../types'
import { useData } from '../stores/data'
import { maxWeight, num, parseNum, sidesOf, wasTrained } from '../lib/calc'
import { fmtDate } from '../lib/dates'
import { shrinkPhoto } from '../lib/device'
import EquipmentPhoto from '../components/EquipmentPhoto.vue'
import ExerciseDialog from '../components/ExerciseDialog.vue'
import ChartBox from '../components/ChartBox.vue'
import NumField from '../components/NumField.vue'

const props = defineProps<{ id: string }>()
const data = useData(), route = useRoute(), router = useRouter()
const e = computed(() => data.eqById.get(props.id))
watch(e, (v) => { if (v) void data.save('equipment', v) }, { deep: true })
const edit = ref(!!route.query.edit)
const exercises = computed(() => data.exercises.filter((x) => x.equipmentId === props.id && !x.archived))
const history = computed(() => data.sessions.flatMap((s) => s.exercises.filter((x) => x.equipmentId === props.id && wasTrained(x)).map((x) => ({ s, x }))))
const lastWeight = computed(() => { for (const h of history.value) { const w = maxWeight(h.x); if (w != null) return { w, ...h } } return null })
const curve = computed(() => history.value.slice(0, 30).reverse().map(({ s, x }) => ({ l: fmtDate(s.date).slice(0, 6), v: maxWeight(x) })).filter((p) => p.v != null))
const limit = ref(8)
const dialog = ref(false)
const weights = ref('')
watch(edit, (v) => { if (v) weights.value = e.value?.weights.map((w) => num(w)).join('; ') ?? '' }, { immediate: true })
function saveWeights() { if (e.value) e.value.weights = weights.value.split(/[;\s]+/).map(parseNum).filter((w): w is number => !!w) }
const file = ref<HTMLInputElement>(), busy = ref(false)
async function upload(ev: Event) {
  const i = ev.target as HTMLInputElement, f = i.files?.[0]
  i.value = ''
  if (!f || !e.value) return
  busy.value = true
  try { await data.setPhoto(e.value, await shrinkPhoto(f)); data.toast = 'Foto gespeichert.' }
  catch { data.error = 'Das Foto konnte nicht gelesen oder gespeichert werden. Versuche es mit einem JPG oder PNG.' }
  busy.value = false
}
const line = (x: (typeof history.value)[number]['x']) => x.cardio
  ? `${num(x.cardio.minutes)} min${x.cardio.distance ? `, ${num(x.cardio.distance)} km` : ''}`
  : x.sets.filter((s) => s.done).flatMap(sidesOf).map((s) => `${s.weight != null ? `${num(s.weight)} kg × ` : ''}${num(s.reps)}`).join(', ')
</script>

<template>
  <div v-if="e" class="page">
    <header class="row"><v-btn :icon="ArrowLeft" variant="text" aria-label="Zurück" @click="router.back()" />
      <div class="grow"><h1>{{ e.name }}</h1><p v-if="e.manufacturer" class="muted">{{ e.manufacturer }}</p></div>
      <v-btn :icon="edit ? X : Pencil" variant="tonal" :aria-label="edit ? 'Bearbeiten beenden' : 'Gerät bearbeiten'" @click="edit = !edit" /></header>
    <div class="cols">
      <div class="stack">
        <div class="photo"><EquipmentPhoto :photo="e.photo" :alt="`Foto ${e.name}`" :kind="e.primary.includes('Ausdauer') ? 'treadmill' : 'strength'" /></div>
        <div class="row wrap">
          <v-btn variant="tonal" color="primary" :prepend-icon="Camera" :loading="busy" @click="file?.click()">{{ e.photo ? 'Foto ersetzen' : 'Foto hinzufügen' }}</v-btn>
          <v-btn v-if="e.photo && edit" variant="text" :prepend-icon="ImageOff" @click="data.setPhoto(e, null)">Foto entfernen</v-btn>
          <input ref="file" type="file" accept="image/*" hidden aria-label="Gerätefoto auswählen" @change="upload" />
        </div>
        <v-card v-if="edit" class="pad stack" style="gap: 16px">
          <v-text-field v-model="e.name" label="Gerätename" /><v-text-field v-model="e.manufacturer" label="Hersteller" />
          <v-select v-model="e.primary" :items="[...MUSCLES]" label="Primäre Muskelgruppen" multiple chips /><v-select v-model="e.secondary" :items="[...MUSCLES]" label="Sekundäre Muskelgruppen" multiple chips />
          <NumField v-model="e.step" label="Gewichtsschritt" unit="kg" :min="0.25" :max="50" show-label :placeholder="num(data.settings.weightStep)" />
          <v-text-field v-model="weights" label="Feste Gewichte in kg, mit Semikolon getrennt" hint="Zum Beispiel 12 für eine Kettlebell. Leer lassen, wenn das Gerät frei einstellbar ist." persistent-hint @blur="saveWeights" />
          <v-btn variant="tonal" :prepend-icon="e.archived ? ArchiveRestore : Archive" @click="e.archived = !e.archived">{{ e.archived ? 'Wiederherstellen' : 'Gerät archivieren' }}</v-btn>
        </v-card>
        <div v-else class="chips"><span v-for="m in e.primary" :key="m" class="chip main">{{ m }}</span><span v-for="m in e.secondary" :key="m" class="chip">{{ m }}</span><span v-if="e.archived" class="chip">archiviert</span></div>
      </div>
      <div class="stack">
        <v-card v-if="lastWeight" class="pad"><span class="small muted">Letztes Trainingsgewicht</span><div class="num big">{{ num(lastWeight.w) }} kg</div><span class="small muted">{{ lastWeight.x.name }}, {{ fmtDate(lastWeight.s.date) }}</span></v-card>
        <v-card class="pad stack">
          <h2>Meine Einstellungen</h2>
          <div v-for="(s, i) in e.settings" :key="i" class="row">
            <v-text-field v-if="edit" v-model="s.label" label="Bezeichnung" /><span v-else class="grow">{{ s.label }}</span>
            <v-text-field v-model="s.value" style="max-width: 150px" :label="edit ? 'Wert' : undefined" :aria-label="s.label" placeholder="–" persistent-placeholder />
            <v-btn v-if="edit" :icon="X" variant="text" :aria-label="`${s.label} entfernen`" @click="e.settings.splice(i, 1)" />
          </div>
          <v-btn v-if="edit || !e.settings.length" variant="text" :prepend-icon="Plus" style="align-self: flex-start" @click="edit = true; e.settings.push({ label: '', value: '' })">Einstellung hinzufügen</v-btn>
          <v-textarea v-model="e.notes" label="Persönliche Notizen" />
        </v-card>
        <v-card class="pad stack" style="gap: 4px">
          <h2>Mögliche Übungen</h2>
          <router-link v-for="x in exercises" :key="x.id" class="tap li" :to="`/uebung/${x.id}`"><b>{{ x.name }}</b><br /><span class="small muted">{{ x.hint || x.primary.join(', ') }}</span></router-link>
          <v-btn variant="text" :prepend-icon="Plus" style="align-self: flex-start" @click="dialog = true">Übung anlegen</v-btn>
        </v-card>
      </div>
    </div>
    <ChartBox v-if="curve.length > 1" title="Gewichtsverlauf" type="line" unit="kg" :labels="curve.map((p) => p.l)" :values="curve.map((p) => p.v)" />
    <v-card class="pad stack">
      <h2>Trainingshistorie</h2>
      <p v-if="!history.length" class="muted">Nach dem ersten Training an diesem Gerät stehen hier deine Sätze.</p>
      <router-link v-for="h in history.slice(0, limit)" :key="h.x.id" class="tap li" :to="`/historie/${h.s.id}`"><b>{{ fmtDate(h.s.date) }}</b> · {{ h.x.name }}<br /><span class="muted">{{ line(h.x) }}</span></router-link>
      <v-btn v-if="history.length > limit" variant="text" @click="limit += 20">Mehr anzeigen</v-btn>
    </v-card>
    <ExerciseDialog v-model="dialog" :exercise="null" :equipment-id="e.id" />
  </div>
  <div v-else class="page"><h1>Gerät nicht gefunden</h1><v-btn to="/uebungen" color="primary" style="align-self: flex-start">Zum Katalog</v-btn></div>
</template>

<style scoped>
.photo { aspect-ratio: 4 / 5; max-height: 460px; width: 100%; border-radius: 22px; overflow: hidden; }
.big { font-size: 2.6rem; line-height: 1.1; }
.li { padding: 8px 0; }
</style>

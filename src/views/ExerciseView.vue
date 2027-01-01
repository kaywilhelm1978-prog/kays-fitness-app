<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowLeft, Camera, CirclePlay, ImageOff, Pencil, Plus } from '@lucide/vue'
import { useData } from '../stores/data'
import { avgReps, isCardio, maxWeight, num, personalBests, repsLabel, sidesOf, wasTrained } from '../lib/calc'
import { alternativesFor } from '../lib/alternatives'
import { LEVELS, MECHANICS, PATTERNS, PLACES, validVideo } from '../lib/labels'
import { fmtDate, fmtShort } from '../lib/dates'
import { shrinkPhoto } from '../lib/device'
import EquipmentPhoto from '../components/EquipmentPhoto.vue'
import MuscleMap from '../components/MuscleMap.vue'
import NumField from '../components/NumField.vue'
import ChartBox from '../components/ChartBox.vue'
import FavButton from '../components/FavButton.vue'
import ExerciseDialog from '../components/ExerciseDialog.vue'
import AddToPlanDialog from '../components/AddToPlanDialog.vue'

const props = defineProps<{ id: string }>()
const data = useData(), router = useRouter()
const e = computed(() => data.exById.get(props.id))
watch([() => e.value?.notes, () => e.value?.weight], () => { if (e.value) void data.save('exercises', e.value) })
const edit = ref(false), add = ref(false), limit = ref(8), busy = ref(false), file = ref<HTMLInputElement>()
const cardio = computed(() => !!e.value && isCardio(e.value.kind))
const eq = computed(() => (e.value?.equipmentId ? data.eqById.get(e.value.equipmentId) : undefined))
const history = computed(() => data.sessions.flatMap((s) => s.exercises.filter((x) => x.exerciseId === props.id && wasTrained(x)).map((x) => ({ s, x }))))
const last = computed(() => { for (const h of history.value) { const w = maxWeight(h.x); if (w != null) return { w, d: h.s.date } } return null })
const best = computed(() => personalBests(data.sessions).find((b) => b.exerciseId === props.id))
const points = computed(() => history.value.slice(0, 30).reverse())
const curve = computed(() => points.value.map(({ s, x }) => ({ l: fmtShort(s.date), v: maxWeight(x) })).filter((p) => p.v != null))
const reps = computed(() => points.value.map(({ s, x }) => ({ l: fmtShort(s.date), v: avgReps(x) })).filter((p) => p.v != null))
const alts = computed(() => (e.value ? alternativesFor(e.value, data.exercises, null).slice(0, 6) : []))
const facts = computed(() => {
  const x = e.value
  if (!x) return []
  return [['Gerät', data.equipmentName(x.equipmentId) || 'Ohne Gerät'], ['Zubehör', x.accessory], ['Ort', PLACES[x.place]], ['Schwierigkeit', LEVELS[x.level - 1]], ['Typ', x.mechanic === 'none' ? '' : MECHANICS[x.mechanic]], ['Bewegung', PATTERNS[x.pattern]],
    ['Empfehlung', cardio.value ? '' : `${x.recSets} × ${repsLabel({ repsMin: x.recRepsMin, repsMax: x.recRepsMax })}${x.timed ? ' s' : ''}${x.perSide ? ` ${x.perSide}` : ''}, ${x.recRest} s Pause`]].filter((f) => f[1])
})
const line = (x: (typeof history.value)[number]['x']) => x.cardio ? `${num(x.cardio.minutes)} min` : x.sets.filter((s) => s.done).map((s) => sidesOf(s).map((v, i) => `${s.right ? (i ? 'R ' : 'L ') : ''}${v.weight != null ? `${num(v.weight)} kg × ` : ''}${num(v.reps)}${x.timed ? ' s' : ''}`).join(' / ')).join(', ')
async function upload(ev: Event) {
  const i = ev.target as HTMLInputElement, f = i.files?.[0]
  i.value = ''
  if (!f || !e.value) return
  busy.value = true
  try { await data.setImage(e.value, await shrinkPhoto(f)); data.toast = 'Übungsbild gespeichert.' }
  catch { data.error = 'Das Bild konnte nicht gelesen oder gespeichert werden. Versuche es mit einem JPG oder PNG.' }
  busy.value = false
}
</script>

<template>
  <div v-if="e" class="page">
    <header class="row"><v-btn :icon="ArrowLeft" variant="text" aria-label="Zurück" @click="router.back()" />
      <div class="grow"><h1>{{ e.name }}</h1><p v-if="e.nameEn && e.nameEn !== e.name" class="muted" lang="en">{{ e.nameEn }}</p></div>
      <FavButton :exercise="e" /><v-btn :icon="Pencil" variant="tonal" aria-label="Übung bearbeiten" @click="edit = true" /></header>
    <div class="cols">
      <div class="stack" style="gap: 16px">
        <div class="photo"><EquipmentPhoto :photo="data.photoOf(e)" :alt="e.image ? `Übungsbild ${e.name}` : `Gerät: ${data.equipmentName(e.equipmentId)}`" :kind="e.kind" /></div>
        <div class="row wrap">
          <v-btn color="primary" :prepend-icon="Plus" @click="add = true">Zum Trainingsplan</v-btn>
          <v-btn variant="text" :prepend-icon="Camera" :loading="busy" @click="file?.click()">{{ e.image ? 'Übungsbild ersetzen' : 'Eigenes Übungsbild' }}</v-btn>
          <v-btn v-if="e.image" variant="text" :prepend-icon="ImageOff" @click="data.setImage(e, null)">Übungsbild entfernen</v-btn>
          <input ref="file" type="file" accept="image/*" hidden aria-label="Übungsbild auswählen" @change="upload" />
        </div>
        <v-card class="pad stack"><h2>Muskeln</h2><MuscleMap v-if="!cardio" :primary="e.primary" :secondary="e.secondary" />
          <div class="chips"><span v-for="m in e.primary" :key="m" class="chip main">{{ m }}</span><span v-for="m in e.secondary" :key="m" class="chip">{{ m }}</span></div></v-card>
        <v-card class="pad"><table class="data"><tbody><tr v-for="[l, v] in facts" :key="l"><td class="muted">{{ l }}</td><td><router-link v-if="l === 'Gerät' && eq" :to="`/geraet/${eq.id}`" class="lnk">{{ v }}</router-link><template v-else>{{ v }}</template></td></tr></tbody></table></v-card>
      </div>
      <div class="stack" style="gap: 16px">
        <v-card v-if="e.kind === 'strength'" class="pad stack">
          <div v-if="last" class="row wrap" style="gap: 28px"><div><span class="small muted">Letztes Gewicht, {{ fmtShort(last.d) }}</span><div class="num big">{{ num(last.w) }} kg</div></div><div v-if="best"><span class="small muted">Bestwert</span><div class="num big">{{ num(best.weight) }} kg × {{ best.reps }}</div></div></div>
          <template v-else><NumField v-model="e.weight" label="Mein Trainingsgewicht" unit="kg" :max="999" :step="eq?.step || data.settings.weightStep" stepper show-label /><p class="small muted">Damit startet das erste Training. Danach gilt dein zuletzt verwendetes Gewicht.</p></template>
        </v-card>
        <v-card v-if="e.description || e.steps.length" class="pad stack"><h2>Ausführung</h2><p v-if="e.description">{{ e.description }}</p><ol v-if="e.steps.length"><li v-for="s in e.steps" :key="s">{{ s }}</li></ol></v-card>
        <v-card v-if="e.mistakes.length" class="pad stack"><h2>Typische Fehler</h2><ul><li v-for="s in e.mistakes" :key="s">{{ s }}</li></ul></v-card>
        <v-card v-if="e.breathing || e.safety" class="pad stack"><template v-if="e.breathing"><h3>Atmung</h3><p>{{ e.breathing }}</p></template><template v-if="e.safety"><h3>Sicherheit</h3><p>{{ e.safety }}</p></template></v-card>
        <v-btn v-if="e.video && validVideo(e.video)" variant="tonal" :prepend-icon="CirclePlay" :href="e.video" target="_blank" rel="noopener noreferrer">Anleitungsvideo öffnen</v-btn>
        <v-card class="pad"><v-textarea v-model="e.notes" label="Persönliche Notizen" /></v-card>
        <v-card v-if="alts.length" class="pad stack" style="gap: 4px"><h2>Alternativen</h2>
          <router-link v-for="a in alts" :key="a.exercise.id" :to="`/uebung/${a.exercise.id}`" class="tap alt"><b>{{ a.exercise.name }}</b><br /><span class="small muted">{{ a.same ? 'Gleiche Hauptmuskeln' : 'Ähnliche Muskelgruppe' }} · {{ data.equipmentName(a.exercise.equipmentId) || 'Ohne Gerät' }}</span></router-link></v-card>
      </div>
    </div>
    <div v-if="history.length > 1 && !cardio" class="cols">
      <ChartBox v-if="curve.length > 1" title="Gewichtsverlauf" type="line" unit="kg" :labels="curve.map((p) => p.l)" :values="curve.map((p) => p.v)" />
      <ChartBox v-if="reps.length > 1" :title="e.timed ? 'Haltezeit pro Satz' : 'Wiederholungen pro Satz'" type="line" :unit="e.timed ? 's' : ''" :labels="reps.map((p) => p.l)" :values="reps.map((p) => p.v)" />
    </div>
    <v-card class="pad stack"><h2>Trainingshistorie</h2>
      <p v-if="!history.length" class="muted">Diese Übung hast du noch nicht trainiert.</p>
      <router-link v-for="h in history.slice(0, limit)" :key="h.x.id" class="tap alt" :to="`/historie/${h.s.id}`"><b>{{ fmtDate(h.s.date) }}</b><br /><span class="muted">{{ line(h.x) }}</span></router-link>
      <v-btn v-if="history.length > limit" variant="text" @click="limit += 20">Mehr anzeigen</v-btn></v-card>
    <ExerciseDialog v-model="edit" :exercise="e" /><AddToPlanDialog v-model="add" :exercise="e" />
  </div>
  <div v-else class="page"><h1>Übung nicht gefunden</h1><v-btn to="/uebungen" color="primary" style="align-self: flex-start">Zum Katalog</v-btn></div>
</template>

<style scoped>
.photo { aspect-ratio: 4 / 3; max-height: 420px; width: 100%; border-radius: 22px; overflow: hidden; }
.big { font-size: 2.1rem; line-height: 1.15; }
.alt { padding: 8px 0; }
.lnk { color: rgb(var(--v-theme-primary)); }
ol, ul { margin: 0; padding-left: 22px; display: grid; gap: 8px; }
</style>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Archive, ArchiveRestore, ArrowLeft, Check, Pencil, Trash2, Trophy } from '@lucide/vue'
import { useData } from '../stores/data'
import { byNewest, cardioMinutes, exerciseVolume, maxWeight, num, sessionVolume, sidesOf, STATUS_LABEL, statusOf } from '../lib/calc'
import { fmtLong } from '../lib/dates'
import NumField from '../components/NumField.vue'
import SetRows from '../components/SetRows.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'

const props = defineProps<{ id: string }>()
const data = useData(), router = useRouter()
const s = computed(() => data.sessions.find((x) => x.id === props.id))
watch(s, (v, old) => { if (v && v === old) { v.volume = sessionVolume(v); void data.save('sessions', v) } }, { deep: true })
const edit = ref(false), del = ref(false)
/** Übungen, deren Höchstgewicht über allem liegt, was davor protokolliert war. */
const records = computed(() => {
  const out = new Set<string>()
  if (!s.value) return out
  const before = data.sessions.filter((x) => byNewest(x, s.value!) > 0)
  for (const e of s.value.exercises) {
    const w = maxWeight(e)
    const old = before.flatMap((x) => x.exercises.filter((y) => y.exerciseId === e.exerciseId).map(maxWeight)).filter((v) => v != null)
    if (w && old.length && w > Math.max(...old)) out.add(e.id)
  }
  return out
})
async function remove() { await data.removeRow('sessions', props.id); await router.replace('/fortschritt') }
</script>

<template>
  <div v-if="s" class="page">
    <header class="row"><v-btn :icon="ArrowLeft" variant="text" aria-label="Zurück" @click="router.back()" />
      <div class="grow"><p class="small muted">{{ fmtLong(s.date) }}</p><h1>{{ s.title }}</h1></div>
      <v-btn :icon="edit ? Check : Pencil" :color="edit ? 'primary' : undefined" variant="tonal" :aria-label="edit ? 'Korrektur beenden' : 'Training korrigieren'" @click="edit = !edit" /></header>
    <div class="tiles">
      <v-card class="pad"><span class="small muted">Dauer</span><NumField v-if="edit" v-model="s.durationMin" label="Dauer" unit="min" :max="600" integer required /><div v-else class="num tv">{{ s.durationMin }} min</div></v-card>
      <v-card class="pad"><span class="small muted">Volumen</span><div class="num tv">{{ num(s.volume, 0) }} kg</div></v-card>
      <v-card class="pad"><span class="small muted">Cardio</span><div class="num tv">{{ num(cardioMinutes(s), 0) }} min</div></v-card>
      <v-card class="pad"><span class="small muted">Erledigt</span><div class="num tv">{{ s.exercises.filter((e) => e.done && !e.replacedBy).length }}/{{ s.exercises.filter((e) => !e.replacedBy).length }}</div></v-card>
    </div>
    <div class="cols">
      <v-card v-for="e in s.exercises" :key="e.id" class="pad stack" style="gap: 8px">
        <div><h3>{{ e.name }}</h3><span class="small muted">{{ [e.equipmentName, e.primary.join(', ')].filter(Boolean).join(' · ') }}</span></div>
        <span v-if="records.has(e.id)" class="chip main" style="align-self: flex-start"><Trophy :size="14" style="display: inline; vertical-align: -2px" /> Neue Bestleistung</span>
        <p v-if="!e.done || e.replacedBy" class="muted">{{ STATUS_LABEL[statusOf(e, true)] }}<template v-if="e.replacedBy"> durch {{ s.exercises.find((x) => x.id === e.replacedBy)?.name ?? 'eine andere Übung' }}</template></p>
        <template v-if="e.cardio && e.done">
          <div v-if="edit" class="ed"><NumField v-model="e.cardio.minutes" label="Dauer" unit="min" show-label /><NumField v-if="e.kind === 'treadmill'" v-model="e.cardio.speed" label="Tempo" unit="km/h" show-label /><NumField v-if="e.kind === 'treadmill'" v-model="e.cardio.incline" label="Steigung" unit="%" show-label /><NumField v-if="e.kind === 'treadmill'" v-model="e.cardio.distance" label="Distanz" unit="km" show-label /><NumField v-else v-model="e.cardio.resistance" label="Widerstand" show-label /><NumField v-model="e.cardio.kcal" label="Kalorien" unit="kcal" show-label /></div>
          <p v-else>{{ [`${num(e.cardio.minutes)} min`, e.cardio.speed != null && `${num(e.cardio.speed)} km/h`, e.cardio.incline != null && `${num(e.cardio.incline)} % Steigung`, e.cardio.distance != null && `${num(e.cardio.distance)} km`, e.cardio.resistance != null && `Widerstand ${num(e.cardio.resistance)}`, e.cardio.kcal != null && `${num(e.cardio.kcal)} kcal`].filter(Boolean).join(' · ') }}</p>
        </template>
        <SetRows v-else-if="edit && e.sets.some((x) => x.done)" :entry="e" @weight="(i, v, r) => { (r ? e.sets[i].right! : e.sets[i]).weight = v }" />
        <table v-else-if="e.sets.some((x) => x.done)" class="data">
          <thead><tr><th>Satz</th><th class="r">Gewicht (kg)</th><th class="r">{{ e.timed ? 'Sek.' : 'Wdh.' }}</th></tr></thead>
          <tbody><template v-for="(x, i) in e.sets" :key="i"><template v-if="x.done"><tr v-for="(v, k) in sidesOf(x)" :key="k"><td>{{ i + 1 }}{{ x.right ? (k ? ' rechts' : ' links') : '' }}</td><td class="r num">{{ num(v.weight) }}</td><td class="r num">{{ num(v.reps) }}</td></tr></template></template></tbody>
        </table>
        <p v-if="exerciseVolume(e)" class="small muted">Volumen {{ num(exerciseVolume(e), 0) }} kg</p>
        <p v-if="e.rir != null || e.technique" class="small muted">{{ [e.rir != null && `Reserve ${e.rir}${e.rir === 4 ? ' oder mehr' : ''} Wdh.`, e.technique && `Technik ${e.technique === 'clean' ? 'sauber' : 'unsauber'}`].filter(Boolean).join(' · ') }}</p>
        <p v-if="e.note" class="small">Notiz: {{ e.note }}</p><p v-if="e.complaint" class="small">Beschwerden: {{ e.complaint }}</p>
      </v-card>
    </div>
    <v-textarea v-model="s.notes" label="Notizen zum Training" />
    <div class="row wrap">
      <v-btn variant="tonal" :prepend-icon="s.archived ? ArchiveRestore : Archive" @click="s.archived = !s.archived; data.toast = s.archived ? 'Training archiviert. In der Statistik zählt es weiter.' : 'Training wiederhergestellt.'">{{ s.archived ? 'Aus Archiv holen' : 'Archivieren' }}</v-btn>
      <v-btn variant="text" color="error" :prepend-icon="Trash2" @click="del = true">Löschen</v-btn>
    </div>
    <ConfirmDialog v-model="del" title="Training löschen?" text="Das Training verschwindet endgültig aus Historie und Statistik." action="Löschen" danger @confirm="remove" />
  </div>
  <div v-else class="page"><h1>Training nicht gefunden</h1><v-btn to="/fortschritt" color="primary" style="align-self: flex-start">Zur Historie</v-btn></div>
</template>

<style scoped>
.tv { font-size: 1.9rem; line-height: 1.15; }
.ed { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); }
</style>

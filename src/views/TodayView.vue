<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Check, Circle, Leaf, Play, Repeat2 } from '@lucide/vue'
import type { Workout } from '../types'
import { useData } from '../stores/data'
import { useTraining } from '../stores/training'
import { cardioMinutes, estimateMinutes, isCardio, num, repsLabel } from '../lib/calc'
import { fmtLong, WEEKDAYS, WEEKDAYS_SHORT } from '../lib/dates'
import { unlockAudio } from '../lib/device'
import EquipmentPhoto from '../components/EquipmentPhoto.vue'

const data = useData(), t = useTraining(), router = useRouter()
const picker = ref(false)
const picked = ref<{ day: string; id: string } | null>(null)

const day = computed(() => data.week.find((d) => d.date === data.today)!)
const doneToday = computed(() => day.value.done[0])
const workout = computed<Workout | undefined>(() => {
  if (t.session) return undefined
  if (picked.value?.day === data.today) return data.plan.workouts.find((w) => w.id === picked.value!.id)
  return day.value.workouts[0]
})
const hello = computed(() => {
  const h = new Date().getHours()
  return (h < 5 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 18 ? 'Hallo' : 'Guten Abend') + (data.settings.name.trim() ? `, ${data.settings.name.trim()}` : '')
})
const items = computed(() => (workout.value?.items ?? []).flatMap((i) => {
  const e = data.exById.get(i.exerciseId)
  return e ? [{ i, e, photo: e.equipmentId ? data.eqById.get(e.equipmentId)?.photo : null }] : []
}))
const active = computed(() => t.session?.exercises ?? [])
const shown = computed(() => t.session ? null : workout.value ? null : doneToday.value)
const title = computed(() => t.session?.title ?? workout.value?.title ?? shown.value?.title ?? 'Regenerationstag')
const muscles = computed(() => [...new Set(
  t.session ? active.value.flatMap((e) => e.primary) : workout.value ? items.value.flatMap((x) => x.e.primary) : shown.value?.exercises.flatMap((e) => e.primary) ?? [],
)].filter((m) => m !== 'Ausdauer'))
const total = computed(() => t.session ? t.countable.length : workout.value ? items.value.length : shown.value?.exercises.length ?? 0)
const done = computed(() => t.session ? t.doneCount : shown.value ? shown.value.exercises.filter((e) => e.done).length : 0)
const percent = computed(() => t.session ? t.progress : total.value ? Math.round((done.value / total.value) * 100) : 0)
const minutes = computed(() => t.session ? Math.round(t.elapsed / 60_000) : workout.value ? estimateMinutes(workout.value, data.exById, data.settings.restSeconds) : shown.value?.durationMin ?? 0)
const hero = computed(() => {
  const ids = t.session ? active.value.map((e) => e.equipmentId) : workout.value ? items.value.map((x) => x.e.equipmentId) : shown.value?.exercises.map((e) => e.equipmentId) ?? []
  return ids.map((id) => id && data.eqById.get(id)?.photo).find(Boolean) || (muscles.value.length ? null : 'builtin:kabelzugstation')
})
const next = computed(() => data.week.find((d) => d.date > data.today && d.workouts.length))
const stateText = { done: 'erledigt', planned: 'geplant', open: 'offen', optional: 'optional', rest: 'Regeneration' }

function start(w: Workout) { unlockAudio(); t.start(w); void router.push('/training') }
function choose(w: Workout) { picked.value = { day: data.today, id: w.id }; picker.value = false }
</script>

<template>
  <div class="page">
    <header>
      <p class="muted">{{ fmtLong(data.today) }}</p>
      <h1>{{ hello }}</h1>
    </header>

    <div class="week" role="list" aria-label="Wochenübersicht">
      <div v-for="d in data.week" :key="d.date" role="listitem" class="day" :class="[d.state, { today: d.date === data.today }]"
        :aria-label="`${WEEKDAYS[d.weekday - 1]}: ${stateText[d.state]}`">
        <span class="small">{{ WEEKDAYS_SHORT[d.weekday - 1] }}</span>
        <span class="dot"><Check v-if="d.state === 'done'" :size="18" :stroke-width="3" /><Leaf v-else-if="d.state === 'rest'" :size="16" /><Circle v-else :size="12" :fill="d.state === 'planned' ? 'currentColor' : 'none'" /></span>
        <span class="st">{{ d.state === 'rest' ? 'Ruhe' : stateText[d.state] }}</span>
      </div>
    </div>

    <section class="hero" :aria-label="title">
      <div v-if="hero" class="bg"><EquipmentPhoto :photo="hero" alt="" /></div>
      <div class="in">
        <div>
          <p v-if="t.session" class="tag">Läuft gerade</p>
          <p v-else-if="workout" class="tag">{{ workout.location === 'home' ? 'Heimtraining' : 'Studio' }}{{ workout.optional ? ' · optional' : '' }}</p>
          <p v-else-if="shown" class="tag">Heute erledigt</p>
          <h2>{{ title }}</h2>
          <p v-if="muscles.length">{{ muscles.join(', ') }}</p>
          <p v-else-if="!t.session && !workout && !shown">Heute ist Erholung eingeplant. Muskeln wachsen in der Pause.
            <template v-if="next"> Als Nächstes: {{ next.workouts[0].title }} am {{ WEEKDAYS[next.weekday - 1] }}.</template></p>
        </div>
        <template v-if="t.session || workout || shown">
          <div class="facts">
            <div><b class="num">{{ done }}/{{ total }}</b><span>Übungen</span></div>
            <div><b class="num">{{ t.session || shown ? '' : '≈ ' }}{{ num(minutes, 0) }}</b><span>Minuten</span></div>
            <div><b class="num">{{ percent }} %</b><span>geschafft</span></div>
          </div>
          <v-progress-linear :model-value="percent" height="8" rounded color="#3ddc84" bg-color="#ffffff" aria-label="Trainingsfortschritt" />
        </template>
        <div class="row wrap">
          <v-btn v-if="t.session" size="x-large" color="#3ddc84" class="go" :prepend-icon="Play" to="/training">Training fortsetzen</v-btn>
          <v-btn v-else-if="workout" size="x-large" color="#3ddc84" class="go" :prepend-icon="Play" @click="start(workout)">Training starten</v-btn>
          <v-btn v-else-if="shown" size="x-large" color="#3ddc84" class="go" :to="`/historie/${shown.id}`">Training ansehen</v-btn>
          <v-btn v-if="!t.session" size="x-large" variant="outlined" color="#ffffff" :prepend-icon="Repeat2" @click="picker = true">Anderes Training auswählen</v-btn>
        </div>
      </div>
    </section>

    <section v-if="items.length" class="stack">
      <h2>Übungen heute</h2>
      <div class="list">
        <component :is="e.equipmentId ? 'router-link' : 'div'" v-for="{ i, e, photo } in items" :key="i.id" class="item" :to="`/geraet/${e.equipmentId}`">
          <span class="p"><EquipmentPhoto :photo="photo" alt="" :kind="e.kind" /></span>
          <span class="grow"><b>{{ e.name }}</b><br /><span class="small muted">{{ isCardio(e.kind) ? `${i.minutes} min` : `${i.sets} × ${repsLabel(i)}${e.perSide ? ' ' + e.perSide : ''}` }}</span></span>
        </component>
      </div>
    </section>
    <section v-else-if="shown" class="stack">
      <p class="muted">{{ num(shown.volume, 0) }} kg Trainingsvolumen und {{ num(cardioMinutes(shown), 0) }} Minuten Cardio sind gespeichert.</p>
    </section>

    <v-dialog v-model="picker" aria-label="Anderes Training auswählen">
      <v-card class="pad stack">
        <h2>Anderes Training auswählen</h2>
        <button v-for="w in data.plan.workouts" :key="w.id" type="button" class="tap opt" @click="choose(w)">
          <b>{{ w.title }}</b><br /><span class="small muted">{{ w.weekday ? WEEKDAYS[w.weekday - 1] : 'Ohne festen Tag' }} · {{ w.location === 'home' ? 'Zuhause' : 'Studio' }} · ≈ {{ estimateMinutes(w, data.exById, data.settings.restSeconds) }} min</span>
        </button>
        <button type="button" class="tap opt" @click="picker = false; unlockAudio(); t.start(null); router.push('/training')"><b>Freies Training</b><br /><span class="small muted">Leer starten und Übungen selbst hinzufügen</span></button>
        <v-btn variant="text" @click="picker = false">Abbrechen</v-btn>
      </v-card>
    </v-dialog>
  </div>
</template>

<style scoped>
.week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
.day { display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 8px 0; border-radius: 14px; }
.day.today { background: rgb(var(--v-theme-surface)); box-shadow: inset 0 0 0 2px rgb(var(--v-theme-primary)); }
.dot { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: rgba(var(--v-theme-on-surface), .08); }
.done .dot { background: rgb(var(--v-theme-primary)); color: rgb(var(--v-theme-on-primary)); }
.planned .dot { color: rgb(var(--v-theme-primary)); }
.open .dot { color: rgb(var(--v-theme-warning)); }
.st { font-size: .74rem; }
.hero { position: relative; overflow: hidden; border-radius: 26px; background: #14201a; color: #fff; min-height: 430px; display: flex; }
.bg { position: absolute; inset: 0; }
.bg::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(8, 16, 11, .25) 0%, rgba(8, 16, 11, .8) 46%, rgba(8, 16, 11, .95) 100%); }
.in { position: relative; display: flex; flex-direction: column; justify-content: flex-end; gap: 16px; padding: 20px; width: 100%; }
.hero h2 { font-size: 2.5rem; line-height: 1; margin: 4px 0 6px; text-wrap: balance; }
.tag { color: #7df0b0; font-weight: 600; }
.facts { display: flex; gap: 26px; }
.facts b { display: block; font-size: 1.9rem; line-height: 1; }
.facts span { font-size: .9rem; }
.go { color: #06210f !important; flex: 1 1 220px; }
.hero .v-btn { white-space: normal; }
.list { display: grid; gap: 4px 16px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); }
.item { display: flex; gap: 12px; align-items: center; color: inherit; text-decoration: none; padding: 6px 0; }
.p { width: 56px; height: 56px; border-radius: 12px; overflow: hidden; flex: none; }
.opt { padding: 12px 14px; border-radius: 14px; background: rgba(var(--v-theme-on-surface), .07); }
@media (min-width: 840px) { .in { padding: 32px; max-width: 680px; } .hero h2 { font-size: 3.4rem; } .bg::after { background: linear-gradient(90deg, rgba(8, 16, 11, .95) 30%, rgba(8, 16, 11, .35)); } }
@media (max-width: 369px) { .hero .v-btn { font-size: 1rem; padding-inline: 12px; } .week { gap: 1px; } .st { font-size: .68rem; } }
</style>

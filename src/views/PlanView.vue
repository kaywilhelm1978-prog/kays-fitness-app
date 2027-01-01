<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Archive, ArchiveRestore, CalendarSync, Check, Copy, EllipsisVertical, House, Pencil, Plus, Trash2 } from '@lucide/vue'
import type { Plan, Workout } from '../types'
import { useData } from '../stores/data'
import { useTraining } from '../stores/training'
import { estimateMinutes, uid, wasTrained } from '../lib/calc'
import { limitHint } from '../lib/planning'
import { plannedSets } from '../lib/analysis'
import { plain } from '../lib/db'
import { fmtShort, mondayOf, WEEKDAYS, addDays } from '../lib/dates'
import CompleteDialog from '../components/CompleteDialog.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'

const data = useData(), t = useTraining(), router = useRouter()
const monday = computed(() => mondayOf(data.today))
const days = computed(() => data.week.map((d) => ({
  ...d, all: data.plan.workouts.filter((w) => data.effectiveDay(w, monday.value) === d.weekday),
})))
const loose = computed(() => data.plan.workouts.filter((w) => w.weekday == null && data.effectiveDay(w, monday.value) == null))
const doneIn = (w: Workout) => data.sessions.find((s) => s.workoutId === w.id && s.date >= monday.value && s.exercises.some(wasTrained))
const unit = ref<Workout | null>(null), unitDate = ref(''), completeOpen = ref(false), reopenOpen = ref(false)
/** Vergangene Tage dieser Woche werden unter ihrem Datum gespeichert, alle anderen unter heute. */
function toggleUnit(ev: Event, w: Workout, date: string) {
  const s = doneIn(w);
  (ev.target as HTMLInputElement).checked = !!s
  if (t.session && (s || t.session.workoutId !== w.id)) { data.toast = `Schließe zuerst dein laufendes Training „${t.session.title}“ ab.`; return }
  unit.value = w; unitDate.value = date && date < data.today ? date : data.today
  if (s) reopenOpen.value = true; else completeOpen.value = true
}
async function reopen() { const s = unit.value && doneIn(unit.value); if (s) { await t.reopen(s); await router.push('/training') } }

const load = computed(() => plannedSets(data.plan, data.exById))
const most = computed(() => Math.max(1, ...load.value.map((l) => l[1])))
const edit = (w: Workout) => router.push(`/plan/${w.id}`)
async function add() {
  const w: Workout = { id: uid(), title: 'Neuer Trainingstag', location: 'studio', optional: false, weekday: null, restSeconds: null, items: [] }
  data.plan.workouts.push(w); await data.save('plans', data.plan); edit(w)
}
const copyOf = (w: Workout): Workout => ({ ...plain(w), id: uid(), items: plain(w.items).map((i) => ({ ...i, id: uid() })) })
async function duplicate(w: Workout) {
  data.plan.workouts.push({ ...copyOf(w), title: `${w.title} (Kopie)`, weekday: null }); await data.save('plans', data.plan)
  data.toast = 'Kopie ohne festen Tag angelegt.'
}
const move = ref<Workout | null>(null)
const moveOpen = computed({ get: () => !!move.value, set: (v) => { if (!v) move.value = null } })
const permanent = ref(false)
async function moveTo(day: number) {
  const w = move.value!
  if (permanent.value) { delete data.settings.moves[`${monday.value}|${w.id}`]; w.weekday = day; await data.save('plans', data.plan) }
  else data.moveThisWeek(w, day)
  move.value = null
}

const plansOpen = ref(false), nameOpen = ref(false), name = ref(''), rename = ref<Plan | null>(null), del = ref<Plan | null>(null)
const delOpen = computed({ get: () => !!del.value, set: (v) => { if (!v) del.value = null } })
const livePlans = computed(() => data.plans.filter((p) => !p.archived))
function askName(p: Plan | null) { rename.value = p; name.value = p?.name ?? ''; nameOpen.value = true }
async function saveName() {
  const n = name.value.trim()
  if (!n) return
  if (rename.value) { rename.value.name = n; await data.save('plans', rename.value) }
  else { const p: Plan = { id: uid(), name: n, archived: false, workouts: [] }; await data.upsert('plans', p); data.settings.activePlanId = p.id; plansOpen.value = false }
  nameOpen.value = false
}
async function copyPlan(p: Plan) { await data.upsert('plans', { id: uid(), name: `${p.name} (Kopie)`, archived: false, workouts: p.workouts.map(copyOf) } as Plan) }
async function archivePlan(p: Plan) { p.archived = !p.archived; await data.save('plans', p) }
async function deletePlan(p: Plan) { await data.removeRow('plans', p.id) }
</script>

<template>
  <div class="page">
    <header class="row">
      <div class="grow"><h1>Trainingsplan</h1><p class="muted">Woche {{ fmtShort(monday) }} bis {{ fmtShort(addDays(monday, 6)) }}</p></div>
      <v-btn variant="tonal" @click="plansOpen = true">Pläne</v-btn>
    </header>
    <h2>{{ data.plan.name }}</h2>

    <div class="stack">
      <div v-for="d in [...days, ...(loose.length ? [{ weekday: 0, date: '', all: loose, state: 'rest' }] : [])]" :key="d.weekday" class="dayrow" :class="{ has: d.all.length }">
        <div class="dl" :class="{ now: d.date === data.today }"><b>{{ d.weekday ? WEEKDAYS[d.weekday - 1] : 'Ohne festen Tag' }}</b><span v-if="d.date" class="small muted">{{ fmtShort(d.date) }}</span></div>
        <div class="stack grow" style="gap: 8px">
          <p v-if="!d.all.length" class="muted reg">Regeneration</p>
          <v-card v-for="w in d.all" :key="w.id" class="row w">
            <label class="check big"><input type="checkbox" :checked="!!doneIn(w)" :disabled="!w.items.length" :aria-label="`${w.title} diese Woche abgeschlossen`" @change="toggleUnit($event, w, d.date)" /><span /></label>
            <button type="button" class="tap grow" :aria-label="`${w.title} bearbeiten`" @click="edit(w)">
              <h3>{{ w.title }}</h3>
              <span class="small muted">{{ w.items.length }} Übungen · ≈ {{ estimateMinutes(w, data.exById, data.settings.restSeconds) }} min</span>
              <span v-if="limitHint(w, data.exById, data.settings.restSeconds)" class="small" style="display: block; color: rgb(var(--v-theme-warning))">{{ limitHint(w, data.exById, data.settings.restSeconds) }}</span>
              <span class="chips" style="margin-top: 6px">
                <span v-if="doneIn(w)" class="chip main"><Check :size="13" /> diese Woche erledigt</span>
                <span v-if="w.location === 'home'" class="chip"><House :size="13" /> Zuhause</span>
                <span v-if="w.optional" class="chip">optional</span>
                <span v-if="d.weekday && d.weekday !== w.weekday" class="chip">{{ w.weekday ? `verschoben von ${WEEKDAYS[w.weekday - 1]}` : 'nur diese Woche' }}</span>
              </span>
            </button>
            <v-menu>
              <template #activator="{ props: p }"><v-btn v-bind="p" :icon="EllipsisVertical" variant="text" :aria-label="`Aktionen für ${w.title}`" /></template>
              <v-list>
                <v-list-item :prepend-icon="Pencil" title="Bearbeiten" @click="edit(w)" />
                <v-list-item :prepend-icon="CalendarSync" title="Verschieben" @click="permanent = false; move = w" />
                <v-list-item :prepend-icon="Copy" title="Duplizieren" @click="duplicate(w)" />
              </v-list>
            </v-menu>
          </v-card>
        </div>
      </div>
    </div>
    <v-btn color="primary" variant="tonal" size="large" :prepend-icon="Plus" @click="add">Trainingstag hinzufügen</v-btn>

    <v-card class="pad stack"><h2>Geplante Sätze pro Woche</h2>
      <div v-for="[r, n] in load" :key="r" class="ld"><span>{{ r }}</span><span class="tr" aria-hidden="true"><i :style="{ width: `${n / most * 100}%` }" /></span><b class="num">{{ n }}</b></div>
      <p class="small muted">Sortiert nach deinem Schwerpunkt, optionales Heimtraining eingeschlossen.</p></v-card>

    <CompleteDialog v-model="completeOpen" :workout="unit" :date="unitDate" />
    <ConfirmDialog v-model="reopenOpen" title="Einheit wieder öffnen?" text="Das Training läuft dann weiter. Alle eingetragenen Werte bleiben erhalten." action="Wieder öffnen" @confirm="reopen" />

    <v-dialog v-model="moveOpen" aria-label="Training verschieben">
      <v-card v-if="move" class="pad stack">
        <h2>{{ move.title }} verschieben</h2>
        <v-switch v-model="permanent" label="Dauerhaft im Plan ändern" />
        <p class="small muted">{{ permanent ? 'Der neue Tag gilt ab jetzt jede Woche.' : 'Gilt nur für diese Woche, danach wieder wie im Plan.' }}</p>
        <div class="dgrid"><v-btn v-for="(n, i) in WEEKDAYS" :key="n" :color="data.effectiveDay(move, monday) === i + 1 ? 'primary' : undefined" variant="tonal" @click="moveTo(i + 1)">{{ n }}</v-btn></div>
        <v-btn variant="text" @click="move = null">Abbrechen</v-btn>
      </v-card>
    </v-dialog>

    <v-dialog v-model="plansOpen" scrollable aria-label="Trainingspläne">
      <v-card class="pad stack" style="overflow-y: auto">
        <h2>Trainingspläne</h2>
        <div v-for="p in data.plans" :key="p.id" class="pl stack" style="gap: 4px">
          <div class="row"><b class="grow">{{ p.name }}</b><span v-if="p.id === data.plan.id" class="chip main">aktiv</span><span v-if="p.archived" class="chip">archiviert</span>
            <v-btn v-if="p.id !== data.plan.id && !p.archived" size="small" color="primary" :aria-label="`${p.name} aktivieren`" @click="data.settings.activePlanId = p.id">Aktivieren</v-btn></div>
          <div class="row" style="gap: 0">
            <v-btn :icon="Pencil" variant="text" :aria-label="`${p.name} umbenennen`" @click="askName(p)" />
            <v-btn :icon="Copy" variant="text" :aria-label="`${p.name} duplizieren`" @click="copyPlan(p)" />
            <v-btn :icon="p.archived ? ArchiveRestore : Archive" variant="text" :disabled="p.id === data.plan.id || (!p.archived && livePlans.length < 2)" :aria-label="p.archived ? `${p.name} wiederherstellen` : `${p.name} archivieren`" @click="archivePlan(p)" />
            <v-btn :icon="Trash2" variant="text" :disabled="p.id === data.plan.id" :aria-label="`${p.name} löschen`" @click="del = p" />
          </div>
        </div>
        <v-btn variant="tonal" color="primary" :prepend-icon="Plus" @click="askName(null)">Neuer Plan</v-btn>
        <v-btn variant="text" @click="plansOpen = false">Schließen</v-btn>
      </v-card>
    </v-dialog>
    <v-dialog v-model="nameOpen" aria-label="Plan benennen">
      <v-card><form class="pad stack" @submit.prevent="saveName"><h2>{{ rename ? 'Plan umbenennen' : 'Neuer Plan' }}</h2><v-text-field v-model="name" label="Name" autofocus />
        <div class="row" style="justify-content: flex-end"><v-btn variant="text" @click="nameOpen = false">Abbrechen</v-btn><v-btn type="submit" color="primary" :disabled="!name.trim()">Speichern</v-btn></div></form></v-card>
    </v-dialog>
    <ConfirmDialog v-model="delOpen" :title="`„${del?.name}“ löschen?`" text="Der Plan wird gelöscht. Bereits abgeschlossene Trainings bleiben in der Historie." action="Löschen" danger @confirm="del && deletePlan(del)" />
  </div>
</template>

<style scoped>
.ld { display: grid; grid-template-columns: minmax(0, 130px) minmax(0, 1fr) 28px; gap: 10px; align-items: center; } .ld b { text-align: end; } .tr { display: block; } .tr i { display: block; height: 12px; border-radius: 4px; background: rgb(var(--v-theme-primary)); }
.dayrow { display: flex; gap: 12px; align-items: flex-start; }
.dl { width: 92px; flex: none; display: flex; flex-direction: column; padding-top: 12px; overflow-wrap: anywhere; }
.dl.now b { color: rgb(var(--v-theme-primary)); }
.reg { padding: 12px 0; }
.w { padding: 12px 4px 12px 6px; display: flex; gap: 6px; }
.chip svg { display: inline; vertical-align: -2px; }
.dgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; }
.pl { padding: 10px 0; border-bottom: 1px solid rgba(var(--v-theme-on-surface), .12); }
@media (max-width: 480px) { .dayrow.has { flex-direction: column; align-items: stretch; gap: 6px; } .has .dl { width: auto; flex-direction: row; gap: 8px; align-items: baseline; padding-top: 6px; } }
@media (min-width: 840px) { .dl { width: 150px; } }
</style>

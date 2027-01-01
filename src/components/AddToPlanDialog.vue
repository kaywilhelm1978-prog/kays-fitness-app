<script setup lang="ts">
import { ref } from 'vue'
import type { Exercise, Workout } from '../types'
import { useData } from '../stores/data'
import { itemFor, limitHint, isFull } from '../lib/planning'
import { WEEKDAYS } from '../lib/dates'
const open = defineModel<boolean>({ required: true })
const props = defineProps<{ exercise: Exercise | null }>()
const data = useData()
const busy = ref(false)
const has = (w: Workout) => w.items.some((i) => i.exerciseId === props.exercise?.id)
const reason = (w: Workout) => has(w) ? 'Schon enthalten' : isFull(w) ? 'Höchstens drei Übungen zu Hause. Ersetze dort eine Übung.' : ''
async function add(w: Workout) {
  if (!props.exercise || busy.value) return
  busy.value = true
  w.items.push(itemFor(props.exercise)); await data.save('plans', data.plan)
  busy.value = false; open.value = false
  data.toast = limitHint(w, data.exById, data.settings.restSeconds) || `Zu „${w.title}“ hinzugefügt.`
}
</script>

<template>
  <v-dialog v-model="open" aria-label="Zum Trainingsplan hinzufügen">
    <v-card class="pad stack">
      <h2>Zum Trainingsplan hinzufügen</h2><p class="muted">{{ exercise?.name }}</p>
      <button v-for="w in data.plan.workouts" :key="w.id" type="button" class="tap opt" :disabled="!!reason(w)" @click="add(w)">
        <b>{{ w.title }}</b><br /><span class="small">{{ reason(w) || `${w.weekday ? WEEKDAYS[w.weekday - 1] : 'Ohne festen Tag'} · ${w.items.length} Übungen` }}</span>
      </button>
      <v-btn variant="text" @click="open = false">Abbrechen</v-btn>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.opt { padding: 12px 14px; border-radius: 14px; background: rgba(var(--v-theme-on-surface), .07); }
.opt:disabled { background: none; cursor: default; color: rgba(var(--v-theme-on-surface), .74); }
</style>

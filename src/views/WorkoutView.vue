<script setup lang="ts">
import Sortable from 'sortablejs'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowDown, ArrowLeft, ArrowUp, GripVertical, Plus, Replace, Trash2 } from '@lucide/vue'
import { useData } from '../stores/data'
import { estimateMinutes, isCardio } from '../lib/calc'
import { WEEKDAYS } from '../lib/dates'
import { isFull, itemFor, limitHint, swapItem } from '../lib/planning'
import ReplaceDialog from '../components/ReplaceDialog.vue'
import NumField from '../components/NumField.vue'
import EquipmentPhoto from '../components/EquipmentPhoto.vue'
import ExercisePicker from '../components/ExercisePicker.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'

const props = defineProps<{ id: string }>()
const data = useData(), router = useRouter()
const w = computed(() => data.plan.workouts.find((x) => x.id === props.id))
watch(w, (v) => { if (v) void data.save('plans', data.plan) }, { deep: true })

const list = ref<HTMLElement>()
const live = ref('')
let sortable: Sortable | undefined
watch(list, (el) => {
  sortable?.destroy()
  if (el) sortable = Sortable.create(el, {
    handle: '.grip', animation: 150, delay: 80, delayOnTouchOnly: true,
    onEnd: ({ item, oldIndex: a, newIndex: b }) => {
      if (a == null || b == null || a === b || !el) return
      // DOM zurücksetzen, damit allein Vue die neue Reihenfolge zeichnet.
      item.remove(); el.insertBefore(item, el.children[a] ?? null)
      shift(a, b)
    },
  })
})
onBeforeUnmount(() => sortable?.destroy())
function shift(a: number, b: number) {
  const items = w.value!.items
  if (b < 0 || b >= items.length) return
  items.splice(b, 0, items.splice(a, 1)[0])
  live.value = `${data.exById.get(items[b].exerciseId)?.name} ist jetzt an Position ${b + 1}.`
}
function add(id: string) { const e = data.exById.get(id); if (e && !isFull(w.value!)) w.value!.items.push(itemFor(e)) }
const swapAt = ref(0), swap = ref(false)
function replace(id: string) { const e = data.exById.get(id); if (e) { swapItem(w.value!.items[swapAt.value], e); data.toast = `${e.name} steht jetzt im Plan.` } }
const picker = ref(false), del = ref(false)
async function remove() {
  data.plan.workouts = data.plan.workouts.filter((x) => x.id !== props.id)
  await data.save('plans', data.plan); await router.replace('/plan')
}
const weekdays = [{ value: null, title: 'Ohne festen Tag' }, ...WEEKDAYS.map((title, i) => ({ value: i + 1, title }))]
const places = [{ value: 'studio', title: 'Studio' }, { value: 'home', title: 'Zuhause' }]
</script>

<template>
  <div v-if="w" class="page">
    <header class="row"><v-btn :icon="ArrowLeft" variant="text" to="/plan" aria-label="Zurück zum Trainingsplan" /><h1 class="grow">{{ w.title || 'Trainingstag' }}</h1></header>
    <p class="muted">Änderungen werden sofort gespeichert und gelten ab dem nächsten Start dieses Trainings. Geplant sind etwa {{ estimateMinutes(w, data.exById, data.settings.restSeconds) }} Minuten.</p>
    <v-card class="pad form">
      <v-text-field v-model="w.title" label="Titel" />
      <v-select v-model="w.weekday" :items="weekdays" label="Wochentag" />
      <v-select v-model="w.location" :items="places" label="Ort" />
      <NumField v-model="w.restSeconds" label="Eigene Pausendauer" unit="s" :max="600" integer show-label :placeholder="String(data.settings.restSeconds)" />
      <v-switch v-model="w.optional" label="Optionales Training" />
    </v-card>

    <h2>Übungen</h2>
    <div ref="list" class="stack">
      <v-card v-for="(i, n) in w.items" :key="i.id" class="it">
        <div class="row">
          <span class="grip" aria-hidden="true"><GripVertical :size="22" /></span>
          <span class="p"><EquipmentPhoto :photo="data.photoOf(data.exById.get(i.exerciseId))" alt="" :kind="data.exById.get(i.exerciseId)?.kind" /></span>
          <h3 class="grow">{{ data.exById.get(i.exerciseId)?.name ?? 'Unbekannte Übung' }}</h3>
        </div>
        <div v-if="isCardio(data.exById.get(i.exerciseId)?.kind ?? '')" class="nums">
          <NumField v-model="i.minutes" label="Dauer" unit="min" :min="1" :max="600" required show-label />
          <template v-if="data.exById.get(i.exerciseId)?.kind === 'treadmill'">
            <NumField v-model="i.speed" label="Tempo" unit="km/h" :max="30" show-label /><NumField v-model="i.incline" label="Steigung" unit="%" :max="40" show-label />
          </template>
          <NumField v-else v-model="i.resistance" label="Widerstand" :max="100" show-label />
        </div>
        <div v-else class="nums">
          <NumField v-model="i.sets" label="Sätze" :min="1" :max="20" integer required show-label />
          <NumField :model-value="i.repsMin" :label="data.exById.get(i.exerciseId)?.timed ? 'Sek. von' : 'Wdh. von'" :min="1" :max="600" integer required show-label @update:model-value="i.repsMin = $event!; i.repsMax = Math.max(i.repsMax, $event!)" />
          <NumField :model-value="i.repsMax" :label="data.exById.get(i.exerciseId)?.timed ? 'Sek. bis' : 'Wdh. bis'" :min="1" :max="600" integer required show-label @update:model-value="i.repsMax = $event!; i.repsMin = Math.min(i.repsMin, $event!)" />
        </div>
        <div class="row" style="gap: 0; justify-content: flex-end">
          <v-btn :prepend-icon="Replace" variant="text" size="small" style="margin-right: auto" :aria-label="`${data.exById.get(i.exerciseId)?.name} ersetzen`" @click="swapAt = n; swap = true">Ersetzen</v-btn>
          <v-btn :icon="ArrowUp" variant="text" :disabled="!n" :aria-label="`${data.exById.get(i.exerciseId)?.name} nach oben`" @click="shift(n, n - 1)" />
          <v-btn :icon="ArrowDown" variant="text" :disabled="n === w.items.length - 1" :aria-label="`${data.exById.get(i.exerciseId)?.name} nach unten`" @click="shift(n, n + 1)" />
          <v-btn :icon="Trash2" variant="text" :aria-label="`${data.exById.get(i.exerciseId)?.name} entfernen`" @click="w.items.splice(n, 1)" />
        </div>
      </v-card>
    </div>
    <p v-if="!w.items.length" class="muted">Noch keine Übungen.</p>
    <p v-if="isFull(w) || limitHint(w, data.exById, data.settings.restSeconds)" class="muted">{{ limitHint(w, data.exById, data.settings.restSeconds) || 'Zu Hause sind höchstens drei Übungen vorgesehen. Ersetze eine, um zu tauschen.' }}</p>
    <span class="sr" aria-live="polite">{{ live }}</span>
    <v-btn color="primary" variant="tonal" size="large" :prepend-icon="Plus" :disabled="isFull(w)" @click="picker = true">Übung hinzufügen</v-btn>
    <v-btn variant="text" color="error" :prepend-icon="Trash2" @click="del = true">Trainingstag löschen</v-btn>
    <ExercisePicker v-model="picker" :location="w.location" @pick="add" />
    <ReplaceDialog v-if="w.items[swapAt]" v-model="swap" :exercise-id="w.items[swapAt].exerciseId" :location="w.location" :used="w.items.map((i) => i.exerciseId)" @replace="replace" />
    <ConfirmDialog v-model="del" title="Trainingstag löschen?" text="Abgeschlossene Trainings bleiben in der Historie erhalten." action="Löschen" danger @confirm="remove" />
  </div>
  <div v-else class="page"><h1>Trainingstag nicht gefunden</h1><v-btn to="/plan" color="primary" style="align-self: flex-start">Zum Trainingsplan</v-btn></div>
</template>

<style scoped>
.form { display: grid; gap: 16px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); align-items: end; }
.it { padding: 12px 12px 4px; }
.grip { cursor: grab; touch-action: none; width: 32px; height: 48px; display: grid; place-items: center; flex: none; }
.p { width: 48px; height: 48px; border-radius: 12px; overflow: hidden; flex: none; }
.nums { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 10px; max-width: 460px; }
</style>

<script setup lang="ts">
import { computed } from 'vue'
import type { SessionExercise } from '../types'
import NumField from './NumField.vue'
/** Satztabelle für Checkliste und Korrektur in der Historie. */
const props = defineProps<{ entry: SessionExercise; checks?: boolean }>()
const emit = defineEmits<{ weight: [i: number, v: number | null, right: boolean]; reps: []; toggle: [i: number] }>()
const noWeight = computed(() => props.entry.timed || (props.entry.kind === 'bodyweight' && props.entry.pattern === 'mobility'))
const unit = computed(() => (props.entry.timed ? 'Sekunden' : 'Wiederholungen'))
const sides = (right: unknown) => (right ? [{ k: 'L', n: ' links', r: false }, { k: 'R', n: ' rechts', r: true }] : [{ k: '', n: '', r: false }])
</script>

<template>
  <div class="sets" role="group" :aria-label="`Sätze ${entry.name}`">
    <div class="set hd small muted" :class="{ nc: !checks }" aria-hidden="true"><span>Satz</span><span class="f"><i v-if="entry.perSide" /><span v-if="!noWeight">Gewicht (kg)</span><span>{{ entry.timed ? 'Sekunden' : 'Wdh.' }}</span></span><span v-if="checks">Erledigt</span></div>
    <template v-for="(s, i) in entry.sets" :key="i">
      <div v-if="checks || s.done" class="set" :class="{ ok: s.done, nc: !checks }">
        <span class="num n">{{ i + 1 }}</span>
        <div class="lines">
          <div v-for="x in sides(s.right)" :key="x.k" class="f">
            <i v-if="x.k" class="num" aria-hidden="true">{{ x.k }}</i>
            <NumField v-if="!noWeight" :model-value="x.r ? s.right!.weight : s.weight" :label="`Satz ${i + 1}${x.n} Gewicht`" unit="kg" :max="999" @update:model-value="emit('weight', i, $event, x.r)" />
            <NumField :model-value="x.r ? s.right!.reps : s.reps" :label="`Satz ${i + 1}${x.n} ${unit}`" :max="999" integer @update:model-value="(x.r ? s.right! : s).reps = $event; emit('reps')" />
          </div>
        </div>
        <label v-if="checks" class="check"><input type="checkbox" :checked="s.done" :aria-label="`Satz ${i + 1} erledigt`" @change="emit('toggle', i)" /><span /></label>
      </div>
    </template>
  </div>
</template>

<style scoped>
.sets { display: grid; gap: 8px; }
.set { display: grid; grid-template-columns: 30px minmax(0, 1fr) 56px; gap: 10px; align-items: center; }
.set.nc { grid-template-columns: 30px minmax(0, 1fr); }
.lines { display: grid; gap: 6px; }
.f { display: flex; gap: 10px; align-items: center; }
.f > * { flex: 1 1 0; min-width: 0; }
.f > i { flex: 0 0 14px; font-style: normal; text-align: center; }
.hd { text-align: center; }
.hd > span:first-child { text-align: start; }
.n { font-size: 1.3rem; text-align: center; }
.set.ok .n { color: rgb(var(--v-theme-primary)); }
.check { justify-self: center; }
</style>

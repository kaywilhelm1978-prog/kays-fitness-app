<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Minus, Plus } from '@lucide/vue'
import { parseNum } from '../lib/calc'

const props = withDefaults(defineProps<{
  modelValue: number | null
  label: string
  unit?: string
  step?: number
  min?: number
  max?: number
  integer?: boolean
  required?: boolean
  stepper?: boolean
  showLabel?: boolean
  placeholder?: string
}>(), { step: 1, min: 0, max: 9999, unit: '', placeholder: '–' })
const emit = defineEmits<{ 'update:modelValue': [v: number | null] }>()

const show = (v: number | null) => (v == null ? '' : String(v).replace('.', ','))
const text = ref(show(props.modelValue))
watch(() => props.modelValue, (v) => { if (parseNum(text.value) !== v) text.value = show(v) })

const parsed = computed(() => parseNum(text.value))
const invalid = computed(() => {
  const p = parsed.value
  if (p === undefined) return true
  if (p === null) return !!props.required
  return p < props.min || p > props.max || (!!props.integer && !Number.isInteger(p))
})
function onInput(e: Event) {
  text.value = (e.target as HTMLInputElement).value
  if (!invalid.value) emit('update:modelValue', parsed.value as number | null)
}
function blur() { if (invalid.value) text.value = show(props.modelValue) }
function bump(dir: number) {
  const v = Math.min(props.max, Math.max(props.min, Math.round(((props.modelValue ?? 0) + dir * props.step) * 100) / 100))
  text.value = show(v)
  emit('update:modelValue', v)
}
</script>

<template>
  <div class="nf">
    <span v-if="showLabel" class="small muted" aria-hidden="true">{{ label }}<template v-if="unit"> ({{ unit }})</template></span>
    <div class="box" :class="{ bad: invalid }">
      <button v-if="stepper" type="button" :aria-label="`${label} verringern`" @click="bump(-1)"><Minus :size="20" /></button>
      <input :value="text" type="text" :inputmode="integer ? 'numeric' : 'decimal'" autocomplete="off" :placeholder="placeholder"
        :aria-label="unit ? `${label} in ${unit}` : label" :aria-invalid="invalid" @input="onInput" @blur="blur"
        @focus="($event.target as HTMLInputElement).select()" />
      <button v-if="stepper" type="button" :aria-label="`${label} erhöhen`" @click="bump(1)"><Plus :size="20" /></button>
    </div>
  </div>
</template>

<style scoped>
.nf { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.box { display: flex; align-items: center; border-radius: 12px; background: rgba(var(--v-theme-on-surface), .07); border: 1px solid rgba(var(--v-theme-on-surface), .42); overflow: hidden; }
.box:focus-within { outline: 3px solid rgb(var(--v-theme-primary)); outline-offset: 1px; }
.box.bad { border-color: rgb(var(--v-theme-error)); }
input { width: 100%; min-width: 0; height: 44px; text-align: center; border: 0; background: none; color: inherit; outline: none; font: 700 1.3rem var(--num); font-variant-numeric: tabular-nums; }
input::placeholder { color: rgba(var(--v-theme-on-surface), .6); }
button { flex: none; width: 44px; height: 44px; display: grid; place-items: center; border: 0; background: none; color: inherit; cursor: pointer; }
button:active { background: rgba(var(--v-theme-on-surface), .12); }
</style>

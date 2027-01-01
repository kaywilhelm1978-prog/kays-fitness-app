<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useTheme } from 'vuetify'
import { BarController, BarElement, CategoryScale, Chart, LineController, LineElement, LinearScale, PointElement, Tooltip, Filler } from 'chart.js'
import { num } from '../lib/calc'

Chart.register(BarController, BarElement, CategoryScale, LineController, LineElement, LinearScale, PointElement, Tooltip, Filler)

const props = withDefaults(defineProps<{
  title: string
  type: 'line' | 'bar' | 'hbar'
  labels: string[]
  values: (number | null)[]
  unit?: string
  empty?: string
  integer?: boolean
}>(), { unit: '', empty: 'In diesem Zeitraum gibt es noch keine Daten.' })

const theme = useTheme()
const canvas = ref<HTMLCanvasElement>()
const chart = shallowRef<Chart>()
const hasData = computed(() => props.values.some((v) => v))
const f = (v: number | null) => `${num(v, 1)}${props.unit ? ` ${props.unit}` : ''}`

function draw() {
  chart.value?.destroy()
  chart.value = undefined
  if (!canvas.value || !hasData.value) return
  const c = theme.current.value.colors as unknown as Record<string, string>
  const ink = c['on-surface'], muted = c.secondary, grid = `${ink}1c`, h = props.type === 'hbar'
  const valueAxis = {
    beginAtZero: props.type !== 'line', grid: { color: grid }, border: { display: false },
    ticks: { color: muted, maxTicksLimit: 5, precision: props.integer ? 0 : undefined, callback: (v: string | number) => num(Number(v), 1) },
  }
  const catAxis = { grid: { display: false }, border: { color: `${ink}40` }, ticks: { color: h ? ink : muted, maxRotation: 0, autoSkip: !h, autoSkipPadding: 14 } }
  chart.value = new Chart(canvas.value, {
    type: props.type === 'line' ? 'line' : 'bar',
    data: {
      labels: props.labels,
      datasets: [{
        label: props.title, data: props.values, backgroundColor: props.type === 'line' ? `${c.primary}22` : c.primary, borderColor: c.primary,
        ...(props.type === 'line'
          ? { borderWidth: 2, fill: true, tension: 0, spanGaps: true, pointRadius: props.values.length > 40 ? 0 : 4, pointHoverRadius: 6, pointBackgroundColor: c.primary, pointBorderColor: c.surface, pointBorderWidth: 2 }
          : { borderRadius: 4, maxBarThickness: 28 }),
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false, indexAxis: h ? 'y' : 'x',
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 350 },
      interaction: { mode: 'index', intersect: false, axis: h ? 'y' : 'x' },
      font: { family: 'Barlow', size: 13 },
      plugins: { tooltip: { displayColors: false, callbacks: { label: (i) => f(props.values[i.dataIndex]) } } },
      scales: h ? { x: valueAxis, y: catAxis } : { x: catAxis, y: valueAxis },
    },
  })
}
onMounted(draw)
watch([() => props.values, () => props.labels, () => theme.global.name.value], draw, { flush: 'post' })
onBeforeUnmount(() => chart.value?.destroy())
</script>

<template>
  <v-card class="pad stack">
    <h3>{{ title }}</h3>
    <slot />
    <template v-if="hasData">
      <div class="plot" :style="type === 'hbar' ? { height: `${labels.length * 34 + 34}px` } : {}">
        <canvas ref="canvas" role="img" :aria-label="`Diagramm ${title}. Werte in der Tabelle darunter.`" />
      </div>
      <details class="small">
        <summary>Als Tabelle</summary>
        <table class="data">
          <tbody><tr v-for="(l, i) in labels" :key="i"><td>{{ l }}</td><td class="r num">{{ f(values[i]) }}</td></tr></tbody>
        </table>
      </details>
    </template>
    <p v-else class="muted">{{ empty }}</p>
  </v-card>
</template>

<style scoped>
.plot { position: relative; height: 210px; }
summary { cursor: pointer; padding: 10px 0; min-height: 24px; }
</style>

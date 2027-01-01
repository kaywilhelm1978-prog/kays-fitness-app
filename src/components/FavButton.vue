<script setup lang="ts">
import { Heart } from '@lucide/vue'
import type { Exercise } from '../types'
import { useData } from '../stores/data'
const props = defineProps<{ exercise: Exercise }>()
const data = useData()
function toggle() { const e = data.exById.get(props.exercise.id)!; e.favorite = !e.favorite; void data.save('exercises', e) }
</script>
<template>
  <button type="button" class="fav" :aria-pressed="exercise.favorite" :aria-label="`${exercise.name} als Favorit`" @click.prevent.stop="toggle"><Heart :size="22" :fill="exercise.favorite ? 'currentColor' : 'none'" /></button>
</template>
<style scoped>.fav { width: 44px; height: 44px; display: grid; place-items: center; border: 0; background: none; color: inherit; cursor: pointer; border-radius: 50%; flex: none; } .fav[aria-pressed=true] { color: rgb(var(--v-theme-primary)); }</style>

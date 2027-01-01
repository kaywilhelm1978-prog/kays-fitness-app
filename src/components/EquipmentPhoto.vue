<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { Dumbbell, HeartPulse, PersonStanding } from '@lucide/vue'
import { getPhoto } from '../lib/db'
import { isCardio } from '../lib/calc'

const props = defineProps<{ photo: string | null | undefined; alt: string; kind?: string }>()
const src = ref('')
let url = '', seq = 0
const release = () => { if (url) URL.revokeObjectURL(url); url = '' }
watch(() => props.photo, async (p) => {
  const my = ++seq
  let next = '', obj = ''
  if (p?.startsWith('builtin:')) next = `./geraete/${p.slice(8)}.webp`
  else if (p?.startsWith('db:')) {
    const b = await getPhoto(p.slice(3)).catch(() => undefined)
    if (b) next = obj = URL.createObjectURL(b)
  }
  if (my !== seq) { if (obj) URL.revokeObjectURL(obj); return }
  release(); url = obj; src.value = next
}, { immediate: true })
onBeforeUnmount(() => { seq++; release() })
</script>

<template>
  <img v-if="src" class="ph" :src="src" :alt="alt" decoding="async" />
  <div v-else class="ph none" aria-hidden="true">
    <component :is="kind && isCardio(kind) ? HeartPulse : kind === 'bodyweight' ? PersonStanding : Dumbbell" :size="30" :stroke-width="1.6" />
  </div>
</template>

<style scoped>
.ph { display: block; width: 100%; height: 100%; object-fit: cover; }
.none { display: grid; place-items: center; background: rgba(var(--v-theme-primary), .13); color: rgb(var(--v-theme-primary)); }
</style>

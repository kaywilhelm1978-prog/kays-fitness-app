<script setup lang="ts">
import { Pause, Play, SkipForward } from '@lucide/vue'
import { useRest } from '../stores/rest'
import { clock } from '../lib/calc'
import { unlockAudio } from '../lib/device'
const r = useRest()
</script>

<template>
  <section class="rest" aria-label="Pausentimer">
    <div class="fill" :style="{ transform: `scaleX(${r.total ? r.left / r.total : 0})` }" />
    <div class="row in">
      <div class="grow"><span class="small">Pause</span><div class="num t" role="timer">{{ clock(Math.ceil(r.left / 1000) * 1000) }}</div></div>
      <div class="quick">
        <button v-for="s in [30, 60, 90, 120]" :key="s" type="button" :aria-label="`Pause auf ${s} Sekunden setzen`" @click="unlockAudio(); r.start(s)">{{ s }}</button>
      </div>
      <v-btn :icon="r.paused ? Play : Pause" variant="text" :aria-label="r.paused ? 'Pause fortsetzen' : 'Pausentimer anhalten'" @click="r.toggle()" />
      <v-btn :icon="SkipForward" variant="text" aria-label="Pause überspringen" @click="r.skip()" />
    </div>
  </section>
</template>

<style scoped>
.rest { position: relative; overflow: hidden; border-radius: 16px; background: rgb(var(--v-theme-surface-variant)); color: rgb(var(--v-theme-on-surface-variant)); box-shadow: 0 6px 24px rgba(0, 0, 0, .35); }
.fill { position: absolute; inset: 0; transform-origin: left; background: rgba(var(--v-theme-primary), .28); transition: transform .25s linear; }
.in { position: relative; padding: 6px 4px 6px 14px; gap: 2px; }
.t { font-size: 1.9rem; line-height: 1; }
.quick { display: flex; }
.quick button { width: 40px; height: 44px; border: 0; background: none; color: inherit; font: 700 1.1rem var(--num); cursor: pointer; }
@media (max-width: 369px) { .in { flex-wrap: wrap; } .quick { order: 1; flex: 1 0 100%; } .quick button { flex: 1; } }
</style>

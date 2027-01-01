<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useTheme } from 'vuetify'
import { CalendarDays, ChartLine, Dumbbell, House, Settings as Cog } from '@lucide/vue'
import { registerSW } from 'virtual:pwa-register'
import { useData } from './stores/data'
import { useRest } from './stores/rest'
import { useTraining } from './stores/training'
import { embedded, keepAwake } from './lib/device'
import RestBar from './components/RestBar.vue'

const data = useData(), rest = useRest(), training = useTraining()
const route = useRoute(), theme = useTheme()
const nav = [
  { to: '/', label: 'Heute', icon: House, match: /^\/(training)?$/ },
  { to: '/plan', label: 'Trainingsplan', short: 'Plan', icon: CalendarDays, match: /^\/plan/ },
  { to: '/uebungen', label: 'Übungen', icon: Dumbbell, match: /^\/(uebungen|geraet)/ },
  { to: '/fortschritt', label: 'Fortschritt', icon: ChartLine, match: /^\/(fortschritt|historie)/ },
  { to: '/einstellungen', label: 'Einstellungen', short: 'Mehr', icon: Cog, match: /^\/einstellungen/ },
]
const toastOpen = ref(false)
watch(() => data.toast, (v) => { if (v) toastOpen.value = true })
watch(toastOpen, (v) => { if (!v) data.toast = '' })

const update = ref(false)
let applyUpdate: ((reload?: boolean) => Promise<void>) | undefined
if (!embedded && 'serviceWorker' in navigator) applyUpdate = registerSW({
  onNeedRefresh: () => { update.value = true },
  onOfflineReady: () => { data.toast = 'Die App ist jetzt offline verfügbar.' },
})

watch(() => data.settings.theme, (t) => {
  theme.change(t)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'dark' ? '#0f1311' : '#f1f4f1')
  document.body.style.background = t === 'dark' ? '#0f1311' : '#f1f4f1'
}, { immediate: true })

const awake = () => keepAwake(!!data.active && data.settings.keepAwake)
watch([() => !!data.active, () => data.settings.keepAwake], awake)
const onVisible = () => { if (document.visibilityState === 'visible') { tick(); void awake() } }
function tick() { rest.tick(); training.tick(); data.refreshDay() }
let timer = 0
onMounted(() => { void data.load(); timer = window.setInterval(tick, 250); document.addEventListener('visibilitychange', onVisible) })
onBeforeUnmount(() => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) })
</script>

<template>
  <v-app>
    <a class="skip" href="#inhalt" @click.prevent="($refs.main as HTMLElement).focus()">Zum Inhalt springen</a>
    <nav class="nav" aria-label="Hauptnavigation">
      <span class="brand num" aria-hidden="true">Kays<br />FitnessApp</span>
      <router-link v-for="n in nav" :key="n.to" :to="n.to" :class="{ on: n.match.test(route.path) }" :aria-current="n.match.test(route.path) ? 'page' : undefined" :aria-label="n.label">
        <span class="ic"><component :is="n.icon" :size="23" /></span><span class="l s">{{ n.short ?? n.label }}</span><span class="l f">{{ n.label }}</span>
      </router-link>
    </nav>
    <main id="inhalt" ref="main" class="app-main" :class="{ rest: rest.visible }" tabindex="-1">
      <v-alert v-if="data.error" type="error" class="ma-4" closable @click:close="data.error = ''">{{ data.error }}</v-alert>
      <router-view v-if="data.ready" />
    </main>
    <transition name="up"><RestBar v-if="rest.visible" class="restbar" /></transition>
    <v-snackbar v-model="toastOpen" :timeout="4000" color="surface-variant" location="top">{{ data.toast }}</v-snackbar>
    <v-snackbar v-model="update" :timeout="-1" color="surface-variant" location="top">Eine neue Version ist da.
      <template #actions><v-btn color="primary" variant="text" @click="applyUpdate?.(true)">Aktualisieren</v-btn><v-btn variant="text" @click="update = false">Später</v-btn></template>
    </v-snackbar>
  </v-app>
</template>

<style>
:root { --nav: calc(66px + env(safe-area-inset-bottom, 0px)); }
.skip { position: fixed; top: -80px; left: 12px; z-index: 3000; padding: 12px 18px; border-radius: 12px; background: rgb(var(--v-theme-primary)); color: rgb(var(--v-theme-on-primary)); }
.skip:focus { top: 12px; }
.app-main { outline: none; flex: 1; min-width: 0; padding-top: env(safe-area-inset-top, 0px); padding-bottom: var(--nav); }
.app-main.rest { padding-bottom: calc(var(--nav) + 78px); }
.nav { position: fixed; z-index: 1005; inset: auto 0 0; height: var(--nav); padding-bottom: env(safe-area-inset-bottom, 0px); display: flex; background: rgb(var(--v-theme-surface)); border-top: 1px solid rgba(var(--v-theme-on-surface), .1); }
.nav a { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; color: rgba(var(--v-theme-on-surface), .78); text-decoration: none; font-size: .8rem; font-weight: 500; }
.nav a:focus-visible { outline-offset: -3px; }
.nav .ic { padding: 3px 16px; border-radius: 99px; display: grid; }
.nav a.on { color: rgb(var(--v-theme-primary)); font-weight: 600; }
.nav a.on .ic { background: rgba(var(--v-theme-primary), .17); }
.nav .f, .nav .brand { display: none; }
.restbar { position: fixed !important; z-index: 1004; left: 10px; right: 10px; bottom: calc(var(--nav) + 8px); max-width: 560px; margin-inline: auto; }

.up-enter-active, .up-leave-active { transition: transform .2s, opacity .2s; }
.up-enter-from, .up-leave-to { transform: translateY(20px); opacity: 0; }
@media (min-width: 840px) {
  :root { --nav: 0px; }
  .nav { inset: 0 auto 0 0; width: 212px; height: 100%; flex-direction: column; gap: 4px; padding: 26px 12px; border-top: 0; border-inline-end: 1px solid rgba(var(--v-theme-on-surface), .1); }
  .nav .brand { display: block; font-size: 1.7rem; line-height: .98; padding: 0 12px 22px; color: rgb(var(--v-theme-on-surface)); }
  .nav a { flex: none; flex-direction: row; justify-content: flex-start; gap: 12px; height: 50px; padding: 0 12px; border-radius: 14px; font-size: 1rem; }
  .nav a.on { background: rgba(var(--v-theme-primary), .15); }
  .nav .ic, .nav a.on .ic { padding: 0; background: none; }
  .nav .s { display: none; } .nav .f { display: inline; }
  .app-main { margin-left: 212px; }
  .restbar { left: 232px; right: 20px; }
}
</style>

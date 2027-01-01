import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter, createWebHashHistory } from 'vue-router'
import 'vuetify/styles'
import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-500.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import App from './App.vue'
import vuetify from './theme'
import { embedded } from './lib/device'
import TodayView from './views/TodayView.vue'

const router = createRouter({
  history: embedded ? createMemoryHistory() : createWebHashHistory(),
  routes: [
    { path: '/', component: TodayView, meta: { title: 'Heute' } },
    { path: '/training', component: () => import('./views/TrainingView.vue'), meta: { title: 'Training' } },
    { path: '/plan', component: () => import('./views/PlanView.vue'), meta: { title: 'Trainingsplan' } },
    { path: '/plan/:id', component: () => import('./views/WorkoutView.vue'), props: true, meta: { title: 'Trainingstag' } },
    { path: '/uebungen', component: () => import('./views/CatalogView.vue'), meta: { title: 'Übungen' } },
    { path: '/uebung/:id', component: () => import('./views/ExerciseView.vue'), props: true, meta: { title: 'Übung' } },
    { path: '/geraet/:id', component: () => import('./views/EquipmentView.vue'), props: true, meta: { title: 'Gerät' } },
    { path: '/fortschritt', component: () => import('./views/ProgressView.vue'), meta: { title: 'Fortschritt' } },
    { path: '/historie/:id', component: () => import('./views/SessionView.vue'), props: true, meta: { title: 'Training' } },
    { path: '/einstellungen', component: () => import('./views/SettingsView.vue'), meta: { title: 'Einstellungen' } },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
})
router.afterEach((to) => { document.title = `${to.meta.title} · Kays FitnessApp` })
if (embedded) void router.push('/')

createApp(App).use(createPinia()).use(router).use(vuetify).mount('#app')

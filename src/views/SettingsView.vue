<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Copy, Download, FileSpreadsheet, RotateCcw, Upload } from '@lucide/vue'
import { useData } from '../stores/data'
import { useRest } from '../stores/rest'
import { createBackup, parseBackup, sessionsToCsv } from '../lib/backup'
import type { Snapshot } from '../lib/db'
import { download, embedded, signal, unlockAudio } from '../lib/device'
import { fmtDate } from '../lib/dates'
import NumField from '../components/NumField.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'

const data = useData(), rest = useRest()
const s = data.settings
const persisted = ref<boolean | null>(null)
onMounted(async () => { persisted.value = (await navigator.storage?.persisted?.().catch(() => null)) ?? null })

const textOut = ref(''), textOpen = ref(false)
/** In der eingebetteten Vorschau sind Downloads gesperrt, dort gibt es den Text zum Kopieren. */
function deliver(name: string, text: string, type: string) {
  if (embedded) { textOut.value = text; textOpen.value = true } else download(name, text, type)
}
async function copy() {
  try { await navigator.clipboard.writeText(textOut.value); data.toast = 'Kopiert.' } catch { data.toast = 'Kopieren nicht möglich. Bitte den Text markieren.' }
}
async function exportJson() {
  deliver(`fitnessapp-sicherung-${data.today}.json`, await createBackup(await data.snapshot()), 'application/json')
  s.lastBackup = data.today
}
const exportCsv = () => deliver(`trainingshistorie-${data.today}.csv`, sessionsToCsv(data.sessions), 'text/csv;charset=utf-8')

const file = ref<HTMLInputElement>(), pending = ref<Snapshot | null>(null), importOpen = ref(false), resetOpen = ref(false), importError = ref(''), pasteOpen = ref(false), paste = ref('')
function check(text: string) {
  importError.value = ''
  try { pending.value = parseBackup(text); importOpen.value = true; pasteOpen.value = false } catch (e) { importError.value = (e as Error).message }
}
async function pick(ev: Event) { const i = ev.target as HTMLInputElement, f = i.files?.[0]; i.value = ''; if (f) check(await f.text()) }
async function doImport() {
  try { await data.restore(pending.value!); rest.skip(); data.toast = 'Sicherung eingespielt.' } catch (e) { console.error(e); importError.value = 'Der Import ist fehlgeschlagen. Deine bisherigen Daten sind unverändert.' }
  pending.value = null
}
async function doReset() { await data.reset(); rest.skip(); data.toast = 'App zurückgesetzt.' }
</script>

<template>
  <div class="page">
    <h1>Einstellungen</h1>
    <div class="cols">
      <v-card class="pad stack">
        <h2>Allgemein</h2>
        <v-text-field v-model="s.name" label="Dein Name" />
        <v-switch :model-value="s.theme === 'light'" label="Helles Design" @update:model-value="s.theme = $event ? 'light' : 'dark'" />
        <v-switch v-model="s.trackKcal" label="Kalorien beim Cardio erfassen" />
        <v-switch v-model="s.trackBody" label="Körpermaße erfassen" />
        <v-switch v-model="s.keepAwake" label="Bildschirm im Training anlassen" />
      </v-card>
      <v-card class="pad stack">
        <h2>Pausentimer</h2>
        <v-switch v-model="s.restAuto" label="Nach jedem Satz automatisch starten" />
        <NumField :model-value="s.restSeconds" label="Standardpause" unit="s" :min="5" :max="600" :step="15" integer required stepper show-label @update:model-value="s.restSeconds = $event!" />
        <v-switch v-model="s.restPerExercise" label="Empfohlene Pause der Übung nutzen" />
        <div class="chips"><v-btn v-for="n in [30, 60, 90, 120]" :key="n" variant="tonal" :color="s.restSeconds === n ? 'primary' : undefined" :aria-pressed="s.restSeconds === n" @click="s.restSeconds = n">{{ n }} s</v-btn></div>
        <v-switch v-model="s.sound" label="Ton" /><v-switch v-model="s.vibration" label="Vibration" />
        <v-btn variant="text" style="align-self: flex-start" @click="unlockAudio(); signal(s.sound, s.vibration)">Signal testen</v-btn>
        <p class="small muted">Bei gesperrtem Bildschirm kann Android das Signal verzögern. Lass die App im Training sichtbar.</p>
      </v-card>
      <v-card class="pad stack">
        <h2>Gewichte</h2>
        <NumField :model-value="s.weightStep" label="Schrittweite" unit="kg" :min="0.25" :max="20" :step="0.5" required stepper show-label @update:model-value="s.weightStep = $event!" />
        <v-switch v-model="s.suggestions" label="Steigerung vorschlagen" />
        <p class="small muted">Der Vorschlag erscheint erst, wenn du zweimal nacheinander alle Sätze mit voller Wiederholungszahl geschafft hast. Übernommen wird er nur, wenn du ihn antippst. Bei notierten Beschwerden, unsauberer Technik oder weniger als zwei Wiederholungen Reserve gibt es keinen Vorschlag. Eigene Schritte pro Gerät stellst du beim Gerät ein.</p>
        <v-switch v-model="s.trackRir" label="Kraftreserve und Technik erfassen" />
      </v-card>
      <v-card class="pad stack">
        <h2>Datensicherung</h2>
        <p class="small muted">Alle Daten liegen nur auf diesem Gerät. Letzte Sicherung: {{ s.lastBackup ? fmtDate(s.lastBackup) : 'noch keine' }}.</p>
        <p v-if="persisted === false" class="small muted">Der Browser darf den Speicher bei Platzmangel leeren. Installiere die App auf dem Startbildschirm und sichere regelmäßig.</p>
        <v-btn variant="tonal" color="primary" :prepend-icon="Download" @click="exportJson">Sicherung exportieren (JSON)</v-btn>
        <v-btn variant="tonal" :prepend-icon="Upload" @click="file?.click()">Sicherung importieren</v-btn>
        <v-btn v-if="embedded" variant="text" @click="pasteOpen = true">Sicherung als Text einfügen</v-btn>
        <v-btn variant="tonal" :prepend-icon="FileSpreadsheet" @click="exportCsv">Historie exportieren (CSV)</v-btn>
        <input ref="file" type="file" accept="application/json,.json" hidden aria-label="Sicherungsdatei auswählen" @change="pick" />
        <v-alert v-if="importError" type="error" variant="tonal">{{ importError }}</v-alert>
        <v-btn variant="text" color="error" :prepend-icon="RotateCcw" @click="resetOpen = true">Alles zurücksetzen</v-btn>
      </v-card>
    </div>
    <ConfirmDialog v-model="importOpen" title="Sicherung einspielen?" :text="`Die Sicherung enthält ${pending?.stores.sessions.length ?? 0} Trainings. Alle Daten auf diesem Gerät werden ersetzt.`" action="Ersetzen" danger @confirm="doImport" />
    <ConfirmDialog v-model="resetOpen" title="Alles zurücksetzen?" text="Trainings, Messungen, eigene Fotos und Anpassungen werden gelöscht. Exportiere vorher eine Sicherung, wenn du sie behalten willst." action="Endgültig löschen" danger @confirm="doReset" />
    <v-dialog v-model="textOpen" aria-label="Export"><v-card class="pad stack"><h2>Export</h2><p class="muted">In der Vorschau sind Downloads gesperrt. Kopiere den Text und speichere ihn als Datei.</p><textarea class="ta" readonly :value="textOut" aria-label="Exportierter Text" /><v-btn color="primary" :prepend-icon="Copy" @click="copy">Kopieren</v-btn><v-btn variant="text" @click="textOpen = false">Schließen</v-btn></v-card></v-dialog>
    <v-dialog v-model="pasteOpen" aria-label="Sicherung einfügen"><v-card class="pad stack"><h2>Sicherung einfügen</h2><textarea v-model="paste" class="ta" aria-label="Sicherung als Text" /><p v-if="importError" role="alert">{{ importError }}</p><v-btn color="primary" :disabled="!paste" @click="check(paste)">Prüfen</v-btn><v-btn variant="text" @click="pasteOpen = false">Abbrechen</v-btn></v-card></v-dialog>
  </div>
</template>

<style scoped>
.ta { width: 100%; height: 180px; font: 13px monospace; color: inherit; background: rgba(var(--v-theme-on-surface), .07); border: 1px solid rgba(var(--v-theme-on-surface), .42); border-radius: 12px; padding: 10px; }
</style>

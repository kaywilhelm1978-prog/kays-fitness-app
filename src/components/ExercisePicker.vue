<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Location } from '../types'
import { fitsPlace } from '../lib/alternatives'
import { useData } from '../stores/data'
import EquipmentPhoto from './EquipmentPhoto.vue'
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ pick: [id: string] }>()
const props = defineProps<{ location?: Location }>()
const data = useData()
const q = ref('')
const list = computed(() => data.exercises
  .filter((e) => !e.archived && (!props.location || fitsPlace(e, props.location)) && `${e.name} ${e.nameEn} ${e.primary.join(' ')}`.toLowerCase().includes((q.value ?? '').trim().toLowerCase()))
  .sort((a, b) => a.name.localeCompare(b.name, 'de')))
</script>

<template>
  <v-dialog v-model="open" scrollable aria-label="Übung hinzufügen">
    <v-card>
      <div class="pad stack"><h2>Übung hinzufügen</h2><v-text-field v-model="q" label="Suchen" clearable @click:clear="q = ''" /></div>
      <div class="list">
        <button v-for="e in list" :key="e.id" type="button" class="tap row item" @click="open = false; q = ''; emit('pick', e.id)">
          <span class="p"><EquipmentPhoto :photo="data.photoOf(e)" alt="" :kind="e.kind" /></span>
          <span class="grow"><b>{{ e.name }}</b><br /><span class="small muted">{{ e.primary.join(', ') }}</span></span>
        </button>
        <p v-if="!list.length" class="pad muted">Keine Übung gefunden. Neue Übungen legst du im Bereich „Übungen“ an.</p>
      </div>
      <div class="pad" style="text-align: end"><v-btn variant="text" @click="open = false">Abbrechen</v-btn></div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.list { overflow-y: auto; }
.item { display: flex; padding: 8px 16px; }
.p { width: 48px; height: 48px; border-radius: 10px; overflow: hidden; flex: none; }
</style>

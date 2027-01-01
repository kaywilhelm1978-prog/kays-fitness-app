<script setup lang="ts">
defineProps<{ title: string; text: string; action: string; danger?: boolean }>()
const open = defineModel<boolean>({ required: true })
const emit = defineEmits<{ confirm: [] }>()
</script>

<template>
  <v-dialog v-model="open" role="alertdialog" :aria-label="title">
    <v-card class="pad stack">
      <h2>{{ title }}</h2>
      <p class="muted">{{ text }}</p>
      <slot />
      <div class="row wrap" style="justify-content: flex-end">
        <v-btn variant="text" @click="open = false">Abbrechen</v-btn>
        <v-btn :color="danger ? 'error' : 'primary'" @click="open = false; emit('confirm')">{{ action }}</v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

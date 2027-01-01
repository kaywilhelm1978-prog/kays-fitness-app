<script setup lang="ts">
import type { Muscle } from '../types'

const props = withDefaults(defineProps<{ primary?: Muscle[]; secondary?: Muscle[]; interactive?: boolean; selected?: Muscle | null }>(),
  { primary: () => [], secondary: () => [], selected: null })
const emit = defineEmits<{ select: [m: Muscle] }>()

// Gezeichnet ist jeweils die linke Bildhälfte, die rechte entsteht durch Spiegelung.
const BODY = 'M100 46 L91 48 L89 61 C79 69 64 69 55 77 C47 85 46 100 44 116 C42 134 36 150 33 168 L27 194 C23 205 25 215 31 215 C36 215 39 206 41 197 L51 168 C56 150 60 136 63 122 L67 150 C68 166 66 178 62 192 C57 212 57 236 62 262 C64 274 61 286 60 302 C59 322 65 344 70 364 L62 380 C62 387 84 387 86 380 L86 364 C91 344 93 318 91 298 C90 284 94 262 97 236 L100 208 Z'
const ARM = 'M42 142 C37 154 34 168 32 184 L40 187 C46 172 52 156 55 141 C51 146 46 146 42 142Z'
type Part = { m: Muscle; d: string[] }
const FRONT: Part[] = [
  { m: 'Trapezmuskel', d: ['M91 52 L89 64 C83 69 77 71 71 72 L86 75 L97 73 L97 60Z'] },
  { m: 'Vordere Schulter', d: ['M76 75 C68 76 62 84 61 98 C68 95 74 88 79 77Z'] },
  { m: 'Seitliche Schulter', d: ['M68 74 C56 76 49 86 48 101 C52 103 56 101 59 98 C59 88 62 80 68 74Z'] },
  { m: 'Brust', d: ['M81 78 C76 88 70 96 64 101 C67 114 80 119 98 112 L98 78 C92 76 86 76 81 78Z'] },
  { m: 'Bizeps', d: ['M48 106 C45 118 43 128 43 138 C48 144 54 140 57 132 C60 120 61 110 60 102 C56 105 51 107 48 106Z'] },
  { m: 'Unterarme', d: [ARM] },
  { m: 'Bauch', d: ['M84 120 C90 119 95 118 98 116 L98 142 L84 142Z', 'M84 145 L98 145 L98 168 L85 168Z', 'M85 171 L98 171 L98 198 C92 194 87 186 85 171Z'] },
  { m: 'Seitliche Bauchmuskulatur', d: ['M66 113 C71 118 77 120 81 121 L82 174 C77 174 71 171 69 166 C71 150 68 130 66 113Z'] },
  { m: 'Vordere Oberschenkel', d: ['M67 180 C60 200 60 236 66 260 C70 266 77 266 79 262 C76 234 76 206 80 192 C75 188 70 184 67 180Z', 'M83 195 C79 210 80 238 82 263 C86 263 88 261 89 258 C93 240 96 222 96 206 C91 203 87 199 83 195Z'] },
  { m: 'Waden', d: ['M65 284 C61 304 65 328 70 348 L75 348 C75 324 73 300 71 284Z', 'M85 284 C91 302 89 326 83 348 L79 348 C80 324 79 300 80 284Z'] },
]
const BACK: Part[] = [
  { m: 'Trapezmuskel', d: ['M98 48 L92 51 L90 64 C83 70 76 72 70 74 C80 80 90 94 98 126Z'] },
  { m: 'Seitliche Schulter', d: ['M62 75 C53 78 48 88 48 102 L53 102 C53 91 56 82 62 75Z'] },
  { m: 'Hintere Schulter', d: ['M67 76 C59 82 56 91 56 102 C63 99 72 91 77 83 C73 80 70 78 67 76Z'] },
  { m: 'Oberer Rücken', d: ['M80 85 C75 92 70 97 65 101 L67 112 C78 112 88 117 95 128 C92 110 87 95 80 85Z'] },
  { m: 'Latissimus', d: ['M67 115 C67 128 69 142 72 154 C80 150 90 143 97 135 C90 123 80 116 67 115Z'] },
  { m: 'Trizeps', d: ['M49 106 C45 118 43 130 43 139 C49 144 54 140 57 132 C60 120 62 112 62 103 C58 106 53 107 49 106Z'] },
  { m: 'Unterarme', d: [ARM] },
  { m: 'Unterer Rücken', d: ['M98 139 C90 147 82 153 74 157 L72 172 C80 172 91 174 98 182Z'] },
  { m: 'Gesäß', d: ['M70 176 C62 188 62 205 66 214 C78 221 92 217 98 209 L98 187 C90 178 80 175 70 176Z'] },
  { m: 'Hintere Oberschenkel', d: ['M65 220 C61 236 63 252 67 266 C71 269 76 269 79 268 C76 252 76 236 79 223 C74 223 69 222 65 220Z', 'M82 223 C79 238 80 254 82 267 C85 266 87 264 88 262 C92 248 95 234 96 217 C91 220 87 222 82 223Z'] },
  { m: 'Waden', d: ['M65 280 C59 300 63 320 70 338 L76 338 L76 283 C72 284 68 283 65 280Z', 'M86 278 C90 298 90 318 82 338 L79 338 L79 283 C82 282 84 280 86 278Z'] },
]
const figures = [{ name: 'Vorderansicht', x: 0, parts: FRONT }, { name: 'Rückansicht', x: 150, parts: BACK }]
const role = (m: Muscle) => (props.primary.includes(m) ? 'p' : props.secondary.includes(m) ? 's' : '')
const state = (m: Muscle) => (props.primary.includes(m) ? ', primär' : props.secondary.includes(m) ? ', sekundär' : '')
const pick = (m: Muscle) => { if (props.interactive) emit('select', m) }
const summary = () => `Muskelgrafik. Primär: ${props.primary.join(', ') || 'keine'}. Sekundär: ${props.secondary.join(', ') || 'keine'}.`
</script>

<template>
  <figure class="mm">
    <svg viewBox="20 0 310 396" :role="interactive ? 'group' : 'img'" :aria-label="interactive ? 'Muskelgruppen zum Auswählen' : summary()">
      <defs>
        <pattern id="mm-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" class="h1" /><rect width="2.2" height="5" class="h2" /></pattern>
      </defs>
      <g v-for="f in figures" :key="f.name" :transform="`translate(${f.x} 0)`">
        <ellipse cx="100" cy="27" rx="15" ry="19" class="body" />
        <path :d="BODY" class="body" /><path :d="BODY" class="body" transform="translate(200 0) scale(-1 1)" />
        <g v-for="p in f.parts" :key="p.m" class="part" :class="[role(p.m), { on: selected === p.m, tap: interactive }]" :role="interactive ? 'button' : undefined"
          :tabindex="interactive ? 0 : undefined" :aria-label="interactive ? `${p.m}${state(p.m)}, ${f.name}` : undefined" :aria-pressed="interactive ? selected === p.m : undefined"
          :data-muscle="p.m" @click="pick(p.m)" @keydown.enter.prevent="pick(p.m)" @keydown.space.prevent="pick(p.m)">
          <template v-for="d in p.d" :key="d"><path :d="d" /><path :d="d" transform="translate(200 0) scale(-1 1)" /></template>
        </g>
      </g>
    </svg>
    <figcaption v-if="primary.length || secondary.length" class="small"><span v-if="primary.length"><i class="k p" />primär</span><span v-if="secondary.length"><i class="k s" />sekundär</span></figcaption>
  </figure>
</template>

<style scoped>
.mm { margin: 0 auto; width: 100%; max-width: 430px; }
svg { display: block; width: 100%; height: auto; }
.body { fill: rgba(var(--v-theme-on-surface), .09); }
.part path { fill: rgba(var(--v-theme-on-surface), .24); stroke: rgb(var(--v-theme-surface)); stroke-width: 1; transition: fill .15s; }
.part.tap { cursor: pointer; }
.part.tap:hover path { fill: rgba(var(--v-theme-on-surface), .4); }
.part.p path, .part.on path { fill: rgb(var(--v-theme-primary)) !important; }
.part.s path { fill: url(#mm-hatch); }
.h1 { fill: rgba(var(--v-theme-primary), .25); } .h2 { fill: rgb(var(--v-theme-primary)); }
.part:focus { outline: none; }
.part:focus-visible path { stroke: rgb(var(--v-theme-on-surface)); stroke-width: 2.5; }
figcaption { display: flex; gap: 18px; justify-content: center; padding-top: 6px; }
.k { display: inline-block; width: 15px; height: 15px; border-radius: 4px; margin-right: 6px; vertical-align: -2px; background: rgb(var(--v-theme-primary)); }
.k.s { background: repeating-linear-gradient(45deg, rgb(var(--v-theme-primary)) 0 2px, rgba(var(--v-theme-primary), .25) 2px 5px); }
</style>

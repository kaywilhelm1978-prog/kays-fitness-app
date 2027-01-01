import { createVuetify } from 'vuetify'
import { de } from 'vuetify/locale'
import { h } from 'vue'
import type { IconSet, IconAliases } from 'vuetify'
import {
  ArrowDown, ArrowUp, Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, Circle,
  CircleAlert, CircleCheck, CircleDot, CircleX, Clock, Info, LoaderCircle, Menu, Minus, Paperclip, Pencil, Plus,
  Square, SquareCheck, SquareMinus, Star, Upload, X,
} from '@lucide/vue'

const aliases = {
  collapse: ChevronUp, complete: Check, cancel: CircleX, close: X, delete: CircleX, clear: X, success: CircleCheck, info: Info,
  warning: CircleAlert, error: CircleAlert, prev: ChevronLeft, next: ChevronRight, checkboxOn: SquareCheck, checkboxOff: Square,
  checkboxIndeterminate: SquareMinus, delimiter: Circle, sortAsc: ArrowUp, sortDesc: ArrowDown, expand: ChevronDown, menu: Menu,
  subgroup: ChevronDown, dropdown: ChevronDown, radioOn: CircleDot, radioOff: Circle, edit: Pencil, ratingEmpty: Star, ratingFull: Star,
  ratingHalf: Star, loading: LoaderCircle, first: ChevronLeft, last: ChevronRight, unfold: ChevronsUpDown, file: Paperclip, plus: Plus,
  minus: Minus, calendar: Calendar, clock: Clock, upload: Upload,
} as unknown as IconAliases

const lucide: IconSet = { component: (p) => h(p.icon as never) }

export default createVuetify({
  icons: { defaultSet: 'lucide', aliases, sets: { lucide } },
  locale: { locale: 'de', messages: { de } },
  theme: {
    defaultTheme: 'dark',
    themes: {
      dark: {
        dark: true,
        colors: {
          background: '#0f1311', surface: '#191f1b', 'surface-bright': '#eef3ef', 'surface-light': '#28312b', 'surface-variant': '#28312b', 'on-surface-variant': '#e6ece7',
          primary: '#3ddc84', 'on-primary': '#06210f', secondary: '#a9b7ad', error: '#ff8a80', 'on-error': '#3b0703',
          warning: '#ffc44d', 'on-warning': '#2b1d00', info: '#8cc8ff', success: '#3ddc84',
          'on-background': '#eef3ef', 'on-surface': '#eef3ef',
        },
      },
      light: {
        dark: false,
        colors: {
          background: '#f1f4f1', surface: '#ffffff', 'surface-bright': '#ffffff', 'surface-light': '#e0e7e1', 'surface-variant': '#e0e7e1', 'on-surface-variant': '#1a211c',
          primary: '#0b7237', 'on-primary': '#ffffff', secondary: '#4b5a50', error: '#b3261e', 'on-error': '#ffffff',
          warning: '#855300', 'on-warning': '#ffffff', info: '#0b5c99', success: '#0b7237',
          'on-background': '#141a16', 'on-surface': '#141a16',
        },
      },
    },
  },
  defaults: {
    VCard: { rounded: 'xl', elevation: 0 },
    VBtn: { rounded: 'lg', variant: 'flat', minHeight: 44 },
    VTextField: { variant: 'outlined', density: 'comfortable', hideDetails: 'auto' },
    VTextarea: { variant: 'outlined', density: 'comfortable', hideDetails: 'auto', autoGrow: true, rows: 2 },
    VSelect: { variant: 'outlined', density: 'comfortable', hideDetails: 'auto' },
    VAutocomplete: { variant: 'outlined', density: 'comfortable', hideDetails: 'auto' },
    VSwitch: { color: 'primary', hideDetails: true, inset: true },
    VDialog: { maxWidth: 520 },
  },
})

export const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

const p = (n: number) => String(n).padStart(2, '0')
/** Lokales Datum als JJJJ-MM-TT (nie über UTC, sonst springt der Tag nachts). */
export const isoDate = (d = new Date()) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
export const parseIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s: string, n: number) => { const d = parseIso(s); d.setDate(d.getDate() + n); return isoDate(d) }
/** 1 = Montag … 7 = Sonntag */
export const weekdayOf = (s: string) => parseIso(s).getDay() || 7
export const mondayOf = (s: string) => addDays(s, 1 - weekdayOf(s))
export const daysBetween = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 864e5)

const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('de-DE', o); return (s: string) => f.format(parseIso(s)) }
export const fmtLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
export const fmtDate = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' })
export const fmtShort = fmt({ day: '2-digit', month: '2-digit' })
export const fmtMonth = fmt({ month: 'short', year: '2-digit' })

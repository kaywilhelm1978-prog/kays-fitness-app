// Prüft die gebaute App im echten Browser. Alle Abläufe laufen parallel in getrennten Profilen.
import { createRequire } from 'node:module'
import { mkdirSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'error' })
const URL_ = 'http://localhost:4179/'
const browser = await chromium.launch()
const phone = { width: 390, height: 844 }

const V1 = JSON.parse(readFileSync('tests/v1-snapshot.json', 'utf8'))
async function open({ viewport = phone, time, before, ...o } = {}) {
  const ctx = await browser.newContext({ viewport, locale: 'de-DE', timezoneId: 'Europe/Berlin', acceptDownloads: true, serviceWorkers: 'block', hasTouch: viewport.width < 800, ...o })
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(String(e)))
  // scale(NaN): Vuetify-Dialoganimation bei einem Ziel ohne Größe, der Browser überspringt nur die Animation.
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/blocked by Playwright|Invalid keyframe value for property transform: .*scale\(NaN\)/.test(m.text())) page.errors.push(m.text()) })
  page.setDefaultTimeout(8000)
  if (time) await page.clock.install({ time: new Date(time) })
  if (before) { await page.goto(`${URL_}icons/icon-512.png`); await before(page) }
  await page.goto(URL_)
  await page.getByRole('heading', { level: 1 }).waitFor()
  return page
}
const go = async (p, path) => { await p.evaluate((h) => { location.hash = h }, path); await p.waitForTimeout(250) }
const card = (p, name) => p.locator('.ex').filter({ has: p.getByRole('heading', { name, exact: true }) })

/** Ein halbes Jahr Beispieldaten als Sicherung aus Version 1 – prüft damit zugleich die Umstellung alter Dateien. */
async function history(p, end = '2027-01-08') {
  const dl = p.waitForEvent('download'); await go(p, '/einstellungen'); await p.getByRole('button', { name: /exportieren \(JSON\)/ }).click()
  const b = JSON.parse(readFileSync(await (await dl).path(), 'utf8'))
  b.version = 1; for (const k of ['equipment', 'exercises', 'plans']) b.stores[k] = structuredClone(V1[k])
  const ex = Object.fromEntries(b.stores.exercises.map((e) => [e.id, e])), iso = (d) => d.toISOString().slice(0, 10)
  for (let k = 0, d = new Date('2026-07-20T12:00:00Z'); iso(d) <= end; d.setUTCDate(d.getUTCDate() + 1), k++) {
    const w = b.stores.plans[0].workouts.find((x) => x.weekday === (d.getUTCDay() || 7))
    if (w && k % 11) b.stores.sessions.push({
      id: `s${k}`, status: 'done', workoutId: w.id, planName: 'P', title: w.title, location: w.location, date: iso(d), startedAt: +d, finishedAt: +d, activeMs: 0, lastActivityAt: 0,
      durationMin: w.id === 'sa' ? 14 : 68 + (k % 9), volume: 0, restSeconds: null, notes: '', archived: false,
      exercises: w.items.map((i, n) => { const e = ex[i.exerciseId], cardio = i.minutes > 0, weight = e.kind === 'strength' ? i.startWeight === 12 ? 12 : 25 + n * 5 + Math.floor(k / 30) * 2.5 : null
        return { id: `s${k}-${n}`, exerciseId: e.id, name: e.name, kind: e.kind, equipmentId: e.equipmentId, equipmentName: '', primary: e.primary, secondary: e.secondary, perSide: e.perSide, repsMin: i.repsMin, repsMax: i.repsMax,
          sets: cardio ? [] : Array.from({ length: i.sets }, () => ({ weight, reps: i.repsMax, done: true })), done: true, skipped: false, note: '', complaint: '',
          cardio: cardio ? { plannedMinutes: i.minutes, minutes: i.minutes, resistance: null, speed: i.speed, incline: i.incline, distance: null, kcal: null, elapsedMs: 0, runningSince: null } : null } }),
    })
    if (k % 7 === 0) b.stores.measurements.push({ id: `m${k}`, date: iso(d), weight: 88 - k * 0.025, waist: 98 - k * 0.02, chest: null, armLeft: null, armRight: null })
  }
  for (const s of b.stores.sessions) s.volume = s.exercises.reduce((a, e) => a + e.sets.reduce((x, y) => x + (y.weight ?? 0) * y.reps, 0) * (e.perSide ? 2 : 1), 0)
  await p.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(b)) })
  await p.getByRole('button', { name: 'Ersetzen' }).click()
  await p.getByText('Sicherung eingespielt.').waitFor()
}

const tests = {
  async 'Training: abhaken, Pausentimer, Neustart, Abschluss, Wochenwechsel'() {
    const p = await open({ time: '2027-01-04T10:00:00+01:00' })
    await p.getByRole('heading', { name: 'Brust & Trizeps' }).waitFor()
    await p.getByRole('button', { name: 'Training starten' }).click()
    const c = card(p, 'Chest Press')
    const weight = c.getByLabel('Aktuelles Trainingsgewicht in kg')
    await weight.fill('42,5')
    for (const i of [1, 2, 3]) assert.equal(await c.getByLabel(`Satz ${i} Gewicht`).inputValue(), '42,5')
    await c.getByLabel('Satz 1 erledigt').check()
    const rest = p.getByLabel('Pausentimer', { exact: true }).first()
    await rest.waitFor()
    await c.getByLabel('Satz 2 Wiederholungen').fill('11')
    // Timer bleibt beim Wechsel aktiv
    await p.getByRole('link', { name: 'Übungen', exact: true }).click(); await p.getByRole('heading', { name: 'Übungen', level: 1 }).waitFor()
    assert.ok(await rest.isVisible())
    // App-Neustart mitten im Training
    await p.reload(); await p.getByRole('heading', { level: 1 }).waitFor()
    assert.ok(await rest.isVisible(), 'Pausentimer nach Neustart')
    await p.getByRole('link', { name: 'Heute' }).click()
    await p.getByRole('link', { name: 'Training fortsetzen' }).click()
    assert.ok(await c.getByLabel('Satz 1 erledigt').isChecked())
    assert.equal(await c.getByLabel('Satz 2 Wiederholungen').inputValue(), '11')
    await p.getByRole('button', { name: 'Pausentimer anhalten' }).click()
    const t0 = await rest.locator('.t').innerText(); await p.clock.runFor(5000); assert.equal(await rest.locator('.t').innerText(), t0, 'angehalten')
    await p.getByRole('button', { name: 'Pause fortsetzen' }).click()
    await p.clock.runFor(95_000); await rest.waitFor({ state: 'hidden' })
    await c.getByLabel('Satz 2 erledigt').check(); await p.getByRole('button', { name: 'Pause überspringen' }).click()
    await c.getByLabel('Satz 3 erledigt').check(); await p.getByRole('button', { name: 'Pause überspringen' }).click()
    assert.ok(await p.getByLabel('Chest Press komplett erledigt').isChecked(), 'automatisch abgeschlossen')
    // Cardio-Timer
    const x = card(p, 'Crosstrainer')
    await x.getByRole('button', { name: 'Start' }).click(); await p.clock.runFor(9 * 60_000)
    await p.reload(); await x.getByRole('button', { name: 'Pause' }).click()
    assert.equal(await x.getByLabel('Dauer in min').inputValue(), '9')
    await p.getByLabel('Crosstrainer komplett erledigt').check()
    await card(p, 'Cable Fly auf Brusthöhe').getByRole('button', { name: 'Überspringen' }).click()
    await p.getByRole('button', { name: 'Training abschließen' }).click()
    await p.getByRole('button', { name: 'Speichern' }).click()
    await p.getByText('Volumen 1.488 kg').waitFor() // 42,5 × (12+11+12)
    await go(p, '/'); await p.getByText('Heute erledigt').waitFor()
    assert.match(await p.locator('.day').first().getAttribute('aria-label'), /Montag: erledigt/)
    await p.clock.setSystemTime(new Date('2027-01-05T10:00:00+01:00')); await p.clock.runFor(500)
    await p.getByRole('heading', { name: 'Regenerationstag' }).waitFor()
    // Nächste Woche: neuer Plan, Werte übernommen
    await p.clock.setSystemTime(new Date('2027-01-11T10:00:00+01:00')); await p.clock.runFor(500)
    await p.getByRole('button', { name: 'Training starten' }).waitFor()
    assert.match(await p.locator('.day').first().getAttribute('aria-label'), /Montag: geplant/)
    await p.getByRole('button', { name: 'Training starten' }).click()
    assert.equal(await c.getByLabel('Satz 1 Gewicht').inputValue(), '42,5')
    assert.equal(await c.getByLabel('Satz 2 Wiederholungen').inputValue(), '11')
    return p
  },
  async 'Checkboxen: Übung und ganze Einheit in Heute und Plan'() {
    const p = await open({ time: '2027-01-06T10:00:00+01:00' }) // Mittwoch
    const unit = p.getByLabel('Ganze Einheit abgeschlossen'), press = (l) => l.locator('xpath=..').click()
    await press(p.getByLabel('Mid Row erledigt')); await p.getByText('Läuft gerade').waitFor(); await p.getByText('1 von 8 Übungen erledigt').waitFor()
    await p.reload(); assert.ok(await p.getByLabel('Mid Row erledigt').isChecked(), 'bleibt gespeichert')
    await press(p.getByLabel('Mid Row erledigt')); await p.getByText('0 von 8 Übungen erledigt').waitFor(); await press(p.getByLabel('Mid Row erledigt'))
    await go(p, '/plan'); await press(p.getByLabel('Brust & Trizeps diese Woche abgeschlossen')); await p.getByText('Schließe zuerst dein laufendes Training').waitFor()
    assert.ok(!await p.getByLabel('Brust & Trizeps diese Woche abgeschlossen').isChecked())
    await go(p, '/'); await press(unit); await p.getByRole('button', { name: 'Abbrechen' }).click(); assert.ok(!await unit.isChecked())
    await press(unit); await p.getByRole('button', { name: 'Abschließen', exact: true }).click()
    await p.getByText('8 von 8 Übungen erledigt').waitFor(); assert.ok(await unit.isChecked())
    await press(unit); await p.getByRole('button', { name: 'Wieder öffnen' }).click(); await p.getByText('Läuft gerade').waitFor(); assert.ok(await p.getByLabel('Mid Row erledigt').isChecked())
    await press(unit); await p.getByRole('button', { name: 'Abschließen', exact: true }).click(); await p.getByText('Heute erledigt').waitFor()
    // Vergessener Montag: direkt im Plan nachtragen, gespeichert unter Montag
    await go(p, '/plan'); const mo = p.getByLabel('Brust & Trizeps diese Woche abgeschlossen'); await press(mo); await p.getByRole('dialog').getByText('Montag, 4. Januar').waitFor()
    await p.getByRole('button', { name: 'Abschließen', exact: true }).click(); await p.getByRole('dialog').waitFor({ state: 'hidden' }); assert.ok(await mo.isChecked())
    await p.reload(); await mo.waitFor(); assert.ok(await mo.isChecked())
    await go(p, '/'); assert.match(await p.locator('.day').first().getAttribute('aria-label'), /Montag: erledigt/)
    return p
  },
  async 'Plan: Reihenfolge, Verschieben, Duplizieren, eigener Plan'() {
    const p = await open({ viewport: { width: 1000, height: 1400 }, time: '2027-01-04T10:00:00+01:00' })
    await go(p, '/plan/mo')
    const names = () => p.locator('.it h3').allInnerTexts()
    await p.getByRole('button', { name: 'Chest Press nach unten' }).click()
    assert.deepEqual((await names()).slice(0, 3), ['Crosstrainer', 'Pectoral Fly', 'Chest Press'])
    const a = await p.locator('.grip').nth(0).boundingBox(), b = await p.locator('.it').nth(2).boundingBox()
    await p.mouse.move(a.x + 10, a.y + 20); await p.mouse.down(); await p.mouse.move(a.x + 12, a.y + 60, { steps: 4 }); await p.mouse.move(a.x + 12, b.y + b.height - 10, { steps: 15 }); await p.clock.runFor(400); await p.mouse.up(); await p.waitForTimeout(300)
    const after = await names(); assert.equal(after.length, 8); assert.notEqual(after[0], 'Crosstrainer', 'Drag-and-drop')
    await p.reload(); await p.locator('.it').first().waitFor(); assert.deepEqual(await names(), after)
    await go(p, '/plan')
    await p.getByRole('button', { name: 'Aktionen für Brust & Trizeps' }).click(); await p.getByText('Verschieben', { exact: true }).click()
    await p.getByRole('dialog').getByRole('button', { name: 'Dienstag' }).click(); await p.getByText('verschoben von Montag').waitFor()
    await p.clock.setSystemTime(new Date('2027-01-11T10:00:00+01:00')); await p.clock.runFor(500)
    await p.getByText('verschoben von Montag').waitFor({ state: 'hidden' })
    await p.getByRole('button', { name: 'Aktionen für Kettlebell zu Hause' }).click(); await p.getByText('Duplizieren', { exact: true }).click()
    await p.getByRole('heading', { name: 'Kettlebell zu Hause (Kopie)' }).waitFor()
    await p.getByRole('button', { name: 'Pläne' }).click(); await p.getByRole('button', { name: 'Neuer Plan' }).click()
    await p.getByRole('textbox', { name: 'Name' }).fill('Urlaub'); await p.getByRole('button', { name: 'Speichern' }).click()
    await p.getByRole('heading', { name: 'Urlaub' }).waitFor()
    await p.getByRole('button', { name: 'Trainingstag hinzufügen' }).click(); await p.getByRole('button', { name: 'Übung hinzufügen' }).click()
    await p.getByRole('dialog').getByRole('button', { name: /Halo/ }).click(); await p.locator('.it').waitFor()
    return p
  },
  async 'Offline: kompletter Neustart ohne Netz'() {
    const p = await open({ serviceWorkers: 'allow' })
    await p.evaluate(() => navigator.serviceWorker.ready)
    await p.reload(); await p.waitForFunction(() => navigator.serviceWorker.controller)
    await p.context().setOffline(true); await p.reload()
    for (const h of ['/uebungen', '/plan', '/fortschritt', '/einstellungen', '/geraet/mid-row', '/uebung/mid-row', '/']) { await go(p, h); await p.getByRole('heading', { level: 1 }).waitFor() }
    await go(p, '/uebungen'); await p.locator('img.ph').first().waitFor()
    assert.ok(await p.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)), 'Fotos offline')
    await p.context().setOffline(false)
    return p
  },
  async 'Sicherung: eigenes Foto, Export, Zurücksetzen, Import, CSV'() {
    const p = await open({ time: '2027-01-10T10:00:00+01:00' })
    await history(p)
    await go(p, '/geraet/kettlebell')
    await p.locator('input[type=file]').setInputFiles('public/icons/icon-512.png'); await p.getByText('Foto gespeichert.').waitFor()
    await p.getByLabel('Persönliche Notizen').fill('Testnotiz'); await go(p, '/einstellungen')
    let dl = p.waitForEvent('download'); await p.getByRole('button', { name: /exportieren \(JSON\)/ }).click()
    const path = await (await dl).path(), text = readFileSync(path, 'utf8'), b = JSON.parse(text); assert.equal(b.photos.length, 1)
    dl = p.waitForEvent('download'); await p.getByRole('button', { name: /CSV/ }).click()
    assert.ok(readFileSync(await (await dl).path(), 'utf8').split('\r\n').length > 500)
    await p.getByRole('button', { name: 'Alles zurücksetzen' }).click(); await p.getByRole('button', { name: 'Endgültig löschen' }).click(); await p.getByText('App zurückgesetzt.').waitFor()
    await p.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) })
    await p.getByRole('button', { name: 'Ersetzen' }).click(); await p.getByText('Sicherung eingespielt.').waitFor()
    await go(p, '/geraet/kettlebell'); await p.locator('.photo img').waitFor()
    assert.equal(await p.getByLabel('Persönliche Notizen').inputValue(), 'Testnotiz')
    return p
  },
  async 'Fortschritt: Filter, Messung, Historie, Vorschlag'() {
    const p = await open({ time: '2027-01-11T10:00:00+01:00' })
    await history(p)
    await go(p, '/fortschritt')
    const count = () => p.locator('.tv').first().innerText().then(Number)
    const seen = []; for (const r of ['7 Tage', '30 Tage', '90 Tage', '1 Jahr', 'Gesamt']) { await p.getByRole('button', { name: r, exact: true }).click(); await p.waitForTimeout(150); seen.push(await count()) }
    assert.ok(seen[0] < seen[1] && seen[1] < seen[2] && seen[2] < seen[3] && seen[3] === seen[4], `Filter ${seen}`)
    assert.equal(await p.locator('canvas').count(), 8)
    await p.getByRole('tab', { name: 'Körper' }).click(); await p.getByLabel('Körpergewicht in kg').fill('83,4'); await p.getByRole('button', { name: 'Messung speichern' }).click()
    await p.getByText('Körpergewicht 83,4 kg').waitFor()
    await p.getByRole('tab', { name: 'Historie' }).click(); await p.locator('a.v-card').first().click()
    await p.getByRole('button', { name: 'Archivieren' }).click(); await p.getByRole('button', { name: 'Aus Archiv holen' }).waitFor()
    await go(p, '/'); await p.getByRole('button', { name: 'Training starten' }).click()
    await card(p, 'Chest Press').getByRole('button', { name: /Optional .* probieren/ }).click()
    return p
  },
  async 'Datenbank aus Version 1 im Browser'() {
    const p = await open({ time: '2027-01-04T10:00:00+01:00', before: (page) => page.evaluate((v) => new Promise((ok, no) => {
      const q = indexedDB.open('kays-fitness-app', 1), names = ['equipment', 'exercises', 'plans', 'sessions', 'measurements']
      q.onupgradeneeded = () => { for (const n of names) q.result.createObjectStore(n, { keyPath: 'id' }); q.result.createObjectStore('photos'); q.result.createObjectStore('meta') }
      q.onerror = () => no(q.error)
      q.onsuccess = () => {
        const t = q.result.transaction([...names, 'meta'], 'readwrite'), e = v.exercises.find((x) => x.id === 'chest-press')
        for (const n of ['equipment', 'exercises', 'plans']) for (const x of v[n]) t.objectStore(n).put(x)
        t.objectStore('meta').put({ ...v.settings, name: 'Alt' }, 'settings')
        t.objectStore('sessions').put({ id: 'alt', status: 'done', workoutId: 'mo', planName: 'P', title: 'Altes Training', location: 'studio', date: '2026-12-28', startedAt: 1, finishedAt: 2, activeMs: 0, lastActivityAt: 0, durationMin: 66, volume: 1440, restSeconds: null, notes: '', archived: false,
          exercises: [{ id: 'a1', exerciseId: e.id, name: e.name, kind: e.kind, equipmentId: e.equipmentId, equipmentName: 'Nautilus', primary: e.primary, secondary: e.secondary, perSide: '', repsMin: 10, repsMax: 12, sets: [1, 2, 3].map(() => ({ weight: 40, reps: 12, done: true })), cardio: null, done: true, skipped: false, note: '', complaint: '' }] })
        t.oncomplete = () => { q.result.close(); ok() }
      }
    }), V1) })
    await go(p, '/fortschritt'); await p.getByRole('tab', { name: 'Historie' }).click(); await p.getByText('Altes Training').click(); await p.getByText('1.440').first().waitFor()
    await go(p, '/uebungen'); await p.getByText('50 Übungen', { exact: true }).waitFor()
    await go(p, '/'); await p.getByRole('button', { name: 'Training starten' }).click()
    assert.equal(await card(p, 'Chest Press').getByLabel('Satz 1 Gewicht').inputValue(), '40')
    return p
  },
  async 'Ersetzen: einmalig, dauerhaft, rückgängig, eigene Historie'() {
    const p = await open({ time: '2027-01-04T10:00:00+01:00' })
    await p.getByRole('button', { name: 'Training starten' }).click()
    const dlg = p.getByRole('dialog', { name: 'Übung ersetzen' })
    const swap = async (from, to, how) => {
      await card(p, from).getByRole('button', { name: 'Übung ersetzen' }).click()
      await dlg.getByRole('button', { name: to }).click(); await dlg.getByRole('button', { name: how }).click(); await dlg.waitFor({ state: 'hidden' })
    }
    await card(p, 'Chest Press').getByLabel('Aktuelles Trainingsgewicht in kg').fill('50')
    await card(p, 'Chest Press').getByRole('button', { name: 'Übung ersetzen' }).click()
    assert.match(await dlg.locator('.item').first().innerText(), /Stehende Brustpresse am Kabelzug[^]*Gleiche Hauptmuskeln/)
    assert.equal(await dlg.getByRole('button', { name: /Cable Fly auf Brusthöhe/ }).count(), 0, 'schon im Training')
    await dlg.getByRole('button', { name: 'Abbrechen' }).click()
    await swap('Chest Press', /Stehende Brustpresse/, 'Nur für dieses Training')
    const neu = card(p, 'Stehende Brustpresse am Kabelzug')
    assert.equal(await neu.getByLabel('Satz 1 Gewicht').inputValue(), '', 'kein übertragenes Gewicht')
    await p.getByText('Ersetzt durch Stehende Brustpresse am Kabelzug').waitFor()
    await p.getByRole('button', { name: 'Rückgängig' }).click()
    assert.equal(await card(p, 'Chest Press').getByLabel('Satz 1 Gewicht').inputValue(), '50')
    await swap('Chest Press', /Stehende Brustpresse/, 'Nur für dieses Training')
    await neu.getByLabel('Aktuelles Trainingsgewicht in kg').fill('15'); await p.getByLabel('Stehende Brustpresse am Kabelzug komplett erledigt').check()
    await swap('Pectoral Fly', /Cable Fly von unten/, 'Dauerhaft im Trainingsplan')
    await p.reload(); await p.getByText('Ersetzt durch Cable Fly von unten nach oben').waitFor()
    await go(p, '/plan/mo'); const names = await p.locator('.it h3').allInnerTexts()
    assert.ok(names.includes('Chest Press') && names.includes('Cable Fly von unten nach oben') && !names.includes('Pectoral Fly'), names.join())
    await p.getByRole('button', { name: 'Chest Press ersetzen' }).click(); await dlg.getByRole('button', { name: /Stehende Brustpresse/ }).click(); await p.getByText('steht jetzt im Plan').waitFor()
    await go(p, '/training'); await p.getByRole('button', { name: 'Training abschließen' }).click(); await p.getByRole('button', { name: 'Speichern' }).click()
    await p.getByText('Ersetzt durch Stehende Brustpresse am Kabelzug').waitFor()
    await go(p, '/uebung/chest-press'); await p.getByText('Diese Übung hast du noch nicht trainiert.').waitFor()
    await go(p, '/uebung/brustpresse-kabel'); await p.getByText('15 kg', { exact: true }).waitFor()
    return p
  },
  async 'Bibliothek: Filter, Favorit, Ansicht, zum Plan, Muskelgrafik, Detail'() {
    const p = await open({ time: '2027-01-09T10:00:00+01:00' })
    await history(p); await go(p, '/uebungen')
    const count = async () => Number((await p.getByText(/^\d+ Übung(en)?$/).innerText()).split(' ')[0])
    const choose = async (label, value) => { await p.getByRole('combobox', { name: label }).click({ force: true }); await p.getByRole('option', { name: value, exact: true }).click(); await p.getByRole('listbox').waitFor({ state: 'hidden' }) }
    assert.equal(await count(), 50)
    await p.getByRole('button', { name: /^Filter/ }).click()
    await choose('Muskelgruppe', 'Bizeps'); const bi = await count()
    await choose('Trainingsort', 'Zuhause'); const home = await count()
    await choose('Übungstyp', 'Isolationsübungen'); const iso = await count()
    assert.ok(50 > bi && bi > home && home > iso && iso === 1, [bi, home, iso].join())
    await p.getByText('Beidhändige Kettlebell Hammer Curls').waitFor()
    await p.getByRole('button', { name: 'Filter zurücksetzen' }).click(); assert.equal(await count(), 50)
    await choose('Trainingsstand', 'Bereits trainiert'); const yes = await count(); await choose('Trainingsstand', 'Noch nicht trainiert'); assert.equal(yes + await count(), 50)
    await choose('Schwierigkeitsgrad', 'Mittel'); await choose('Fitnessgerät', 'Ohne Gerät'); assert.ok(await count() > 0)
    await p.getByRole('button', { name: 'Filter zurücksetzen' }).click()
    await p.getByRole('textbox', { name: 'Übung suchen' }).fill('face pull'); assert.equal(await count(), 1)
    await p.getByRole('button', { name: 'Face Pulls als Favorit' }).click()
    await p.getByRole('button', { name: 'Filter zurücksetzen' }).click(); await p.getByLabel('Nur Favoriten').check(); assert.equal(await count(), 1)
    await p.getByRole('button', { name: 'Kartenansicht' }).click(); await p.reload(); await p.locator('.cd').first().waitFor()
    assert.equal(await p.getByRole('button', { name: 'Face Pulls als Favorit' }).getAttribute('aria-pressed'), 'true')
    await p.getByRole('button', { name: 'Face Pulls zum Trainingsplan hinzufügen' }).click()
    assert.ok(await p.getByRole('dialog').getByRole('button', { name: /Kettlebell zu Hause/ }).isDisabled(), 'Heimtraining voll')
    await p.getByRole('dialog').getByRole('button', { name: /Brust & Trizeps/ }).click(); await p.getByRole('dialog').waitFor({ state: 'hidden' })
    await go(p, '/plan/mo'); await p.getByRole('heading', { name: 'Face Pulls' }).waitFor()
    await go(p, '/uebungen'); await p.getByRole('tab', { name: 'Muskeln' }).click()
    for (const m of ['Brust', 'Bizeps', 'Trizeps', 'Unterarme', 'Vordere Schulter', 'Seitliche Schulter', 'Hintere Schulter', 'Trapezmuskel', 'Latissimus', 'Oberer Rücken', 'Unterer Rücken', 'Bauch', 'Seitliche Bauchmuskulatur', 'Gesäß', 'Vordere Oberschenkel', 'Hintere Oberschenkel', 'Waden']) {
      // Auf die gezeichnete Fläche tippen, nicht auf die Mitte des Rahmens: Die linke und rechte Hälfte liegen auseinander.
      const at = await p.locator(`[data-muscle="${m}"] path`).first().evaluate((e) => { const b = e.getBBox(), q = e.ownerSVGElement.createSVGPoint(); for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) { q.x = b.x + b.width * i / 20; q.y = b.y + b.height * j / 20; if (e.isPointInFill(q)) { const r = q.matrixTransform(e.getScreenCTM()); if (document.elementFromPoint(r.x, r.y) === e) return [r.x, r.y] } } return null })
      assert.ok(at, `${m} ist antippbar`); await p.mouse.click(...at); await p.getByRole('heading', { name: m, exact: true }).waitFor()
      assert.ok(await p.locator('section a').count() > 0, `${m} hat Übungen`); await p.evaluate(() => scrollTo(0, 0))
    }
    await go(p, '/uebung/mid-row')
    await p.getByLabel('Persönliche Notizen').fill('Sitz auf 4'); await p.getByRole('button', { name: 'Übung bearbeiten' }).click()
    await p.getByLabel('Link zum Anleitungsvideo').fill('javascript:alert(1)'); assert.ok(await p.getByRole('button', { name: 'Speichern' }).isDisabled())
    await p.getByLabel('Link zum Anleitungsvideo').fill('https://example.com/rudern'); await p.getByRole('button', { name: 'Speichern' }).click()
    assert.equal(await p.getByRole('link', { name: 'Anleitungsvideo öffnen' }).getAttribute('href'), 'https://example.com/rudern')
    await p.locator('input[type=file]').setInputFiles('public/icons/icon-512.png'); await p.getByText('Übungsbild gespeichert.').waitFor()
    await p.reload(); await p.getByAltText('Übungsbild Mid Row').waitFor(); assert.equal(await p.getByLabel('Persönliche Notizen').inputValue(), 'Sitz auf 4')
    return p
  },
  async 'Heimtraining: ohne Gewicht, links und rechts, Reserve, Zustände'() {
    const p = await open({ time: '2027-01-09T10:00:00+01:00' })
    await p.getByRole('button', { name: 'Training starten' }).first().click()
    assert.ok(await p.getByRole('button', { name: 'Übung hinzufügen' }).isDisabled())
    const curl = card(p, 'Beidhändige Kettlebell Hammer Curls'), row = card(p, 'Einarmiges Kettlebell-Rudern'), squat = card(p, 'Kettlebell Goblet Squats')
    assert.equal(await curl.getByLabel('Satz 1 Gewicht').inputValue(), '12')
    await curl.getByRole('button', { name: 'Ohne', exact: true }).click(); assert.equal(await curl.getByLabel('Satz 1 Gewicht').inputValue(), '')
    await row.getByLabel('Satz 1 rechts Wiederholungen').fill('8')
    for (const i of [1, 2, 3]) { await row.getByLabel(`Satz ${i} erledigt`).check(); await p.getByRole('button', { name: 'Pause überspringen' }).click() }
    await row.getByRole('button', { name: '2 Wiederholungen Reserve' }).click(); await row.getByRole('button', { name: 'sauber', exact: true }).click()
    await squat.getByLabel('Satz 1 erledigt').check(); await squat.getByText('In Bearbeitung').waitFor()
    await squat.getByRole('button', { name: 'Übung abbrechen' }).click(); await squat.getByText('Abgebrochen').waitFor()
    await curl.getByRole('button', { name: 'Überspringen' }).click(); await curl.getByText('Übersprungen').waitFor()
    await p.getByRole('button', { name: 'Training abschließen' }).click(); await p.getByText('zählen nicht als absolviert').waitFor(); await p.getByRole('button', { name: 'Speichern' }).click()
    await p.getByText('Reserve 2 Wdh. · Technik sauber').waitFor(); await p.getByText('1 rechts').waitFor(); await p.getByText('1/3').first().waitFor()
    await go(p, '/fortschritt'); await p.getByRole('tab', { name: 'Analyse' }).click(); await p.getByRole('cell', { name: 'Einarmiges Kettlebell-Rudern' }).waitFor()
    return p
  },
  async 'Eingebettete Vorschau'() {
    const p = await open()
    await p.setContent(`<iframe src="${URL_}" style="width:380px;height:800px"></iframe>`)
    const f = p.frameLocator('iframe')
    await f.getByRole('link', { name: 'Einstellungen' }).click(); await f.getByRole('button', { name: /CSV/ }).click()
    assert.match(await f.getByLabel('Exportierter Text').inputValue(), /Datum;Training/)
    return p
  },
  ...Object.fromEntries([[320, 'dark'], [390, 'dark'], [390, 'light'], [820, 'light'], [1280, 'dark']].map(([w, theme]) => [`Layout und Barrierefreiheit ${w}px ${theme}`, async () => {
    const p = await open({ viewport: { width: w, height: w > 800 ? 900 : 844 }, time: '2027-01-11T10:00:00+01:00' })
    await history(p)
    if (theme === 'light') await p.getByLabel('Helles Design').check({ force: true })
    await p.evaluate(readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8'))
    const problems = []
    const look = async (name) => {
      await p.clock.runFor(1200); await p.waitForTimeout(500)
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (over > 0) problems.push(`${name}: ${over}px zu breit`)
      const cut = await p.evaluate(() => [...document.querySelectorAll('.v-btn__content, .rest .t, .rest button')].filter((e) => { const b = e.closest('.v-btn, .rest').getBoundingClientRect(), r = e.getBoundingClientRect(); return r.width && (r.left < b.left - 1 || r.right > b.right + 1) }).map((e) => e.textContent)); if (cut.length) problems.push(`${name}: abgeschnitten ${cut}`)
      const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }).then((x) => x.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.html.slice(0, 160) + ' | ' + n.failureSummary.slice(0, 160)).join(' || ')}`)))
      problems.push(...r.map((x) => `${name} ${x}`))
      if (shots) await p.screenshot({ path: `${shots}/${w}-${theme}-${name}.png`, fullPage: name !== 'training' })
    }
    for (const [n, h] of [['heute', '/'], ['plan', '/plan'], ['tag', '/plan/mi'], ['katalog', '/uebungen'], ['geraet', '/geraet/mid-row'], ['uebung', '/uebung/lat-pulldown'], ['fortschritt', '/fortschritt'], ['einstellungen', '/einstellungen']]) { await go(p, h); await look(n) }
    await go(p, '/uebungen'); await p.getByRole('button', { name: /^Filter/ }).click(); await p.getByRole('button', { name: 'Kartenansicht' }).click(); await look('karten')
    await p.getByRole('tab', { name: 'Muskeln' }).click(); await p.getByRole('button', { name: 'Brust, Vorderansicht' }).focus(); await p.keyboard.press('Enter'); await p.getByRole('heading', { name: 'Brust', exact: true }).waitFor(); await look('muskeln')
    await go(p, '/fortschritt'); await p.getByRole('tab', { name: 'Analyse' }).click(); await look('analyse')
    await p.getByRole('tab', { name: 'Historie' }).click(); await look('historie')
    await p.locator('a.v-card').first().click(); await look('sitzung')
    await go(p, '/'); await p.getByRole('button', { name: 'Training starten' }).click()
    await card(p, 'Chest Press').getByLabel('Satz 1 erledigt').check(); await card(p, 'Chest Press').scrollIntoViewIfNeeded(); await look('training')
    await card(p, 'Chest Press').getByRole('button', { name: 'Übung ersetzen' }).click(); await look('ersetzen'); await p.getByRole('button', { name: 'Abbrechen', exact: true }).click()
    const whole = p.getByLabel('Einarmiges Trizepsdrücken komplett erledigt'), box = p.locator('label.check').filter({ has: whole }) // ab- und wieder anhaken per Tipp auf das sichtbare Kästchen
    await box.click(); assert.ok(await whole.isChecked()); await box.click(); assert.ok(!await whole.isChecked())
    await card(p, 'Einarmiges Trizepsdrücken').evaluate((e) => e.scrollIntoView()); await look('einseitig')
    assert.deepEqual(problems, [])
    return p
  }])),
}

const only = process.argv[2]
const queue = Object.entries(tests).filter(([n]) => !only || n.includes(only)), results = []
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let job; (job = queue.shift());) {
    const [name, fn] = job
    try { const p = await fn(); assert.deepEqual(p.errors, [], 'Fehler in der Konsole'); results.push([name, null]); await p.context().close() } catch (e) { results.push([name, e]) }
  }
}))
for (const [n, e] of results) console.log(e ? `✗ ${n}\n   ${String(e.message).replace(/Call log:[^]*/, '').slice(0, 2500)}` : `✓ ${n}`)
await browser.close(); await server.close()
process.exit(results.some(([, e]) => e) ? 1 : 0)

/** In einer eingebetteten Vorschau gibt es weder Service Worker noch Downloads. */
export const embedded = (() => { try { return window.self !== window.top } catch { return true } })()

let ctx: AudioContext | null = null
/** Muss aus einer Berührung heraus aufgerufen werden, sonst blockiert der Browser den Ton. */
export function unlockAudio() {
  try { ctx ??= new AudioContext(); void ctx.resume() } catch { /* kein Audio verfügbar */ }
}
export function signal(sound: boolean, vibration: boolean) {
  if (vibration) try { navigator.vibrate?.([200, 100, 200]) } catch { /* nicht unterstützt */ }
  if (!sound || !ctx) return
  for (const [i, f] of [660, 880].entries()) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.22
    o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.22)
  }
}

let lock: { release(): Promise<void> } | null = null
export async function keepAwake(on: boolean) {
  try {
    if (on && !lock && document.visibilityState === 'visible') {
      const l = await navigator.wakeLock?.request('screen')
      if (l) { lock = l; l.addEventListener('release', () => { lock = null }) }
    } else if (!on && lock) { await lock.release(); lock = null }
  } catch { /* nicht unterstützt oder Energiesparmodus */ }
}

export function download(name: string, text: string, type: string) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type }))
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

/** Verkleinert Handyfotos auf höchstens 1280 px; entfernt dabei auch Standortdaten. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((ok, err) => c.toBlob((b) => (b ? ok(b) : err(new Error('Foto konnte nicht verarbeitet werden'))), 'image/jpeg', 0.82))
}

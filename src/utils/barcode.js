/**
 * Utilidades de código de barras (generación EAN-13 Perú 775 + beep de caja).
 */

export function generarEAN13(semilla = Date.now()) {
  const digits = String(semilla).replace(/\D/g, '')
  const body = digits.slice(-9).padStart(9, '0')
  const base12 = `775${body}`
  let sum = 0
  for (let i = 0; i < 12; i += 1) {
    sum += Number(base12[i]) * (i % 2 === 0 ? 1 : 3)
  }
  const check = (10 - (sum % 10)) % 10
  return `${base12}${check}`
}

/**
 * Reproduce un beep corto estilo lector de supermercado (Plaza Vea / POS)
 * usando Web Audio API sin depender de archivos de sonido externos.
 */
export function playScanBeep(success = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = success ? 'sine' : 'sawtooth'
    osc.frequency.setValueAtTime(success ? 1320 : 280, ctx.currentTime)
    gain.gain.setValueAtTime(0.12, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (success ? 0.11 : 0.22))
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + (success ? 0.12 : 0.24))
  } catch {
    /* ignorar si el navegador bloquea audio */
  }
}

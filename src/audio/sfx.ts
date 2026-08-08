/** P2 音效与背景音乐：Web Audio API 合成，零外部素材、零许可问题。
 *  遵守：设置中 sound 关闭后不发声；首次用户交互才解锁 AudioContext（浏览器自动播放策略）。 */

export type SfxName = 'click' | 'plant' | 'water' | 'harvest' | 'coin' | 'levelup' | 'warn' | 'collect'

let ctx: AudioContext | null = null
let enabled = true
let bgmTimer: ReturnType<typeof setTimeout> | null = null
let bgmStep = 0

function ensureCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!ctx) ctx = new AC()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

/** 首次用户交互时调用，解锁音频 */
export function unlockAudio(): void {
  ensureCtx()
}

export function setSoundEnabled(on: boolean): void {
  enabled = on
  if (!on) stopBgm()
}

function tone(freq: number, delay: number, dur: number, type: OscillatorType = 'sine', vol = 0.08): void {
  const c = ctx
  if (!c) return
  const t0 = c.currentTime + delay
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  gain.gain.setValueAtTime(0, t0)
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(gain)
  gain.connect(c.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.05)
}

export function playSfx(name: SfxName): void {
  if (!enabled || !ensureCtx()) return
  switch (name) {
    case 'click':
      tone(720, 0, 0.07, 'triangle', 0.05)
      break
    case 'plant':
      tone(420, 0, 0.08)
      tone(620, 0.08, 0.1)
      break
    case 'water':
      tone(500, 0, 0.12, 'triangle', 0.06)
      tone(340, 0.1, 0.14, 'triangle', 0.05)
      break
    case 'harvest':
      tone(520, 0, 0.09)
      tone(660, 0.07, 0.09)
      tone(880, 0.14, 0.12)
      break
    case 'coin':
      tone(880, 0, 0.08, 'square', 0.04)
      tone(1320, 0.08, 0.12, 'square', 0.04)
      break
    case 'collect':
      tone(620, 0, 0.08)
      tone(830, 0.08, 0.1)
      break
    case 'levelup':
      tone(523, 0, 0.12)
      tone(659, 0.12, 0.12)
      tone(784, 0.24, 0.12)
      tone(1047, 0.36, 0.25)
      break
    case 'warn':
      tone(220, 0, 0.16, 'sawtooth', 0.05)
      tone(196, 0.12, 0.2, 'sawtooth', 0.05)
      break
  }
}

/** 简单循环 BGM：五声音阶轻快旋律（音量很小，可被 sound 开关关闭） */
const BGM_NOTES = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440.0]

export function startBgm(): void {
  if (!enabled || bgmTimer !== null || !ensureCtx()) return
  bgmStep = 0
  const loop = () => {
    if (!enabled || !ctx) {
      stopBgm()
      return
    }
    tone(BGM_NOTES[bgmStep % BGM_NOTES.length], 0, 0.35, 'sine', 0.03)
    bgmStep++
    bgmTimer = setTimeout(loop, 420)
  }
  bgmTimer = setTimeout(loop, 200)
}

export function stopBgm(): void {
  if (bgmTimer !== null) {
    clearTimeout(bgmTimer)
    bgmTimer = null
  }
}

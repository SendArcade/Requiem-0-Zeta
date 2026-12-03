'use client'

import { useCallback } from 'react'

type Cue =
  | 'start'
  | 'crank'
  | 'drop'
  | 'burst'
  | 'waiting'
  | 'reveal'
  | 'rare'
  | 'buyback'

let audioContext: AudioContext | null = null

function getAudioContext() {
  if (typeof window === 'undefined') return null
  const AudioContextCtor =
    window.AudioContext ||
    (window as typeof window & { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext
  if (!AudioContextCtor) return null
  audioContext ??= new AudioContextCtor()
  void audioContext.resume()
  return audioContext
}

function tone(
  ctx: AudioContext,
  frequency: number,
  at: number,
  duration: number,
  gainValue: number,
  type: OscillatorType = 'sine',
) {
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, at)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(gainValue, at + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  oscillator.connect(gain)
  gain.connect(ctx.destination)
  oscillator.start(at)
  oscillator.stop(at + duration + 0.02)
}

function sweep(
  ctx: AudioContext,
  from: number,
  to: number,
  at: number,
  duration: number,
  gainValue: number,
  type: OscillatorType = 'triangle',
) {
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(from, at)
  oscillator.frequency.exponentialRampToValueAtTime(to, at + duration)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(gainValue, at + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  oscillator.connect(gain)
  gain.connect(ctx.destination)
  oscillator.start(at)
  oscillator.stop(at + duration + 0.03)
}

function noise(ctx: AudioContext, at: number, duration: number, gainValue: number) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate)
  const channel = buffer.getChannelData(0)
  for (let i = 0; i < channel.length; i++) {
    channel[i] = (Math.random() * 2 - 1) * (1 - i / channel.length)
  }

  const source = ctx.createBufferSource()
  const filter = ctx.createBiquadFilter()
  const gain = ctx.createGain()
  source.buffer = buffer
  filter.type = 'bandpass'
  filter.frequency.setValueAtTime(1600, at)
  filter.Q.setValueAtTime(0.8, at)
  gain.gain.setValueAtTime(gainValue, at)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
  source.connect(filter)
  filter.connect(gain)
  gain.connect(ctx.destination)
  source.start(at)
}

export function useGachaSfx() {
  return useCallback((cue: Cue) => {
    const ctx = getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime
    if (cue === 'start') {
      tone(ctx, 520, now, 0.08, 0.035)
      tone(ctx, 780, now + 0.055, 0.1, 0.03)
    } else if (cue === 'crank') {
      sweep(ctx, 180, 90, now, 0.26, 0.035, 'sawtooth')
    } else if (cue === 'drop') {
      sweep(ctx, 540, 210, now, 0.24, 0.03)
    } else if (cue === 'burst') {
      noise(ctx, now, 0.14, 0.06)
      tone(ctx, 880, now + 0.02, 0.12, 0.04)
      tone(ctx, 1320, now + 0.07, 0.16, 0.032)
    } else if (cue === 'waiting') {
      tone(ctx, 659, now, 0.07, 0.018, 'triangle')
      tone(ctx, 784, now + 0.07, 0.07, 0.016, 'triangle')
      tone(ctx, 988, now + 0.14, 0.08, 0.016, 'sine')
      tone(ctx, 1319, now + 0.24, 0.055, 0.012, 'square')
    } else if (cue === 'reveal') {
      tone(ctx, 660, now, 0.12, 0.028)
      tone(ctx, 990, now + 0.08, 0.14, 0.026)
    } else if (cue === 'rare') {
      tone(ctx, 784, now, 0.12, 0.035)
      tone(ctx, 1175, now + 0.08, 0.14, 0.035)
      tone(ctx, 1568, now + 0.17, 0.22, 0.04)
    } else if (cue === 'buyback') {
      sweep(ctx, 420, 220, now, 0.16, 0.026, 'square')
      tone(ctx, 660, now + 0.12, 0.08, 0.022)
    }
  }, [])
}

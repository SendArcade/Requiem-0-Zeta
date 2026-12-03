'use client'

import Image from 'next/image'

import { StadiumShaderStage } from '@/components/gacha/stadium-shader-stage'

export type MachinePhase =
  | 'idle'
  | 'cranking'
  | 'dropping'
  | 'wobble'
  | 'bursting'
  | 'awaiting'

interface Props {
  phase: MachinePhase
  glow: string
  packImage: string
  packName: string
}

const PHASE_CLASS: Record<MachinePhase, string> = {
  idle: 'anim-jungle-pack-idle',
  cranking: 'anim-jungle-pack-charge',
  dropping: 'anim-jungle-pack-drop',
  wobble: 'anim-jungle-pack-wobble',
  bursting: 'anim-jungle-pack-burst',
  awaiting: 'anim-jungle-pack-awaiting',
}

/**
 * The pack-opening stage is assembled from the dynamic WebGL stadium background
 * and transparent pack master so motion, cropping, and responsive sizing
 * remain independent.
 */
export function GachaMachine({
  phase,
  glow,
  packImage,
  packName,
}: Props) {
  const active = phase !== 'idle'

  return (
    <div className="relative isolate aspect-[16/9] w-full select-none overflow-hidden rounded-xl bg-[#090E0B]">
      {/* WebGL-powered dynamic stadium lighting stage */}
      <StadiumShaderStage
        tintColor={glow}
        phase={phase}
        className="z-0 size-full object-cover"
        priority
      />

      <span
        className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(180deg,rgba(4,8,5,0.06),rgba(4,8,5,0.02)_56%,rgba(4,8,5,0.30))]"
        aria-hidden="true"
      />
      <span
        className={`pointer-events-none absolute left-1/2 top-[48%] z-10 h-[56%] w-[44%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-opacity duration-500 ${
          active ? 'opacity-35' : 'opacity-15'
        }`}
        style={{ background: glow }}
        aria-hidden="true"
      />

      <div className="absolute inset-0 z-20 flex items-center justify-center pb-[3%] pt-[5%]">
        <Image
          src={packImage}
          alt={packName}
          width={1200}
          height={1800}
          priority
          sizes="(max-width: 1024px) 44vw, 300px"
          className={`gacha-stage-pack h-[76%] w-auto object-contain drop-shadow-[0_26px_28px_rgba(0,0,0,0.7)] ${PHASE_CLASS[phase]}`}
          draggable={false}
        />
      </div>

      {phase === 'bursting' && (
        <>
          <span
            className="gacha-burst-flash pointer-events-none absolute left-1/2 top-1/2 z-30 size-32 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ background: glow }}
            aria-hidden="true"
          />
          <span
            className="anim-ring-burst pointer-events-none absolute left-1/2 top-1/2 z-30 size-24 rounded-full"
            style={{ border: `3px solid ${glow}` }}
            aria-hidden="true"
          />
        </>
      )}

      {phase === 'awaiting' && (
        <span
          className="gacha-vrf-pulse pointer-events-none absolute left-1/2 top-1/2 z-30 size-20 rounded-full"
          style={{ borderColor: glow, boxShadow: `0 0 36px ${glow}` }}
          aria-hidden="true"
        >
          <span
            className="gacha-vrf-orbit absolute left-1/2 top-1/2 size-2 rounded-full"
            style={{ background: glow, color: glow }}
          />
        </span>
      )}
    </div>
  )
}

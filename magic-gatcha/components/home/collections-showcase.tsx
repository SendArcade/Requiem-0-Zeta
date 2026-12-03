'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { PackShowcase } from '@/components/home/pack-showcase'
import {
  DEFAULT_PACK_PRESENTATION,
  PACK_PRESENTATIONS,
  type PackPresentation,
} from '@/lib/pack-catalog'

export function CollectionsShowcase() {
  const [selectedPack, setSelectedPack] = useState<PackPresentation>(
    DEFAULT_PACK_PRESENTATION,
  )

  return (
    <div className="mx-auto w-full max-w-7xl px-3 md:px-6">
      <div className="mb-6 flex flex-col items-center gap-2 pt-6 text-center">
        <Link
          href={`/gacha?pack=${encodeURIComponent(selectedPack.id)}`}
          aria-label={`Open ${selectedPack.name}`}
          className="group relative mx-auto flex min-h-[26rem] w-full max-w-7xl overflow-hidden rounded-xl border border-border bg-[#101611] text-left shadow-2xl shadow-black/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background md:aspect-[1230/445] md:min-h-0"
        >
          <Image
            src="/brand/stadium/stadium-composite.webp"
            alt=""
            fill
            priority
            sizes="(max-width: 1280px) 100vw, 1230px"
            className="object-cover"
          />
          <span
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(5,10,7,0.92)_0%,rgba(5,10,7,0.76)_45%,rgba(5,10,7,0.18)_76%,rgba(5,10,7,0.1)_100%)]"
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-[82%] flex-col justify-center p-7 sm:w-[68%] sm:p-9 md:w-[62%] md:p-12 lg:p-16">
            <div>
              <span className="mb-5 inline-flex items-center gap-2 border-l-2 border-[#FFC919] pl-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#F3EFCD]/75">
                Beyoracle × MagicBlock
              </span>
              <h2 className="monke-hero-title max-w-2xl text-balance text-4xl font-bold uppercase leading-[0.95] tracking-[-0.05em] sm:text-5xl">
                Ready to rip?
              </h2>
              <p className="mt-5 max-w-lg text-base leading-7 text-[#F3EFCD]/80 md:text-lg">
                Enter the stadium, rip a pack, and unbox authentic Beyblade X
                tops, starters, and competition-grade parts.
              </p>
            </div>
            <span className="mt-8 inline-flex h-12 w-fit items-center gap-2 rounded-lg bg-[#FFC919] px-6 text-sm font-bold uppercase tracking-[0.08em] text-[#10140E] shadow-lg shadow-black/25 transition group-hover:bg-[#F3EFCD]">
              Open pack <ArrowRight className="size-4" aria-hidden="true" />
            </span>
          </div>
          <div className="pointer-events-none absolute inset-y-0 right-[-17%] flex w-[72%] items-center justify-center opacity-30 sm:right-[-10%] sm:w-[58%] sm:opacity-55 md:right-0 md:w-[46%] md:opacity-100">
            <div className="monke-pack-float relative flex h-full w-full items-center justify-center">
              {PACK_PRESENTATIONS.map((pack) => {
                const selected = pack.id === selectedPack.id
                return (
                  <Image
                    key={pack.id}
                    src={pack.image}
                    alt=""
                    width={1200}
                    height={1800}
                    priority={pack.id === DEFAULT_PACK_PRESENTATION.id}
                    sizes="(max-width: 768px) 58vw, 520px"
                    data-hero-pack={pack.id}
                    data-active={selected}
                    className={[
                      'absolute h-[88%] max-h-none w-auto object-contain drop-shadow-[0_24px_30px_rgba(0,0,0,0.55)] motion-safe:transition-[opacity,transform] motion-safe:duration-500',
                      selected
                        ? 'rotate-[7deg] scale-100 opacity-100 motion-safe:group-hover:rotate-[5deg] motion-safe:group-hover:scale-[1.02]'
                        : 'rotate-[10deg] scale-95 opacity-0',
                    ].join(' ')}
                  />
                )
              })}
            </div>
          </div>
        </Link>
      </div>

      <PackShowcase selectedPack={selectedPack} onSelect={setSelectedPack} />
    </div>
  )
}

'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { HowItWorksDialog } from '@/components/how-it-works-dialog'
import {
  PACK_PRESENTATIONS,
  type PackPresentation,
} from '@/lib/pack-catalog'

function PackCard({
  pack,
  selected,
  onSelect,
}: {
  pack: PackPresentation
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={`Show ${pack.name}`}
      onClick={onSelect}
      className={[
        'group relative min-w-0 overflow-hidden rounded-2xl border text-left shadow-xl shadow-black/20 outline-none motion-safe:transition-[flex,border-color,transform] motion-safe:duration-500 focus-visible:ring-2 focus-visible:ring-[#FFC919] focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        selected
          ? 'flex-[3] border-[#FFC919]/45'
          : 'flex-1 border-border hover:-translate-y-1 hover:border-[#FFC919]/30',
      ].join(' ')}
    >
      <Image
        src="/brand/stadium/stadium-composite.webp"
        alt=""
        fill
        sizes="(max-width: 1024px) 70vw, 360px"
        className="object-cover"
      />
      <span
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(5,10,7,0.08)_0%,rgba(5,10,7,0.35)_58%,rgba(5,10,7,0.9)_100%)]"
        aria-hidden="true"
      />
      <span className="relative flex h-full min-h-72 items-center justify-center p-3 sm:min-h-96 sm:p-5">
        <Image
          src={pack.image}
          alt=""
          width={1200}
          height={1800}
          sizes={selected ? '(max-width: 640px) 48vw, 260px' : '(max-width: 640px) 24vw, 140px'}
          className={[
            'max-h-64 w-auto object-contain drop-shadow-[0_24px_28px_rgba(0,0,0,0.6)] motion-safe:transition-transform motion-safe:duration-500 sm:max-h-80',
            selected
              ? 'scale-100 motion-safe:group-hover:scale-[1.02]'
              : 'scale-90 motion-safe:group-hover:scale-95',
          ].join(' ')}
        />
      </span>
      <span
        className={[
          'absolute inset-x-0 bottom-0 z-10 p-3 text-center font-bold uppercase text-[#F3EFCD] motion-safe:transition-opacity sm:p-4',
          selected
            ? 'text-xs tracking-[0.12em] opacity-100 sm:text-sm'
            : 'text-[9px] tracking-[0.08em] opacity-75 sm:text-[10px]',
        ].join(' ')}
      >
        {pack.name}
      </span>
    </button>
  )
}

export function PackShowcase({
  selectedPack,
  onSelect,
}: {
  selectedPack: PackPresentation
  onSelect: (pack: PackPresentation) => void
}) {
  return (
    <section
      aria-labelledby="pack-showcase-title"
      className="mb-8 grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.45fr)]"
    >
      <div
        className="flex min-w-0 gap-3 sm:gap-4"
        role="group"
        aria-label="Choose a pack"
      >
        {PACK_PRESENTATIONS.map((pack) => (
          <PackCard
            key={pack.id}
            pack={pack}
            selected={pack.id === selectedPack.id}
            onSelect={() => onSelect(pack)}
          />
        ))}
      </div>

      <div className="relative isolate flex min-h-80 overflow-hidden rounded-2xl border border-border bg-[#101611] px-6 py-10 text-[#F3EFCD] shadow-xl shadow-black/20 sm:px-10 lg:min-h-96 lg:px-14">
        <Image
          src="/brand/stadium/stadium-composite.webp"
          alt=""
          fill
          sizes="(max-width: 1024px) 100vw, 760px"
          className="-z-20 scale-125 object-cover object-center blur-sm"
        />
        <span
          className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(7,13,9,0.82)_0%,rgba(7,13,9,0.67)_52%,rgba(7,13,9,0.48)_100%)]"
          aria-hidden="true"
        />

        <div
          className="my-auto max-w-2xl"
          aria-live="polite"
          aria-atomic="true"
        >
          <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-[#F3EFCD]/60">
            Choose your drop
          </p>
          <h2
            id="pack-showcase-title"
            className="text-balance text-4xl font-bold tracking-[-0.045em] text-[#FFC919] sm:text-5xl"
          >
            {selectedPack.name}
          </h2>
          <div className="mt-6 max-w-xl space-y-3 text-pretty text-base leading-7 text-[#F3EFCD]/85 sm:text-lg">
            {selectedPack.description.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={`/gacha?pack=${encodeURIComponent(selectedPack.id)}`}
              aria-label={`Open ${selectedPack.name}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#F3EFCD] px-6 text-xs font-bold uppercase tracking-[0.1em] text-[#10140E] transition hover:bg-[#FFC919] focus-visible:ring-2 focus-visible:ring-[#FFC919] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101611]"
            >
              Open pack <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <HowItWorksDialog
              compactTrigger={false}
              showTriggerIcon={false}
              triggerClassName="inline-flex min-h-11 items-center rounded-lg border border-black bg-black/85 px-6 text-xs font-bold uppercase tracking-[0.1em] text-[#F3EFCD] transition hover:border-[#FFC919]/50 hover:bg-black focus-visible:ring-2 focus-visible:ring-[#FFC919] focus-visible:ring-offset-2 focus-visible:ring-offset-[#101611]"
            />
          </div>
        </div>
      </div>
    </section>
  )
}

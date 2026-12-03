import Image from 'next/image'
import PacksPage from './packs/page'

export default function HomePage() {
  if (process.env.LANDING_PAGE_ONLY !== 'true') {
    return <PacksPage />
  }

  return (
    <main className="relative isolate flex min-h-svh flex-1 items-center justify-center overflow-hidden bg-[#07100b] px-5 py-16 text-[#F3EFCD] md:px-10">
      <Image
        src="/brand/stadium/stadium-composite.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="-z-30 scale-105 object-cover object-center"
      />

      <div
        className="absolute inset-0 -z-20 bg-[linear-gradient(180deg,rgba(7,16,11,0.3)_0%,rgba(7,16,11,0.56)_45%,rgba(7,16,11,0.78)_100%)]"
        aria-hidden="true"
      />
      <div
        className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_center,rgba(12,29,20,0.08)_0%,rgba(7,16,11,0.2)_38%,rgba(7,16,11,0.82)_100%)]"
        aria-hidden="true"
      />

      <section className="mx-auto flex w-full max-w-4xl flex-col items-center text-center">
        <h1 className="max-w-4xl text-balance text-5xl font-bold uppercase leading-[0.9] tracking-[-0.06em] text-[#FFC919] drop-shadow-[0_10px_32px_rgba(0,0,0,0.45)] sm:text-7xl lg:text-[6.75rem]">
          The Machine
          <span className="block text-[#F3EFCD]">Is Restocking.</span>
        </h1>

        <div className="mt-8 max-w-2xl text-pretty text-base leading-7 text-[#F3EFCD]/78 sm:text-lg sm:leading-8">
          <p className="font-medium text-[#F3EFCD]">
            Bladers showed up in force—and you cleared out the stadium.
          </p>
          <p className="mt-2">
            Thanks to overwhelming demand, the gacha machine is being
            replenished. Packs will be back soon—follow our social channels for
            the next drop.
          </p>
        </div>
      </section>

      <div
        className="pointer-events-none absolute bottom-20 left-1/2 w-full -translate-x-1/2 px-5 text-center sm:bottom-4"
      >
        <p className="text-xs font-medium tracking-[0.14em] text-[#F3EFCD]/45">
          Brought to you by Beyoracle × MagicBlock
        </p>
      </div>
    </main>
  )
}

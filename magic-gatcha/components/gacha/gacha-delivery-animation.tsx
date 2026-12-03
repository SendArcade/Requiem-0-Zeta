'use client'

interface Props {
  src: string
  packName: string
  loop?: boolean
}

export function GachaDeliveryAnimation({ src, packName, loop = false }: Props) {
  return (
    <div className="relative isolate aspect-[1179/768] w-full overflow-hidden rounded-xl bg-[#090e0b]">
      <video
        autoPlay
        loop={loop}
        muted
        playsInline
        preload="auto"
        aria-label={`${packName} opening animation`}
        className="absolute inset-0 size-full object-cover"
      >
        <source src={src} type="video/mp4" />
      </video>
      <span
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgba(3,7,4,0.38))]"
        aria-hidden="true"
      />
    </div>
  )
}

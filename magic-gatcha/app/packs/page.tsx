import type { Metadata } from 'next'
import { CollectionsShowcase } from '@/components/home/collections-showcase'

export const metadata: Metadata = {
  title: 'Packs',
}

export default function PacksPage() {
  return (
    <main className="flex-1">
      <CollectionsShowcase />
    </main>
  )
}

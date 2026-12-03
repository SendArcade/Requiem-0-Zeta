import type { Metadata } from 'next'
import { InventoryAdmin } from '@/components/inventory/inventory-admin'
import { SOL_RPC_ENDPOINT } from '@/lib/collections'

export const metadata: Metadata = {
  title: 'Gacha Inventory',
  robots: {
    index: false,
    follow: false,
  },
}

export default function InventoryPage() {
  // Render the route immediately so navbar navigation is never blocked by
  // slow RPC or metadata providers. InventoryAdmin loads the cached snapshot
  // after mount and already provides its own loading and retry states.
  return <InventoryAdmin endpoint={SOL_RPC_ENDPOINT} />
}

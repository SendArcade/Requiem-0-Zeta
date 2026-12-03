import type { Metadata } from 'next'
import { ProfileView } from '@/components/profile/profile-view'

export const metadata: Metadata = {
  title: 'Profile',
  description: 'View Beyblade items held by the connected wallet.',
  robots: {
    index: false,
    follow: false,
  },
}

export default function ProfilePage() {
  return <ProfileView />
}

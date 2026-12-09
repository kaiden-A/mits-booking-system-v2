import { Shell } from '@/components/shell'

export default function UserLayout({ children }: { children: React.ReactNode }) {
  return (
    <Shell title="MITS Booking" subtitle="Sistem Tempahan Ruang">
      {children}
    </Shell>
  )
}
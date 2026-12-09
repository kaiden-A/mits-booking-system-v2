import { Shell } from '@/components/shell'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Shell title="Pentadbiran Sistem" subtitle="Pentadbiran dan Akses" admin>
      {children}
    </Shell>
  )
}
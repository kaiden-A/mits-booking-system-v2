import { Shell } from '@/components/shell'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Shell title="Ruang kerja admin" subtitle="Operasi dan akses" admin>
      {children}
    </Shell>
  )
}
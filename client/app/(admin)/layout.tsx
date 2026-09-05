import { Shell } from '@/components/shell'

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Shell title="Admin workspace" subtitle="Operations and access" admin>
      {children}
    </Shell>
  )
}
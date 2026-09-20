import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { hasAdminRole } from '@/lib/roles'

export default async function Home() {
  const session = await getSession()

  if (session) redirect(hasAdminRole(session.roles) ? '/admin' : '/dashboard')
  redirect('/login')
}
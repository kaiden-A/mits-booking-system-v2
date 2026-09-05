import { NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { ADMIN_ROLES } from '@/lib/auth'

export async function GET() {
  const session = await getSession()

  if (!session) {
    return NextResponse.json({ error: 'Not authenticated.' }, { status: 401 })
  }

  return NextResponse.json({
    user: {
      sub: session.sub,
      name: session.name,
      email: session.email,
      verified: session.email_verified,
      roles: session.roles,
      is_admin: session.roles.some((role) => ADMIN_ROLES.includes(role)),
    },
  })
}
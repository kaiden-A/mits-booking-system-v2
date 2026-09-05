import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { ADMIN_ROLES, getSessionFromRequest } from '@/lib/auth'

const USER_ROUTES = ['/dashboard', '/reserve', '/schedule', '/bookings', '/profile']
const ADMIN_ROUTES = ['/admin']

export async function proxy(request: NextRequest) {
  const session = await getSessionFromRequest(request)
  const { pathname } = request.nextUrl

  const isAdminRoute = ADMIN_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))
  const isUserRoute = USER_ROUTES.includes(pathname)
  const isLoginRoute = pathname === '/login'

  if (isLoginRoute && session) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  if ((isUserRoute || isAdminRoute) && !session) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (isAdminRoute && session) {
    const isAdmin = session.roles.some((role) => ADMIN_ROLES.includes(role))
    if (!isAdmin) {
      return NextResponse.redirect(new URL('/dashboard', request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/dashboard/:path*', '/reserve', '/schedule', '/bookings', '/profile', '/admin/:path*', '/login'],
}
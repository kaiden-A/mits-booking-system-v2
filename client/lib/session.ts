import { cookies } from 'next/headers'

export const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME ?? 'app_session'

export async function hasSessionCookie(): Promise<boolean> {
  const cookieStore = await cookies()
  return Boolean(cookieStore.get(SESSION_COOKIE)?.value)
}

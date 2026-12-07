'use client'

import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

import type { Me } from '@/lib/api'
import { hasAdminRole } from '@/lib/roles'
import { safeNext } from '@/lib/utils'

const errorFromParams = (params: URLSearchParams) => {
  switch (params.get('error')) {
    case 'access_denied':
      return 'Sign in was cancelled or not allowed.'
    case 'invalid_state':
      return 'Sign in failed. Please try again.'
    case 'token_exchange_failed':
      return 'Could not complete sign in. Please try again.'
    case 'invalid_token':
      return 'Sign in verification failed. Please try again.'
    case 'forbidden':
      return 'Your account does not have access to this workspace.'
    case 'inactive':
      return 'This account has been disabled.'
    default:
      return params.get('error') ? 'Sign in failed. Please try again.' : ''
  }
}

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const error = errorFromParams(searchParams)
  const next = safeNext(searchParams.get('next'), '')

  const [checking, setChecking] = useState(true)

  // Reuse an existing session instead of round-tripping through Zitadel.
  useEffect(() => {
    let cancelled = false
    void fetch('/api/me')
      .then(async (res) => {
        if (cancelled) return
        if (res.ok) {
          const me = (await res.json()) as Me
          if (!cancelled) {
            router.replace(next || (hasAdminRole(me.roles) ? '/admin' : '/dashboard'))
            return
          }
        }
        setChecking(false)
      })
      .catch(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [router, next])

  const loginHref = next
    ? `/api/auth/login?next=${encodeURIComponent(next)}`
    : '/api/auth/login'

  return (
    <div className="min-h-dvh grid lg:grid-cols-[1.02fr_0.98fr]">
      <section className="hidden min-h-dvh overflow-hidden bg-forest-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div>
          <div className="flex items-center gap-3">
            <span className="brand-mark">M</span>
            <div>
              <strong className="block text-sm">MITS Booking</strong>
              <span className="block text-[10px] uppercase tracking-[0.18em] text-emerald-200/70">
                Campus workspace
              </span>
            </div>
          </div>
          <div className="mt-28 max-w-lg">
            <p className="eyebrow">A calmer way to book</p>
            <h1 className="mt-3 text-5xl font-extrabold leading-[1.03] tracking-[-0.07em] text-white">
              Make room for the work that matters.
            </h1>
            <p className="mt-6 max-w-md text-sm leading-7 text-emerald-100/70">
              One shared place for MITS teams to find a space, check the schedule, and keep the day
              moving.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-5 text-xs text-emerald-100/60">
          <span>
            <strong className="block text-2xl text-gold-500">9</strong>spaces
          </span>
          <span>
            <strong className="block text-2xl text-gold-500">07:30</strong>first slot
          </span>
          <span>
            <strong className="block text-2xl text-gold-500">15m</strong>flexible blocks
          </span>
        </div>
      </section>
      <main className="flex min-h-dvh items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-12 flex items-center gap-3 lg:hidden">
            <span className="brand-mark">M</span>
            <div>
              <strong className="block text-sm text-forest-950">MITS Booking</strong>
              <span className="block text-[10px] uppercase tracking-[0.18em] text-slate-500">
                Campus workspace
              </span>
            </div>
          </div>
          <p className="eyebrow">Welcome back</p>
          <h1 className="page-heading mt-2">Your spaces, in one place.</h1>
          <p className="page-subtitle">
            Continue with your MITS account to see availability and manage bookings.
          </p>
          {error ? (
            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs font-bold text-amber-900" role="alert">
              {error}
            </p>
          ) : null}
          {checking ? (
            <p className="mt-8 text-xs font-bold text-slate-500">Checking your session…</p>
          ) : (
            <a className="button-primary mt-8 w-full" href={loginHref}>
              <i className="fa-solid fa-arrow-right-to-bracket" aria-hidden="true" />
              Continue with MITS account
            </a>
          )}
          <p className="mt-8 text-center text-xs leading-6 text-slate-500">
            Authentication is handled by Zitadel.
            <br />
            Need help? Contact the school technician.
          </p>
        </div>
      </main>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  )
}

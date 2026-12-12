'use client'

import { Suspense, useEffect, useState } from 'react'
import Image from 'next/image'
import { useRouter, useSearchParams } from 'next/navigation'

import type { Me } from '@/lib/api'
import { hasAdminRole } from '@/lib/roles'
import { safeNext } from '@/lib/utils'

const errorFromParams = (params: URLSearchParams) => {
  switch (params.get('error')) {
    case 'access_denied':
      return 'Log masuk dibatalkan atau tidak dibenarkan.'
    case 'invalid_state':
      return 'Log masuk gagal. Sila cuba lagi.'
    case 'token_exchange_failed':
      return 'Tidak dapat melengkapkan log masuk. Sila cuba lagi.'
    case 'invalid_token':
      return 'Pengesahan log masuk gagal. Sila cuba lagi.'
    case 'forbidden':
      return 'Akaun anda tidak mempunyai akses ke sistem ini.'
    case 'inactive':
      return 'Akaun ini telah dinyahaktifkan.'
    default:
      return params.get('error') ? 'Log masuk gagal. Sila cuba lagi.' : ''
  }
}

function LoginContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const error = errorFromParams(searchParams)
  const next = safeNext(searchParams.get('next'), '')

  const [checking, setChecking] = useState(true)

  // Guna semula sesi sedia ada tanpa melalui Zitadel sekali lagi.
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
          <div className="flex items-start justify-between gap-6">
            <div className="flex items-center gap-3">
              <span className="brand-mark">
                <Image src="/logo.png" alt="" width={512} height={512} sizes="48px" priority />
              </span>
              <div>
                <strong className="block text-sm">MITS Booking</strong>
                <span className="block text-[10px] uppercase tracking-[0.18em] text-forest-100/70">
                  Sistem Tempahan Ruang Kampus
                </span>
              </div>
            </div>
            <span className="login-crest">
              <Image src="/misai-logo.png" alt="Logo MISAI" width={230} height={291} sizes="64px" priority />
            </span>
          </div>
          <div className="mt-28 max-w-lg">
            <p className="hero-eyebrow">Portal Tempahan Ruang</p>
            <h1 className="mt-3 text-5xl font-extrabold leading-[1.03] tracking-[-0.07em] text-white">
              Tempah ruang untuk keperluan pengajaran dan pembelajaran.
            </h1>
            <p className="mt-6 max-w-md text-sm leading-7 text-forest-100/70">
              Satu sistem untuk warga MITS menyemak ketersediaan ruang, membuat tempahan dan mengurus
              jadual.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-4 border-t border-white/10 pt-5 text-xs text-forest-100/60">
          <span>
            <strong className="block text-2xl text-gold-500">9</strong>Ruang
          </span>
          <span>
            <strong className="block text-2xl text-gold-500">07:30</strong>Slot pertama
          </span>
          <span>
            <strong className="block text-2xl text-gold-500">15 min</strong>Slot masa
          </span>
        </div>
      </section>
      <main className="flex min-h-dvh items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="mb-12 flex items-center gap-3 lg:hidden">
            <span className="brand-mark">
              <Image src="/logo.png" alt="" width={512} height={512} sizes="48px" loading="eager" />
            </span>
            <div>
              <strong className="block text-sm text-forest-950">MITS Booking</strong>
              <span className="block text-[10px] uppercase tracking-[0.18em] text-slate-500">
                Sistem Tempahan Ruang Kampus
              </span>
            </div>
          </div>
          <p className="eyebrow">Akaun Pengguna</p>
          <h1 className="page-heading mt-2">Log Masuk ke Sistem Tempahan Ruang</h1>
          <p className="page-subtitle">
            Sila log masuk dengan akaun MITS anda untuk menyemak ketersediaan dan mengurus tempahan.
          </p>
          {error ? (
            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs font-bold text-amber-900" role="alert">
              {error}
            </p>
          ) : null}
          {checking ? (
            <p className="mt-8 text-xs font-bold text-slate-500">Menyemak sesi…</p>
          ) : (
            <a className="button-primary mt-8 w-full" href={loginHref}>
              <i className="fa-solid fa-arrow-right-to-bracket" aria-hidden="true" />
              Log Masuk dengan Akaun MITS
            </a>
          )}
          <p className="mt-8 text-center text-xs leading-6 text-slate-500">
            Pengesahan identiti dikendalikan oleh Zitadel.
            <br />
            Untuk bantuan, sila hubungi juruteknik sekolah.
          </p>
          <div className="mt-8 flex items-center justify-center gap-3 border-t border-slate-200 pt-5 lg:hidden">
            <span className="login-school-crest">
              <Image src="/misai-logo.png" alt="Logo MISAI" width={230} height={291} sizes="34px" />
            </span>
            <span>
              <strong className="block text-[11px] font-extrabold text-forest-950">
                MISAI · Alam Impian Klang
              </strong>
              <span className="block text-[10px] uppercase tracking-[0.14em] text-slate-400">
                Profesionalis Quranik
              </span>
            </span>
          </div>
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

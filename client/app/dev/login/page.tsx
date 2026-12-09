'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'

import { Badge, Icon } from '@/components/ui'
import { roleLabel } from '@/lib/roles'

interface DevUser {
  id: string
  name: string
  email: string
  roles: string[]
  isActive: boolean
}

interface DevOptions {
  enabled: boolean
  database: { host: string; name: string }
  roles: string[]
  users: DevUser[]
}

interface Delivery {
  ok: boolean
  to: string
  originalTo: string
  redirected: boolean
  mocked: boolean
  messageId?: string | null
}

const DEV_HEADERS = {
  'content-type': 'application/json',
  'x-dev-login': '1',
}

export default function DevLoginPage() {
  const router = useRouter()
  const [options, setOptions] = useState<DevOptions | null>(null)
  const [loading, setLoading] = useState(true)
  const [disabled, setDisabled] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [selectedUserId, setSelectedUserId] = useState('')
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])

  const selectedUser = useMemo(
    () => options?.users.find((user) => user.id === selectedUserId) ?? null,
    [options, selectedUserId]
  )

  useEffect(() => {
    let cancelled = false
    void fetch('/api/auth/dev/options')
      .then(async (res) => {
        if (cancelled) return
        if (res.status === 404) {
          setDisabled(true)
          setLoading(false)
          return
        }
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          throw new Error(body?.detail || `Ralat ${res.status}`)
        }
        const data = (await res.json()) as DevOptions
        if (cancelled) return
        setOptions(data)
        const firstActive = data.users.find((user) => user.isActive) ?? data.users[0]
        if (firstActive) {
          setSelectedUserId(firstActive.id)
          setSelectedRoles(firstActive.roles)
        }
        setLoading(false)
      })
      .catch((err: Error) => {
        if (cancelled) return
        setError(err.message)
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const chooseUser = (user: DevUser) => {
    setSelectedUserId(user.id)
    setSelectedRoles(user.roles)
    setNotice('')
  }

  const toggleRole = (role: string) => {
    setSelectedRoles((roles) =>
      roles.includes(role) ? roles.filter((item) => item !== role) : [...roles, role]
    )
  }

  const login = () => {
    if (!selectedUser || selectedRoles.length === 0) return
    setBusy(true)
    setError('')
    void fetch('/api/auth/dev/login', {
      method: 'POST',
      headers: DEV_HEADERS,
      body: JSON.stringify({ userId: selectedUser.id, roles: selectedRoles }),
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body?.detail || `Ralat ${res.status}`)
        router.replace(body.redirectTo || '/dashboard')
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setBusy(false))
  }

  const testEmail = () => {
    if (!selectedUser) return
    setBusy(true)
    setError('')
    setNotice('')
    void fetch('/api/auth/dev/test-email', {
      method: 'POST',
      headers: DEV_HEADERS,
      body: JSON.stringify({ userId: selectedUser.id }),
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body?.detail || `Ralat ${res.status}`)
        const delivery = body as Delivery
        setNotice(
          `${delivery.ok ? 'E-mel dihantar' : 'E-mel gagal'} kepada ${delivery.to}` +
            (delivery.redirected ? ` (asal ${delivery.originalTo})` : '') +
            (delivery.mocked ? ' — mod mock' : '') +
            (delivery.messageId ? ` · ${delivery.messageId}` : '')
        )
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setBusy(false))
  }

  const runReminders = () => {
    setBusy(true)
    setError('')
    setNotice('')
    void fetch('/api/auth/dev/run-reminders', {
      method: 'POST',
      headers: DEV_HEADERS,
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body?.detail || `Ralat ${res.status}`)
        setNotice(
          `Peringatan: ${body.created} dicipta, ${body.sent} dihantar, ${body.skipped} dilangkau.`
        )
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setBusy(false))
  }

  const logout = () => {
    setBusy(true)
    setError('')
    void fetch('/api/auth/dev/logout', {
      method: 'POST',
      headers: DEV_HEADERS,
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          throw new Error(body?.detail || `Ralat ${res.status}`)
        }
        router.replace('/login')
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setBusy(false))
  }

  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-4xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white">
                Dev
              </span>
              <p className="eyebrow">Persekitaran pembangunan</p>
            </div>
            <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.05em] text-forest-950">
              Log Masuk Dev
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Pilih pengguna dan peranan. Sesi ini hanya menggunakan pangkalan data pembangunan.
            </p>
          </div>
          <a className="button-secondary" href="/login">
            <Icon name="fa-arrow-left" /> Kembali
          </a>
        </div>

        {loading ? <p className="text-sm text-slate-500">Memuatkan pilihan dev…</p> : null}

        {disabled ? (
          <div className="card p-6 text-sm text-slate-600">
            Dev login tidak diaktifkan. Tetapkan <code>DEV_LOGIN_ENABLED=true</code> dan{' '}
            <code>DATABASE_URL_DEV</code> dalam <code>server/.env</code>.
          </div>
        ) : null}

        {error ? (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-xs font-bold text-red-800" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-xs font-bold text-emerald-900" role="status">
            {notice}
          </p>
        ) : null}

        {options ? (
          <div className="grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
            <section className="card p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-forest-950">Pengguna Dev</h2>
                <Badge
                  label={`${options.database.host}/${options.database.name}`}
                  tone="gold"
                  icon="fa-database"
                />
              </div>
              <p className="mb-4 rounded-lg bg-amber-50 p-3 text-[11px] leading-5 text-amber-900">
                Data pembangunan sahaja. Pangkalan data pengeluaran tidak digunakan apabila sesi dev aktif.
              </p>
              {options.users.length ? (
                <div className="grid gap-2">
                  {options.users.map((user) => {
                    const selected = user.id === selectedUserId
                    return (
                      <button
                        key={user.id}
                        type="button"
                        disabled={!user.isActive}
                        onClick={() => chooseUser(user)}
                        className={`rounded-xl border p-3 text-left transition ${
                          selected
                            ? 'border-forest-700 bg-forest-50'
                            : 'border-slate-200 bg-white hover:border-forest-300'
                        } ${user.isActive ? '' : 'opacity-50'}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-sm text-forest-950">{user.name}</strong>
                          <span className="text-[10px] font-bold text-slate-400">
                            {user.isActive ? 'Aktif' : 'Tidak Aktif'}
                          </span>
                        </div>
                        <p className="mt-0.5 break-all text-[11px] text-slate-500">{user.email}</p>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {user.roles.map((role) => (
                            <span
                              key={role}
                              className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-forest-700 ring-1 ring-slate-200"
                            >
                              {roleLabel(role)}
                            </span>
                          ))}
                        </div>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  Pangkalan data pembangunan kosong. Jalankan{' '}
                  <code>uv run python -m scripts.seed_dev</code>.
                </p>
              )}
            </section>

            <aside className="card h-fit p-5">
              <h2 className="text-sm font-extrabold text-forest-950">Peranan Sesi</h2>
              <p className="mt-1 text-[11px] leading-5 text-slate-500">
                Pilih satu atau lebih peranan. Peranan akan dikemas kini pada pengguna dev sebelum sesi dicipta.
              </p>
              <div className="mt-4 grid gap-2">
                {options.roles.map((role) => (
                  <label
                    key={role}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-forest-900"
                  >
                    <input
                      type="checkbox"
                      checked={selectedRoles.includes(role)}
                      onChange={() => toggleRole(role)}
                    />
                    {roleLabel(role)}
                  </label>
                ))}
              </div>
              <button
                className="button-primary mt-5 w-full"
                type="button"
                disabled={busy || !selectedUser || selectedRoles.length === 0}
                onClick={login}
              >
                <Icon name="fa-right-to-bracket" /> {busy ? 'Memproses…' : 'Log Masuk Dev'}
              </button>
              <button
                className="button-secondary mt-2 w-full"
                type="button"
                disabled={busy || !selectedUser}
                onClick={testEmail}
              >
                <Icon name="fa-paper-plane" /> Hantar e-mel ujian
              </button>
              <button
                className="button-secondary mt-2 w-full"
                type="button"
                disabled={busy}
                onClick={runReminders}
              >
                <Icon name="fa-bell" /> Jalankan Peringatan
              </button>
              <p className="mt-2 text-center text-[10px] leading-4 text-slate-400">
                Hanya tempahan yang bermula dalam 15 minit akan datang.
              </p>
              <button
                className="button-quiet mt-4 flex w-full justify-center"
                type="button"
                disabled={busy}
                onClick={logout}
              >
                <Icon name="fa-arrow-right-from-bracket" /> Log Keluar
              </button>
            </aside>
          </div>
        ) : null}

        <p className="mt-6 text-center text-[10px] leading-4 text-slate-400">
          Dev login hanya didaftarkan apabila <code>APP_ENV=dev</code> dan{' '}
          <code>DEV_LOGIN_ENABLED=true</code>. Tidak tersedia dalam persekitaran pengeluaran.
        </p>
      </div>
    </main>
  )
}

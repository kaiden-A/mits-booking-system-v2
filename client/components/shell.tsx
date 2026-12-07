'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useMe,
  useNotifications,
} from '@/lib/api'
import { Icon } from '@/components/ui'
import { Modal } from '@/components/modal'
import { useToast } from '@/components/toast'
import { hasAdminRole } from '@/lib/roles'
import { initials } from '@/lib/utils'

interface NavItem {
  key: string
  icon: string
  label: string
  route: string
}

const userNavigation: NavItem[] = [
  { key: 'dashboard', icon: 'fa-house', label: 'Ringkasan', route: '/dashboard' },
  { key: 'reserve', icon: 'fa-calendar-plus', label: 'Tempah ruang', route: '/reserve' },
  { key: 'schedule', icon: 'fa-table-cells-large', label: 'Semak jadual', route: '/schedule' },
  { key: 'bookings', icon: 'fa-clipboard-list', label: 'Tempahan saya', route: '/bookings' },
  { key: 'profile', icon: 'fa-user', label: 'Profil', route: '/profile' },
]

const adminNavigation: NavItem[] = [
  { key: 'admin', icon: 'fa-chart-line', label: 'Ringkasan', route: '/admin' },
  { key: 'admin-bookings', icon: 'fa-calendar-check', label: 'Tempahan', route: '/admin/bookings' },
  { key: 'admin-venues', icon: 'fa-building', label: 'Venue', route: '/admin/venues' },
  { key: 'admin-users', icon: 'fa-users', label: 'Pengguna', route: '/admin/users' },
  { key: 'admin-news', icon: 'fa-newspaper', label: 'Berita', route: '/admin/news' },
  { key: 'admin-inventory', icon: 'fa-boxes-stacked', label: 'Inventori', route: '/admin/inventory' },
]

const mobileMoreItems: NavItem[] = [
  { key: 'profile', icon: 'fa-user', label: 'Profil', route: '/profile' },
  { key: 'admin-news', icon: 'fa-newspaper', label: 'Berita', route: '/admin/news' },
  { key: 'admin-inventory', icon: 'fa-boxes-stacked', label: 'Inventori', route: '/admin/inventory' },
]

function activeKey(pathname: string, admin: boolean): string {
  if (admin) {
    if (pathname === '/admin') return 'admin'
    if (pathname.startsWith('/admin/bookings')) return 'admin-bookings'
    if (pathname.startsWith('/admin/venues')) return 'admin-venues'
    if (pathname.startsWith('/admin/users')) return 'admin-users'
    if (pathname.startsWith('/admin/news')) return 'admin-news'
    if (pathname.startsWith('/admin/inventory')) return 'admin-inventory'
    return 'admin'
  }
  return pathname.replace('/', '') || 'dashboard'
}

function moreItemsFor(admin: boolean, signedInIsAdmin: boolean): NavItem[] {
  if (admin) return mobileMoreItems
  const items: NavItem[] = [{ key: 'profile', icon: 'fa-user', label: 'Profil', route: '/profile' }]
  if (signedInIsAdmin) {
    items.push({ key: 'admin', icon: 'fa-shield-halved', label: 'Ruang kerja admin', route: '/admin' })
  }
  return items
}

function NotificationBell() {
  const { data } = useNotifications()
  const markRead = useMarkNotificationRead()
  const markAllRead = useMarkAllNotificationsRead()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const unread = data?.unread ?? 0
  const items = data?.items ?? []

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [open])

  return (
    <div className="relative" ref={rootRef}>
      <button
        className="icon-button"
        type="button"
        aria-label={`Notifikasi${unread ? ` (${unread} belum dibaca)` : ''}`}
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="fa-bell" />
        {unread > 0 ? (
          <span className="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[9px] font-extrabold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-[var(--shadow-lift)]">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <strong className="text-xs font-extrabold text-forest-950">Notifikasi</strong>
            {unread > 0 ? (
              <button
                className="text-[10px] font-extrabold text-gold-700 hover:underline"
                type="button"
                onClick={() => markAllRead.mutate()}
              >
                Tanda semua sebagai dibaca
              </button>
            ) : null}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length ? (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`block w-full border-b border-slate-50 px-4 py-3 text-left hover:bg-forest-50 ${
                    item.readAt ? '' : 'bg-forest-50/60'
                  }`}
                  onClick={() => {
                    if (!item.readAt) markRead.mutate(item.id)
                  }}
                >
                  <span className="flex items-start gap-2">
                    {!item.readAt ? (
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold-500" />
                    ) : null}
                    <span className="min-w-0">
                      <strong className="block text-xs font-extrabold text-forest-950">{item.title}</strong>
                      <span className="mt-0.5 block text-[11px] leading-4 text-slate-500">{item.message}</span>
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <p className="px-4 py-8 text-center text-xs text-slate-400">Tiada notifikasi baharu.</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function Shell({
  title,
  subtitle,
  admin = false,
  children,
}: {
  title: string
  subtitle: string
  admin?: boolean
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const { data: me } = useMe()
  const { showToast } = useToast()
  const [moreOpen, setMoreOpen] = useState(false)
  const navigation = admin ? adminNavigation : userNavigation
  const active = activeKey(pathname, admin)
  const topSubtitle = admin ? 'Operasi dan akses' : 'Ruang kampus, dipermudah'
  const avatarLabel = me?.name ? initials(me.name) : 'AR'
  const signedInIsAdmin = hasAdminRole(me?.roles)

  // UX only: every /api/admin route still enforces the role server-side.
  useEffect(() => {
    if (admin && me && !signedInIsAdmin) router.replace('/dashboard')
  }, [admin, me, signedInIsAdmin, router])

  const visibleNav =
    navigation.length > 5
      ? [...navigation.slice(0, 4), { key: 'more', icon: 'fa-ellipsis', label: 'Lagi', route: '#' } as NavItem]
      : navigation

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Navigasi utama">
        <div>
          <Link className="sidebar-brand" href={admin ? '/admin' : '/dashboard'}>
            <span className="brand-mark">M</span>
            <span>
              <strong>MITS Booking</strong>
              <span>{admin ? 'Ruang kerja admin' : 'Ruang kerja sekolah'}</span>
            </span>
          </Link>
          <p className="nav-label">{admin ? 'Urus' : 'Ruang kerja'}</p>
          <nav className="nav-list">
            {navigation.map((item) => (
              <Link
                key={item.key}
                className={`nav-item ${active === item.key ? 'active' : ''}`}
                href={item.route}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            ))}
          </nav>
          {!admin && signedInIsAdmin ? (
            <>
              <p className="nav-label mt-8">Urus</p>
              <nav className="nav-list">
                <Link className="nav-item" href="/admin">
                  <Icon name="fa-shield-halved" />
                  <span>Ruang kerja admin</span>
                </Link>
              </nav>
            </>
          ) : null}
          {admin ? (
            <>
              <p className="nav-label mt-8">Ruang kerja</p>
              <nav className="nav-list">
                <Link className="nav-item" href="/dashboard">
                  <Icon name="fa-house" />
                  <span>Ruang kerja tempahan</span>
                </Link>
              </nav>
            </>
          ) : null}
          <p className="nav-label mt-8">Sokongan</p>
          <nav className="nav-list">
            <button
              className="nav-item w-full"
              type="button"
              onClick={() => showToast('Perlu bantuan?', 'Hubungi juruteknik sekolah untuk sokongan akaun atau venue.')}
            >
              <Icon name="fa-circle-question" />
              <span>Pusat bantuan</span>
            </button>
            <a className="nav-item" href="/api/auth/logout">
              <Icon name="fa-arrow-right-from-bracket" />
              <span>Log keluar</span>
            </a>
          </nav>
        </div>
        <p className="sidebar-footer">
          MITS · Alam Impian Klang
          <br />
          <span className="mono">ruang kerja / 2026</span>
        </p>
      </aside>
      <div className="main-wrap">
        <header className="topbar">
          <div className="topbar-title">
            <strong>{title}</strong>
            <span>{subtitle || topSubtitle}</span>
          </div>
          <div className="topbar-actions">
            <NotificationBell />
            <Link className="avatar" href={admin ? '/admin/users' : '/profile'} aria-label="Buka profil">
              {avatarLabel}
            </Link>
          </div>
        </header>
        <main id="main-content" className="page-content">
          {children}
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Navigasi mudah alih">
        {visibleNav.map((item) =>
          item.route === '#' ? (
            <button
              key={item.key}
              type="button"
              className={active === 'more' ? 'active' : ''}
              onClick={() => setMoreOpen(true)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ) : (
            <Link key={item.key} href={item.route} className={active === item.key ? 'active' : ''}>
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </Link>
          )
        )}
      </nav>
      {moreOpen ? (
        <Modal
          title="Alat ruang kerja lain"
          subtitle="Semua yang lain masih satu ketikan jauhnya."
          onClose={() => setMoreOpen(false)}
        >
          <div className="grid gap-2">
            {moreItemsFor(admin, signedInIsAdmin).map((item) => (
              <Link key={item.key} className="nav-item" href={item.route} onClick={() => setMoreOpen(false)}>
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            ))}
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
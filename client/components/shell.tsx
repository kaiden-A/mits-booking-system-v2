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
  { key: 'dashboard', icon: 'fa-house', label: 'Overview', route: '/dashboard' },
  { key: 'reserve', icon: 'fa-calendar-plus', label: 'Reserve a space', route: '/reserve' },
  { key: 'schedule', icon: 'fa-table-cells-large', label: 'Check schedule', route: '/schedule' },
  { key: 'bookings', icon: 'fa-clipboard-list', label: 'My bookings', route: '/bookings' },
  { key: 'profile', icon: 'fa-user', label: 'Profile', route: '/profile' },
]

const adminNavigation: NavItem[] = [
  { key: 'admin', icon: 'fa-chart-line', label: 'Overview', route: '/admin' },
  { key: 'admin-bookings', icon: 'fa-calendar-check', label: 'Bookings', route: '/admin/bookings' },
  { key: 'admin-venues', icon: 'fa-building', label: 'Venues', route: '/admin/venues' },
  { key: 'admin-users', icon: 'fa-users', label: 'Users', route: '/admin/users' },
  { key: 'admin-news', icon: 'fa-newspaper', label: 'News', route: '/admin/news' },
  { key: 'admin-inventory', icon: 'fa-boxes-stacked', label: 'Inventory', route: '/admin/inventory' },
]

const mobileMoreItems: NavItem[] = [
  { key: 'profile', icon: 'fa-user', label: 'Profile', route: '/profile' },
  { key: 'admin-news', icon: 'fa-newspaper', label: 'News', route: '/admin/news' },
  { key: 'admin-inventory', icon: 'fa-boxes-stacked', label: 'Inventory', route: '/admin/inventory' },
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
  const items: NavItem[] = [{ key: 'profile', icon: 'fa-user', label: 'Profile', route: '/profile' }]
  if (signedInIsAdmin) {
    items.push({ key: 'admin', icon: 'fa-shield-halved', label: 'Admin workspace', route: '/admin' })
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
        aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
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
            <strong className="text-xs font-extrabold text-forest-950">Notifications</strong>
            {unread > 0 ? (
              <button
                className="text-[10px] font-extrabold text-gold-700 hover:underline"
                type="button"
                onClick={() => markAllRead.mutate()}
              >
                Mark all as read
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
              <p className="px-4 py-8 text-center text-xs text-slate-400">You are all caught up.</p>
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
  const topSubtitle = admin ? 'Operations and access' : 'Campus spaces, made simple'
  const avatarLabel = me?.name ? initials(me.name) : 'AR'
  const signedInIsAdmin = hasAdminRole(me?.roles)

  // UX only: every /api/admin route still enforces the role server-side.
  useEffect(() => {
    if (admin && me && !signedInIsAdmin) router.replace('/dashboard')
  }, [admin, me, signedInIsAdmin, router])

  const visibleNav =
    navigation.length > 5
      ? [...navigation.slice(0, 4), { key: 'more', icon: 'fa-ellipsis', label: 'More', route: '#' } as NavItem]
      : navigation

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div>
          <Link className="sidebar-brand" href={admin ? '/admin' : '/dashboard'}>
            <span className="brand-mark">M</span>
            <span>
              <strong>MITS Booking</strong>
              <span>{admin ? 'Admin workspace' : 'School workspace'}</span>
            </span>
          </Link>
          <p className="nav-label">{admin ? 'Manage' : 'Workspace'}</p>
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
              <p className="nav-label mt-8">Manage</p>
              <nav className="nav-list">
                <Link className="nav-item" href="/admin">
                  <Icon name="fa-shield-halved" />
                  <span>Admin workspace</span>
                </Link>
              </nav>
            </>
          ) : null}
          {admin ? (
            <>
              <p className="nav-label mt-8">Workspace</p>
              <nav className="nav-list">
                <Link className="nav-item" href="/dashboard">
                  <Icon name="fa-house" />
                  <span>Booking workspace</span>
                </Link>
              </nav>
            </>
          ) : null}
          <p className="nav-label mt-8">Support</p>
          <nav className="nav-list">
            <button
              className="nav-item w-full"
              type="button"
              onClick={() => showToast('Need a hand?', 'Contact the school technician for account or venue support.')}
            >
              <Icon name="fa-circle-question" />
              <span>Help centre</span>
            </button>
            <a className="nav-item" href="/api/auth/logout">
              <Icon name="fa-arrow-right-from-bracket" />
              <span>Sign out</span>
            </a>
          </nav>
        </div>
        <p className="sidebar-footer">
          MITS · Alam Impian Klang
          <br />
          <span className="mono">workspace / 2026</span>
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
            <Link className="avatar" href={admin ? '/admin/users' : '/profile'} aria-label="Open profile">
              {avatarLabel}
            </Link>
          </div>
        </header>
        <main id="main-content" className="page-content">
          {children}
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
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
              <span>{item.label.replace(' a space', '')}</span>
            </Link>
          )
        )}
      </nav>
      {moreOpen ? (
        <Modal
          title="More workspace tools"
          subtitle="Everything else is still one tap away."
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
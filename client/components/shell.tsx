'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useMe } from '@/lib/api'
import { Icon } from '@/components/ui'
import { Modal } from '@/components/modal'
import { useToast } from '@/components/toast'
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
  { key: 'admin-keys', icon: 'fa-key', label: 'Key storage', route: '/admin/keys' },
  { key: 'admin-news', icon: 'fa-newspaper', label: 'News', route: '/admin/news' },
  { key: 'admin-inventory', icon: 'fa-boxes-stacked', label: 'Inventory', route: '/admin/inventory' },
]

const mobileMoreItems: NavItem[] = [
  { key: 'profile', icon: 'fa-user', label: 'Profile', route: '/profile' },
  { key: 'admin-keys', icon: 'fa-key', label: 'Key storage', route: '/admin/keys' },
  { key: 'admin-news', icon: 'fa-newspaper', label: 'News', route: '/admin/news' },
  { key: 'admin-inventory', icon: 'fa-boxes-stacked', label: 'Inventory', route: '/admin/inventory' },
]

function activeKey(pathname: string, admin: boolean): string {
  if (admin) {
    if (pathname === '/admin') return 'admin'
    if (pathname.startsWith('/admin/bookings')) return 'admin-bookings'
    if (pathname.startsWith('/admin/venues')) return 'admin-venues'
    if (pathname.startsWith('/admin/users')) return 'admin-users'
    if (pathname.startsWith('/admin/keys')) return 'admin-keys'
    if (pathname.startsWith('/admin/news')) return 'admin-news'
    if (pathname.startsWith('/admin/inventory')) return 'admin-inventory'
    return 'admin'
  }
  return pathname.replace('/', '') || 'dashboard'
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
  const { data: me } = useMe()
  const { showToast } = useToast()
  const [moreOpen, setMoreOpen] = useState(false)
  const navigation = admin ? adminNavigation : userNavigation
  const active = activeKey(pathname, admin)
  const topSubtitle = admin ? 'Operations and access' : 'Campus spaces, made simple'
  const avatarLabel = me?.name ? initials(me.name) : 'AR'

  const visibleNav = navigation.length > 5 ? [...navigation.slice(0, 4), { key: 'more', icon: 'fa-ellipsis', label: 'More', route: '#' } as NavItem] : navigation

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
            <button
              className="icon-button"
              type="button"
              aria-label="Open notifications"
              onClick={() => showToast('You are all caught up', 'No new booking alerts right now.')}
            >
              <Icon name="fa-bell" />
            </button>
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
            {mobileMoreItems.map((item) => (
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
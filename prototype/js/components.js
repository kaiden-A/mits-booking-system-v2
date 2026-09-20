import { db } from './state.js';

export function esc(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

export function icon(name, classes = '') {
  return `<i class="fa-solid ${name} ${classes}" aria-hidden="true"></i>`;
}

export function formatDate(value, options = { weekday: 'short', day: 'numeric', month: 'short' }) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-GB', options).format(new Date(`${value}T12:00:00`));
}

export function formatLongDate(value) {
  return formatDate(value, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function addMinutes(time, minutes) {
  const [hours, mins] = time.split(':').map(Number);
  const total = hours * 60 + mins + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function timeRange(start, end = addMinutes(start, 30)) {
  return `${start}–${end}`;
}

export function badge(label, tone = 'success', iconName = 'fa-circle-check') {
  return `<span class="badge badge-${tone}">${icon(iconName)}<span>${esc(label)}</span></span>`;
}

export function emptyState(title, text, actionLabel = '', actionRoute = '') {
  return `<div class="empty-state">
    <div>
      ${icon('fa-calendar-xmark')}
      <h3>${esc(title)}</h3>
      <p>${esc(text)}</p>
      ${actionLabel ? `<a class="button-primary mt-4" href="#${actionRoute}" data-action="navigate" data-route="${actionRoute}">${icon('fa-plus')} ${esc(actionLabel)}</a>` : ''}
    </div>
  </div>`;
}

const userNavigation = [
  ['dashboard', 'fa-house', 'Overview', '/dashboard'],
  ['reserve', 'fa-calendar-plus', 'Reserve a space', '/reserve'],
  ['schedule', 'fa-table-cells-large', 'Check schedule', '/schedule'],
  ['bookings', 'fa-clipboard-list', 'My bookings', '/bookings'],
  ['profile', 'fa-user', 'Profile', '/profile']
];

const adminNavigation = [
  ['admin', 'fa-chart-line', 'Overview', '/admin'],
  ['admin-bookings', 'fa-calendar-check', 'Bookings', '/admin/bookings'],
  ['admin-venues', 'fa-building', 'Venues', '/admin/venues'],
  ['admin-users', 'fa-users', 'Users', '/admin/users'],
  ['admin-news', 'fa-newspaper', 'News', '/admin/news'],
  ['admin-inventory', 'fa-boxes-stacked', 'Inventory', '/admin/inventory']
];

function renderNav(items, active) {
  return items.map(([key, iconName, label, route]) => `<a class="nav-item ${active === key ? 'active' : ''}" href="#${route}" data-action="navigate" data-route="${route}">
    ${icon(iconName)}<span>${label}</span>
  </a>`).join('');
}

function renderMobileNav(items, active) {
  const visible = items.length > 5
    ? [...items.slice(0, 4), ['more', 'fa-ellipsis', 'More', '#']]
    : items;
  return visible.map(([key, iconName, label, route]) => `<a class="${active === key ? 'active' : ''}" href="${route === '#' ? '#' : `#${route}`}" data-action="${key === 'more' ? 'mobile-more' : 'navigate'}" data-route="${route}">
    ${icon(iconName)}<span>${label.replace(' a space', '')}</span>
  </a>`).join('');
}

export function shell({ title, active, content, admin = false, user }) {
  const items = admin ? adminNavigation : userNavigation;
  const topTitle = admin ? 'Admin workspace' : 'MITS Booking';
  const topSubtitle = admin ? 'Operations and access' : 'Campus spaces, made simple';
  const initials = user?.initials || 'AR';
  const unread = db.notifications.filter((item) => !item.readAt).length;
  return `<div class="app-shell">
    <aside class="sidebar" aria-label="Primary navigation">
      <div>
        <a class="sidebar-brand" href="#${admin ? '/admin' : '/dashboard'}" data-action="navigate" data-route="${admin ? '/admin' : '/dashboard'}">
          <span class="brand-mark">M</span>
          <span><strong>MITS Booking</strong><span>${admin ? 'Admin workspace' : 'School workspace'}</span></span>
        </a>
        <p class="nav-label">${admin ? 'Manage' : 'Workspace'}</p>
        <nav class="nav-list">${renderNav(items, active)}</nav>
        <p class="nav-label mt-8">Support</p>
        <nav class="nav-list">
          <a class="nav-item" href="#" data-action="help">${icon('fa-circle-question')}<span>Help centre</span></a>
          <a class="nav-item" href="#/login" data-action="logout">${icon('fa-arrow-right-from-bracket')}<span>Sign out</span></a>
        </nav>
      </div>
      <p class="sidebar-footer">MITS · Alam Impian Klang<br><span class="mono">workspace / 2026</span></p>
    </aside>
    <div class="main-wrap">
      <header class="topbar">
        <div class="topbar-title"><strong>${esc(title)}</strong><span>${topSubtitle}</span></div>
        <div class="topbar-actions">
          <div class="notification-wrap" id="notification-root">
            <button class="icon-button" type="button" aria-label="Open notifications" aria-expanded="false" aria-haspopup="true" data-action="notifications">${icon('fa-bell')}<span class="notification-pill" id="notification-pill" ${unread ? '' : 'hidden'}>${unread > 9 ? '9+' : unread}</span></button>
          </div>
          <button class="avatar" type="button" aria-label="Open profile" data-action="navigate" data-route="${admin ? '/admin/users' : '/profile'}">${esc(initials)}</button>
        </div>
      </header>
      <main id="main-content" class="page-content">${content}</main>
    </div>
    <nav class="mobile-nav" aria-label="Mobile navigation">${renderMobileNav(items, active)}</nav>
  </div>`;
}

export function pageIntro(eyebrow, title, subtitle, action = '') {
  return `<div class="flex flex-wrap items-end justify-between gap-4 mb-7">
    <div><p class="eyebrow">${esc(eyebrow)}</p><h1 class="page-heading">${esc(title)}</h1><p class="page-subtitle">${esc(subtitle)}</p></div>
    ${action}
  </div>`;
}

export function statCard(iconName, value, label, tone = '') {
  return `<article class="stat-card ${tone}"><span class="stat-icon">${icon(iconName)}</span><strong>${esc(value)}</strong><span>${esc(label)}</span></article>`;
}

export function bookingCard(booking, venue, canManage = true) {
  const date = formatDate(booking.date);
  return `<article class="booking-card">
    <div class="min-w-0">
      <div class="flex flex-wrap items-center gap-2"><h3>${esc(venue?.name || 'Unknown venue')}</h3>${badge(booking.status === 'history' ? 'Completed' : 'Confirmed', booking.status === 'history' ? 'muted' : 'success', booking.status === 'history' ? 'fa-clock-rotate-left' : 'fa-circle-check')}</div>
      <div class="booking-meta"><span>${icon('fa-calendar-day')}${esc(date)}</span><span>${icon('fa-clock')}${esc(timeRange(booking.startTime, booking.endTime))}</span><span>${icon('fa-location-dot')}${esc(venue?.location || '')}</span></div>
      <p class="mt-3 text-xs text-slate-500">${esc(booking.reason)}</p>
    </div>
    ${canManage && booking.status !== 'history' ? `<button class="button-quiet shrink-0" type="button" aria-label="Manage booking at ${esc(venue?.name || '')}" data-action="booking-menu" data-id="${booking.id}">${icon('fa-ellipsis')}</button>` : ''}
  </article>`;
}

export function slotButton(start, end, status, selected = false, owner = '') {
  const unavailable = ['booked', 'mine', 'past', 'inactive'].includes(status);
  const statusLabel = status === 'booked' ? `Booked${owner ? ` · ${owner}` : ''}` : status === 'mine' ? 'Your booking' : status === 'past' ? 'Past' : status === 'inactive' ? 'Unavailable' : selected ? 'Selected' : 'Available';
  const statusIcon = status === 'booked' ? 'fa-lock' : status === 'mine' ? 'fa-user-check' : status === 'past' ? 'fa-clock' : status === 'inactive' ? 'fa-ban' : selected ? 'fa-check' : 'fa-circle';
  return `<button type="button" class="slot-button ${status} ${selected ? 'selected' : ''}" ${unavailable ? 'disabled' : ''} aria-pressed="${selected}" aria-label="${esc(`${timeRange(start, end)}, ${statusLabel}`)}" data-action="select-slot" data-slot="${start}">
    <span class="slot-time">${esc(timeRange(start, end))}</span><span class="slot-status">${icon(statusIcon)} ${esc(statusLabel)}</span>
  </button>`;
}

export function modalFrame(title, subtitle, body, footer = '') {
  return `<div class="modal-backdrop" data-action="modal-backdrop"><section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
    <div class="modal-header"><div><h2 id="modal-title">${esc(title)}</h2><p>${esc(subtitle)}</p></div><button class="icon-button" type="button" aria-label="Close dialog" data-action="close-modal">${icon('fa-xmark')}</button></div>
    ${body}${footer ? `<div class="flex flex-wrap justify-end gap-2 mt-5 pt-4 border-t border-slate-100">${footer}</div>` : ''}
  </section></div>`;
}

export function notificationPanel() {
  const items = db.notifications;
  const unread = items.filter((item) => !item.readAt).length;
  const list = items.length
    ? items.map((item) => `<button class="notification-item ${item.readAt ? '' : 'unread'}" type="button" data-action="notification-read" data-id="${esc(item.id)}">
        <span class="notification-dot" aria-hidden="true"></span>
        <span class="min-w-0"><strong>${esc(item.title)}</strong><p>${esc(item.message)}</p><span class="notification-time">${icon('fa-clock')} ${esc(formatDate(item.createdAt, { day: 'numeric', month: 'short' }))}${item.readAt ? '' : ' · Unread'}</span></span>
      </button>`).join('')
    : `<div class="notification-empty">${icon('fa-circle-check')}<strong>You are all caught up</strong><p>New booking reminders will appear here.</p></div>`;
  return `<section class="notification-panel" id="notification-panel" aria-label="Notifications">
    <div class="notification-head"><div><strong>Notifications</strong><span>${unread ? `${unread} unread` : 'All caught up'}</span></div>${unread ? `<button class="button-quiet !min-h-8 !px-2.5 !text-[11px]" type="button" data-action="notifications-read-all">${icon('fa-check-double')} Mark all as read</button>` : ''}</div>
    <div class="notification-list">${list}</div>
  </section>`;
}
import Link from 'next/link'
import type { Booking } from '@/lib/api'
import { formatDate, timeRange } from '@/lib/utils'

export function Icon({ name, className = '' }: { name: string; className?: string }) {
  return <i className={`fa-solid ${name} ${className}`} aria-hidden="true" />
}

export function Badge({
  label,
  tone = 'success',
  icon,
}: {
  label: string
  tone?: 'success' | 'gold' | 'danger' | 'muted'
  icon?: string
}) {
  return (
    <span className={`badge badge-${tone}`}>
      {icon ? <Icon name={icon} /> : null}
      <span>{label}</span>
    </span>
  )
}

export function EmptyState({
  title,
  text,
  actionLabel = '',
  actionHref = '',
}: {
  title: string
  text: string
  actionLabel?: string
  actionHref?: string
}) {
  return (
    <div className="empty-state">
      <div>
        <Icon name="fa-calendar-xmark" />
        <h3>{title}</h3>
        <p>{text}</p>
        {actionLabel ? (
          <Link className="button-primary mt-4" href={actionHref}>
            <Icon name="fa-plus" /> {actionLabel}
          </Link>
        ) : null}
      </div>
    </div>
  )
}

export function PageIntro({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow: string
  title: string
  subtitle: string
  action?: React.ReactNode
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="page-heading">{title}</h1>
        <p className="page-subtitle">{subtitle}</p>
      </div>
      {action}
    </div>
  )
}

export function StatCard({
  icon,
  value,
  label,
  tone = '',
}: {
  icon: string
  value: number | string
  label: string
  tone?: string
}) {
  return (
    <article className={`stat-card ${tone}`}>
      <span className="stat-icon">
        <Icon name={icon} />
      </span>
      <strong>{value}</strong>
      <span>{label}</span>
    </article>
  )
}

export function BookingCard({
  booking,
  onManage,
}: {
  booking: Booking
  onManage?: (booking: Booking) => void
}) {
  return (
    <article className="booking-card">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3>{booking.venueName}</h3>
          <Badge
            label={booking.status === 'completed' ? 'Selesai' : 'Disahkan'}
            tone={booking.status === 'completed' ? 'muted' : 'success'}
            icon={booking.status === 'completed' ? 'fa-clock-rotate-left' : 'fa-circle-check'}
          />
        </div>
        <div className="booking-meta">
          <span>
            <Icon name="fa-calendar-day" />
            {formatDate(booking.bookingDate)}
          </span>
          <span>
            <Icon name="fa-clock" />
            {timeRange(booking.startTime, booking.endTime)}
          </span>
          <span>
            <Icon name="fa-location-dot" />
            {booking.venueLocation}
          </span>
        </div>
        <p className="mt-3 text-xs text-slate-500">{booking.reason}</p>
      </div>
      {onManage && booking.status !== 'completed' ? (
        <button
          className="button-quiet shrink-0"
          type="button"
          aria-label={`Urus tempahan di ${booking.venueName}`}
          onClick={() => onManage(booking)}
        >
          <Icon name="fa-ellipsis" />
        </button>
      ) : null}
    </article>
  )
}

export function SlotButton({
  start,
  end,
  status,
  selected = false,
  owner = '',
  onSelect,
}: {
  start: string
  end: string
  status: string
  selected?: boolean
  owner?: string
  onSelect?: (start: string) => void
}) {
  const unavailable = ['booked', 'mine', 'past', 'inactive'].includes(status)
  const statusLabel =
    status === 'booked'
      ? `Ditempah${owner ? ` · ${owner}` : ''}`
      : status === 'mine'
        ? 'Tempahan Anda'
        : status === 'past'
          ? 'Telah Berlalu'
          : status === 'inactive'
            ? 'Tidak tersedia'
            : selected
              ? 'Dipilih'
              : 'Tersedia'
  const statusIcon =
    status === 'booked'
      ? 'fa-lock'
      : status === 'mine'
        ? 'fa-user-check'
        : status === 'past'
          ? 'fa-clock'
          : status === 'inactive'
            ? 'fa-ban'
            : selected
              ? 'fa-check'
              : 'fa-circle'

  return (
    <button
      type="button"
      className={`slot-button ${status} ${selected ? 'selected' : ''}`}
      disabled={unavailable}
      aria-pressed={selected}
      aria-label={`${timeRange(start, end)}, ${statusLabel}`}
      onClick={() => onSelect?.(start)}
    >
      <span className="slot-time">{timeRange(start, end)}</span>
      <span className="slot-status">
        <Icon name={statusIcon} /> {statusLabel}
      </span>
    </button>
  )
}
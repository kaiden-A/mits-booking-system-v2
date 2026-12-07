export const SCHOOL_TZ = 'Asia/Kuala_Lumpur'

export const venueHours = { start: '07:30', end: '23:30' }

export const durationOptions = [
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '1 hour' },
  { value: 75, label: '1h 15m' },
  { value: 90, label: '1h 30m' },
  { value: 120, label: '2 hours' },
]

export function todayMYT(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SCHOOL_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

export function toMinutes(value: string): number {
  const [hours, mins] = value.split(':').map(Number)
  return hours * 60 + mins
}

export function fromMinutes(minutes: number): string {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export function addMinutes(value: string, minutes: number): string {
  return fromMinutes(toMinutes(value) + minutes)
}

export function timeRange(start: string, end: string = addMinutes(start, 30)): string {
  return `${start}–${end}`
}

export function formatDate(value: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }): string {
  if (!value) return ''
  return new Intl.DateTimeFormat('en-GB', options).format(new Date(`${value}T12:00:00`))
}

export function formatLongDate(value: string): string {
  return formatDate(value, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export function initials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
}

// Never push an unvalidated `next` into the router.
export function safeNext(next: string | null | undefined, fallback = '/'): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')
    ? next
    : fallback
}
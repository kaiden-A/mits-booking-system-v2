import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

export interface Venue {
  id: string
  name: string
  location: string
  capacity: number
  active: boolean
}

export type SlotStatus = 'available' | 'booked' | 'mine' | 'past' | 'inactive' | 'beyond'

export interface AvailabilitySlot {
  start: string
  end: string
  status: SlotStatus
  owner: string
}

export interface DaySegment {
  type: 'free' | 'booked'
  start: string
  end: string
  userName: string
  reason: string
  durationMin: number
  isMine: boolean
}

export interface Booking {
  id: string
  venueId: string
  venueName: string
  venueLocation: string
  bookingDate: string
  startTime: string
  endTime: string
  durationMin: number
  reason: string
  status: 'upcoming' | 'completed'
}

export interface AdminBooking extends Booking {
  userId: string
  userName: string
  userEmail: string
}

export interface NotificationItem {
  id: string
  bookingId: string
  type: string
  title: string
  message: string
  scheduledFor: string
  sentAt: string | null
  readAt: string | null
  createdAt: string
}

export interface NotificationsResponse {
  items: NotificationItem[]
  unread: number
}

export interface NewsItem {
  id: string
  title: string
  description: string
  category: string
  createdAt: string
}

export interface CreatedNewsItem extends NewsItem {
  emailedCount: number
}

export interface UserInfo {
  id: string
  name: string
  email: string
  roles: string[]
  isActive: boolean
}

export interface Me {
  id: string
  sub: string
  name: string
  email: string
  roles: string[]
  isActive: boolean
}

export interface CreateBookingInput {
  venueId: string
  date: string
  startTimes: string[]
  durationMin: number
  reason: string
}

export interface CreateBookingResult {
  created: string[]
  conflicts: { start: string; end: string; owner: string }[]
}

export interface MassBookingInput {
  userId: string
  venueId: string
  dateBegin: string
  dateEnd: string
  durationMin: number
  reason: string
}

export interface MassBookingResult {
  createdCount: number
  conflictCount: number
  datesCount: number
}

export interface AdminOverview {
  totalBookings: number
  activeVenues: number
  todayCount: number
  todayBookings: AdminBooking[]
  venues: Venue[]
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...init?.headers,
    },
  })
  if (res.status === 401 && typeof window !== 'undefined') {
    const current = window.location.pathname
    // Full navigation on purpose: reset client state after the session ends.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = `/login?next=${encodeURIComponent(current)}`
  }
  if (!res.ok) {
    let detail = `Permintaan gagal (${res.status}). Sila cuba lagi.`
    try {
      const body = await res.json()
      if (typeof body?.error === 'string') detail = body.error
      else if (typeof body?.detail === 'string') detail = body.detail
      else if (Array.isArray(body?.detail)) detail = body.detail.map((d: { msg?: string }) => d.msg).join('; ')
    } catch {
      /* keep fallback message */
    }
    throw new ApiError(res.status, detail)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

const qs = (params: Record<string, string | number | boolean | undefined>) => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const q = search.toString()
  return q ? `?${q}` : ''
}

export function useCampusToday() {
  return useQuery({
    queryKey: ['campusToday'],
    queryFn: () => request<{ bookings: number; date: string }>('venues/campus/today'),
  })
}

export function useVenues(activeOnly = false) {
  return useQuery({
    queryKey: ['venues', activeOnly],
    queryFn: () => request<Venue[]>(`venues${qs({ activeOnly: activeOnly || undefined })}`),
  })
}

export function useAvailability(venueId: string, date: string, durationMin: number, enabled = true) {
  return useQuery({
    queryKey: ['availability', venueId, date, durationMin],
    queryFn: () =>
      request<AvailabilitySlot[]>(
        `venues/${venueId}/availability${qs({ date, durationMin })}`
      ),
    enabled,
  })
}

export function useDayLane(venueId: string, date: string, enabled = true) {
  return useQuery({
    queryKey: ['dayLane', venueId, date],
    queryFn: () => request<DaySegment[]>(`venues/${venueId}/day${qs({ date })}`),
    enabled,
  })
}

export function useMyBookings() {
  return useQuery({
    queryKey: ['myBookings'],
    queryFn: () => request<Booking[]>('me/bookings'),
  })
}

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => request<Me>('me'),
  })
}

export function useCreateReservations() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateBookingInput) =>
      request<CreateBookingResult>('reservations', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myBookings'] })
      queryClient.invalidateQueries({ queryKey: ['availability'] })
      queryClient.invalidateQueries({ queryKey: ['dayLane'] })
    },
  })
}

export function useCancelReservation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      request<void>(`reservations/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myBookings'] })
      queryClient.invalidateQueries({ queryKey: ['availability'] })
      queryClient.invalidateQueries({ queryKey: ['dayLane'] })
    },
  })
}

export function useNotifications() {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => request<NotificationsResponse>('me/notifications'),
  })
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) =>
      request<{ success: boolean }>(`me/notifications/${id}/read`, { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => request<{ success: boolean }>('me/notifications/read-all', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
}

export function useAdminOverview() {
  return useQuery({
    queryKey: ['adminOverview'],
    queryFn: () => request<AdminOverview>('admin/overview'),
  })
}

export function useAdminBookings(status: string) {
  return useQuery({
    queryKey: ['adminBookings', status],
    queryFn: () => request<AdminBooking[]>(`admin/bookings${qs({ status })}`),
  })
}

export function useAdminUsers() {
  return useQuery({
    queryKey: ['adminUsers'],
    queryFn: () => request<UserInfo[]>('admin/users'),
  })
}

export function useNews() {
  return useQuery({
    queryKey: ['news'],
    queryFn: () => request<NewsItem[]>('admin/news'),
  })
}

export function useMassBooking() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: MassBookingInput) =>
      request<MassBookingResult>('admin/mass-booking', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminBookings'] })
      queryClient.invalidateQueries({ queryKey: ['adminOverview'] })
    },
  })
}

export function useCreateVenue() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; location: string; capacity: number }) =>
      request<Venue>('admin/venues', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['venues'] })
      queryClient.invalidateQueries({ queryKey: ['adminOverview'] })
    },
  })
}

export function useToggleVenue() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { venueId: string; active: boolean }) =>
      request<Venue>(`admin/venues/${input.venueId}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: input.active }),
      }),
    onSuccess: (venue) => {
      // Flip the card immediately from the server's response instead of
      // waiting for the refetch round-trip.
      queryClient.setQueryData<Venue[]>(['venues', false], (current) =>
        current ? current.map((item) => (item.id === venue.id ? venue : item)) : current
      )
    },
    // Refetch on both success and failure: if the request was applied but the
    // response failed, the list must still show the state the server stored.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['venues'] })
      queryClient.invalidateQueries({ queryKey: ['adminOverview'] })
    },
  })
}

export function useToggleUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { userId: string; isActive: boolean }) =>
      request<UserInfo>(`admin/users/${input.userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: input.isActive }),
      }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] })
    },
  })
}

export function useCreateNews() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { title: string; description: string; category: string }) =>
      request<CreatedNewsItem>('admin/news', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['news'] }),
  })
}

export function useDeleteNews() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => request<void>(`admin/news/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['news'] }),
  })
}

export function useCancelAdminBooking() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => request<void>(`admin/bookings/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminBookings'] })
      queryClient.invalidateQueries({ queryKey: ['adminOverview'] })
    },
  })
}
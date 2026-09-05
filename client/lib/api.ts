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
  keyStatus: string | null
  keyHolder: string | null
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

export interface KeyInfo {
  id: string
  venueId: string
  venueName: string
  status: 'available' | 'checked_out'
  holder: string | null
  takenAt: string | null
}

export interface KeyHistoryItem {
  id: string
  venue: string
  holder: string
  takenAt: string
  returnedAt: string
}

export interface KeyStats {
  total: number
  available: number
  checkedOut: number
}

export interface AdminKeys {
  stats: KeyStats
  keys: KeyInfo[]
  history: KeyHistoryItem[]
}

export interface NewsItem {
  id: string
  title: string
  description: string
  category: string
  createdAt: string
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
  keysAvailable: number
  todayCount: number
  todayBookings: AdminBooking[]
  venues: Venue[]
  recentReturns: KeyHistoryItem[]
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/bff/${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...init?.headers,
    },
  })
  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const body = await res.json()
      if (typeof body?.detail === 'string') detail = body.detail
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

export function useAvailability(venueId: string, date: string, durationMin: number) {
  return useQuery({
    queryKey: ['availability', venueId, date, durationMin],
    queryFn: () =>
      request<AvailabilitySlot[]>(
        `venues/${venueId}/availability${qs({ date, durationMin })}`
      ),
  })
}

export function useDayLane(venueId: string, date: string) {
  return useQuery({
    queryKey: ['dayLane', venueId, date],
    queryFn: () => request<DaySegment[]>(`venues/${venueId}/day${qs({ date })}`),
  })
}

export function useMyBookings() {
  return useQuery({
    queryKey: ['myBookings'],
    queryFn: () => request<Booking[]>('me/bookings'),
  })
}

export function useKeys() {
  return useQuery({
    queryKey: ['keys'],
    queryFn: () => request<KeyInfo[]>('keys'),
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

export function useTakeKey() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (venueId: string) =>
      request<{ success: boolean; msg: string }>(`keys/${venueId}/take`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['keys'] })
      queryClient.invalidateQueries({ queryKey: ['venues'] })
    },
  })
}

export function useReturnKey() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (venueId: string) =>
      request<{ success: boolean; msg: string }>(`keys/${venueId}/return`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['keys'] })
      queryClient.invalidateQueries({ queryKey: ['venues'] })
    },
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

export function useAdminKeys() {
  return useQuery({
    queryKey: ['adminKeys'],
    queryFn: () => request<AdminKeys>('admin/keys'),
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
    onSuccess: () => {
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
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminUsers'] })
    },
  })
}

export function useCreateNews() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { title: string; description: string; category: string }) =>
      request<NewsItem>('admin/news', { method: 'POST', body: JSON.stringify(input) }),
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
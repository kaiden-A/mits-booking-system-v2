import { seedData } from './data.js';

export const db = structuredClone(seedData);

export const ui = {
  reserveVenueId: 'venue-001',
  reserveDate: '2026-09-08',
  reserveDuration: 60,
  selectedSlots: [],
  scheduleVenueId: 'venue-001',
  scheduleDate: '2026-09-08',
  bookingFilter: 'upcoming',
  adminBookingFilter: 'all',
  adminVenueFilter: 'all',
  modal: null
};
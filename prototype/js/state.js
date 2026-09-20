import { dayOffset, seedData } from './data.js';

export const db = structuredClone(seedData);

export const ui = {
  reserveVenueId: 'venue-001',
  reserveDate: dayOffset(4),
  reserveDuration: 60,
  selectedSlots: [],
  scheduleVenueId: 'venue-001',
  scheduleDate: dayOffset(4),
  bookingFilter: 'upcoming',
  adminBookingFilter: 'all',
  adminVenueFilter: 'all',
  modal: null
};

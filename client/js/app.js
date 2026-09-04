import { db, ui } from './state.js';
import { timeSlots, today, venueHours, durationOptions } from './data.js';
import { getRoute, navigate } from './router.js';
import {
  addMinutes,
  badge,
  bookingCard,
  emptyState,
  esc,
  formatDate,
  formatLongDate,
  icon,
  modalFrame,
  pageIntro,
  shell,
  slotButton,
  statCard,
  timeRange
} from './components.js';

const adminUser = { ...db.currentUser, name: 'Khalid Mansor', email: 'khalid.m@mits.edu.my', initials: 'KM', role: 'admin' };

function venueById(id) {
  return db.venues.find((venue) => venue.id === id);
}

function userById(id) {
  return db.users.find((user) => user.id === id) || db.currentUser;
}

function toMinutes(time) {
  const [hours, mins] = time.split(':').map(Number);
  return hours * 60 + mins;
}

function fromMinutes(minutes) {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

function overlappingBookings(venueId, date, start, end) {
  return db.reservations.filter((booking) => booking.venueId === venueId && booking.date === date && booking.status === 'confirmed' && overlaps(start, end, booking.startTime, booking.endTime));
}

function getInterval(venueId, date, start, durationMin) {
  const venue = venueById(venueId);
  const end = addMinutes(start, durationMin);
  if (!venue?.active) return { start, end, status: 'inactive', owner: '' };
  if (date < today) return { start, end, status: 'past', owner: '' };
  if (toMinutes(end) > toMinutes(venueHours.end)) return { start, end, status: 'beyond', owner: '' };
  const conflicts = overlappingBookings(venueId, date, start, end);
  if (!conflicts.length) return { start, end, status: 'available', owner: '' };
  if (conflicts.every((booking) => booking.userId === db.currentUser.id)) return { start, end, status: 'mine', owner: db.currentUser.name };
  return { start, end, status: 'booked', owner: conflicts.map((booking) => userById(booking.userId).name).join(', ') };
}

function buildDayLane(venueId, date) {
  const booked = db.reservations
    .filter((booking) => booking.venueId === venueId && booking.date === date && booking.status === 'confirmed')
    .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
  const segments = [];
  let cursor = toMinutes(venueHours.start);
  for (const booking of booked) {
    const start = toMinutes(booking.startTime);
    const end = toMinutes(booking.endTime);
    if (start > cursor) segments.push({ type: 'free', start: cursor, end: start });
    segments.push({ type: 'booked', booking, start, end });
    cursor = Math.max(cursor, end);
  }
  if (cursor < toMinutes(venueHours.end)) segments.push({ type: 'free', start: cursor, end: toMinutes(venueHours.end) });
  return segments;
}

function activeReservations() {
  return db.reservations.filter((booking) => booking.userId === db.currentUser.id && booking.status === 'confirmed');
}

function showToast(title, message, type = 'success') {
  const region = document.querySelector('#toast-region');
  if (!region) return;
  const toast = document.createElement('article');
  toast.className = `toast ${type === 'error' ? 'error' : ''}`;
  toast.innerHTML = `${icon(type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check')}<div><strong>${esc(title)}</strong><p>${esc(message)}</p></div>`;
  region.appendChild(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

function setModal(modal) {
  ui.modal = modal;
  renderModal();
  if (modal) document.querySelector('#modal-root .modal-card button')?.focus();
}

function renderModal() {
  const root = document.querySelector('#modal-root');
  if (!root) return;
  if (!ui.modal) {
    root.innerHTML = '';
    return;
  }

  if (ui.modal.type === 'cancel') {
    const booking = db.reservations.find((item) => item.id === ui.modal.id);
    const venue = venueById(booking?.venueId);
    root.innerHTML = modalFrame(
      'Cancel this booking?',
      'This action cannot be undone in the prototype.',
      `<div class="rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><strong>${esc(venue?.name || 'Venue')}</strong><div class="mt-1 text-xs">${esc(formatLongDate(booking?.date))} · ${esc(timeRange(booking?.startTime, booking?.endTime))}</div></div><p class="mt-4 text-sm text-slate-600">Cancelling early helps another team use the space.</p>`,
      `<button class="button-secondary" type="button" data-action="close-modal">Keep booking</button><button class="button-danger" type="button" data-action="confirm-cancel" data-id="${esc(ui.modal.id)}">${icon('fa-trash-can')} Cancel booking</button>`
    );
    return;
  }

  if (ui.modal.type === 'create-venue') {
    root.innerHTML = modalFrame(
      'Add a venue',
      'Give people enough information to choose the right space.',
      `<form data-form="create-venue" id="create-venue-form" class="grid gap-4"><div><label class="form-label" for="venue-name">Venue name</label><input class="form-control" id="venue-name" name="name" required placeholder="e.g. Library Discussion Room" /></div><div><label class="form-label" for="venue-location">Location</label><input class="form-control" id="venue-location" name="location" required placeholder="Block · Level" /></div><div><label class="form-label" for="venue-capacity">Capacity</label><input class="form-control" id="venue-capacity" name="capacity" type="number" min="1" required placeholder="24" /></div></form>`,
      `<button class="button-secondary" type="button" data-action="close-modal">Cancel</button><button class="button-primary" type="submit" form="create-venue-form">${icon('fa-plus')} Add venue</button>`
    );
    return;
  }

  if (ui.modal.type === 'create-news') {
    root.innerHTML = modalFrame(
      'Publish a notice',
      'Keep the campus informed with a short, useful update.',
      `<form data-form="create-news" id="create-news-form" class="grid gap-4"><div><label class="form-label" for="news-title">Title</label><input class="form-control" id="news-title" name="title" required placeholder="What should people know?" /></div><div><label class="form-label" for="news-category">Category</label><select class="form-control" id="news-category" name="category"><option>Booking</option><option>Facilities</option><option>General</option><option>Event</option></select></div><div><label class="form-label" for="news-description">Description</label><textarea class="form-control" id="news-description" name="description" required placeholder="Add the practical details..."></textarea></div></form>`,
      `<button class="button-secondary" type="button" data-action="close-modal">Cancel</button><button class="button-primary" type="submit" form="create-news-form">${icon('fa-paper-plane')} Publish notice</button>`
    );
    return;
  }

  if (ui.modal.type === 'invite-user') {
    root.innerHTML = modalFrame(
      'Invite a teammate',
      'The person will finish account setup through MITS identity.',
      `<form data-form="invite-user" id="invite-user-form" class="grid gap-4"><div><label class="form-label" for="user-name">Full name</label><input class="form-control" id="user-name" name="name" required placeholder="Full name" /></div><div><label class="form-label" for="user-email">MITS email</label><input class="form-control" id="user-email" name="email" type="email" required placeholder="name@mits.edu.my" /></div><div><label class="form-label" for="user-role">Role</label><select class="form-control" id="user-role" name="role"><option>Teacher</option><option>Staff</option></select></div></form>`,
      `<button class="button-secondary" type="button" data-action="close-modal">Cancel</button><button class="button-primary" type="submit" form="invite-user-form">${icon('fa-paper-plane')} Send invite</button>`
    );
    return;
  }

  if (ui.modal.type === 'mass-booking') {
    const selectedVenueId = ui.modal.venueId || db.venues.find((venue) => venue.active)?.id;
    root.innerHTML = modalFrame(
      'Create a recurring booking',
      'Reserve blocks in a venue across a date range.',
      `<form data-form="mass-booking" id="mass-booking-form" class="grid gap-4"><div><label class="form-label" for="mass-venue">Venue</label><select class="form-control" id="mass-venue" name="venueId">${db.venues.filter((venue) => venue.active).map((venue) => `<option value="${venue.id}" ${venue.id === selectedVenueId ? 'selected' : ''}>${esc(venue.name)}</option>`).join('')}</select></div><div><label class="form-label" for="mass-duration">Duration per block</label><select class="form-control" id="mass-duration" name="duration">${durationOptions.map((option) => `<option value="${option.value}">${option.label}</option>`).join('')}</select></div><div class="grid grid-cols-2 gap-3"><div><label class="form-label" for="mass-start">From</label><input class="form-control" id="mass-start" name="start" type="date" value="2026-09-14" required /></div><div><label class="form-label" for="mass-end">To</label><input class="form-control" id="mass-end" name="end" type="date" value="2026-09-18" required /></div></div><div><label class="form-label" for="mass-reason">Reason</label><input class="form-control" id="mass-reason" name="reason" required placeholder="e.g. Exam week preparation" /></div><p class="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">Existing bookings are kept and reported as conflicts. Blocks that would end after 23:30 are skipped.</p></form>`,
      `<button class="button-secondary" type="button" data-action="close-modal">Cancel</button><button class="button-primary" type="submit" form="mass-booking-form">${icon('fa-calendar-plus')} Create bookings</button>`
    );
    return;
  }

  if (ui.modal.type === 'mobile-more') {
    root.innerHTML = modalFrame('More workspace tools', 'Everything else is still one tap away.', `<div class="grid gap-2"><a class="nav-item active" href="#/profile" data-action="navigate" data-route="/profile">${icon('fa-user')}<span>Profile</span></a><a class="nav-item" href="#/admin/keys" data-action="navigate" data-route="/admin/keys">${icon('fa-key')}<span>Key storage</span></a><a class="nav-item" href="#/admin/news" data-action="navigate" data-route="/admin/news">${icon('fa-newspaper')}<span>News</span></a><a class="nav-item" href="#/admin/inventory" data-action="navigate" data-route="/admin/inventory">${icon('fa-boxes-stacked')}<span>Inventory</span></a></div>`);
  }
}

function renderLogin() {
  return `<div class="min-h-dvh grid lg:grid-cols-[1.02fr_0.98fr]">
    <section class="hidden min-h-dvh overflow-hidden bg-forest-950 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
      <div><div class="flex items-center gap-3"><span class="brand-mark">M</span><div><strong class="block text-sm">MITS Booking</strong><span class="block text-[10px] uppercase tracking-[0.18em] text-emerald-200/70">Campus workspace</span></div></div><div class="mt-28 max-w-lg"><p class="eyebrow">A calmer way to book</p><h1 class="mt-3 text-5xl font-extrabold leading-[1.03] tracking-[-0.07em] text-white">Make room for the work that matters.</h1><p class="mt-6 max-w-md text-sm leading-7 text-emerald-100/70">One shared place for MITS teams to find a space, check the schedule, and keep the day moving.</p></div></div>
      <div class="grid grid-cols-3 gap-4 border-t border-white/10 pt-5 text-xs text-emerald-100/60"><span><strong class="block text-2xl text-gold-500">9</strong>spaces</span><span><strong class="block text-2xl text-gold-500">07:30</strong>first slot</span><span><strong class="block text-2xl text-gold-500">15m</strong>flexible blocks</span></div>
    </section>
    <main class="flex min-h-dvh items-center justify-center p-6 sm:p-10">
      <div class="w-full max-w-md"><div class="mb-12 flex items-center gap-3 lg:hidden"><span class="brand-mark">M</span><div><strong class="block text-sm text-forest-950">MITS Booking</strong><span class="block text-[10px] uppercase tracking-[0.18em] text-slate-500">Campus workspace</span></div></div><p class="eyebrow">Welcome back</p><h1 class="page-heading mt-2">Your spaces, in one place.</h1><p class="page-subtitle">Continue with your MITS account to see availability and manage bookings.</p><button class="button-primary mt-8 w-full" type="button" data-action="continue-login">${icon('fa-arrow-right-to-bracket')} Continue with MITS account</button><div class="my-7 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400"><span class="h-px flex-1 bg-slate-200"></span><span>Prototype access</span><span class="h-px flex-1 bg-slate-200"></span></div><button class="button-secondary w-full" type="button" data-action="preview-admin">${icon('fa-shield-halved')} Preview admin workspace</button><p class="mt-8 text-center text-xs leading-6 text-slate-500">Authentication will be handled by Zitadel in the Next.js implementation.<br />Need help? Contact the school technician.</p></div>
    </main>
  </div>`;
}

function renderDashboard() {
  const bookings = activeReservations().sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  const visibleBookings = bookings.slice(0, 3);
  return pageIntro('Good morning, Aina', 'Your workspace at a glance', 'See your next booking, check what is free, and make a new reservation without digging through menus.') +
    `<section class="hero-card mb-6"><div class="relative z-10 grid gap-7 lg:grid-cols-[1fr_auto] lg:items-end"><div><p class="hero-eyebrow">Ready when you are</p><h2>Find a space for your next session.</h2><p>Choose a venue, a duration, and a start time. We will show only the blocks that genuinely fit.</p><a class="button-primary" href="#/reserve" data-action="navigate" data-route="/reserve">${icon('fa-calendar-plus')} Reserve a space</a></div><div class="hidden min-w-48 rounded-xl border border-white/10 bg-white/10 p-4 backdrop-blur-sm sm:block"><p class="text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-200/60">Next on your calendar</p><p class="mt-3 font-mono text-xl text-gold-500">${bookings[0] ? esc(timeRange(bookings[0].startTime, bookings[0].endTime)) : '—'}</p><p class="mt-1 text-xs text-emerald-100/70">${bookings[0] ? esc(venueById(bookings[0].venueId)?.name) : 'No upcoming bookings'}</p></div></div></section>
    <div class="stat-grid mb-8">${statCard('fa-calendar-check', bookings.length, 'Upcoming bookings')}${statCard('fa-building', db.venues.filter((venue) => venue.active).length, 'Active spaces')}${statCard('fa-key', db.keys.filter((key) => key.status === 'available').length, 'Keys available')}</div>
    <div class="grid gap-7 xl:grid-cols-[1.35fr_0.65fr]"><section><div class="section-heading"><h2>Coming up</h2><a href="#/bookings" data-action="navigate" data-route="/bookings">View all ${icon('fa-arrow-right')}</a></div><div class="grid gap-3">${visibleBookings.length ? visibleBookings.map((booking) => bookingCard(booking, venueById(booking.venueId))).join('') : emptyState('Nothing booked yet', 'Your next reservation will appear here.', 'Reserve a space', '/reserve')}</div></section><aside class="grid gap-4"><div class="card p-5"><div class="section-heading mb-4"><h2>Today at MITS</h2>${badge('Live', 'success', 'fa-signal')}</div><div class="flex items-end justify-between"><div><strong class="block text-3xl tracking-[-0.07em] text-forest-950">${db.reservations.filter((booking) => booking.date === today && booking.status === 'confirmed').length}</strong><span class="text-xs font-bold text-slate-500">active bookings today</span></div><div class="h-16 w-16 rounded-full border-[7px] border-gold-200 border-t-forest-700"></div></div><p class="mt-5 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">A quick view of the campus schedule, updated as bookings change.</p></div><div class="card border-l-4 border-l-gold-500 p-5"><p class="eyebrow">Notice</p><h2 class="mt-2 text-sm font-extrabold text-forest-950">Booking window reminder</h2><p class="mt-2 text-xs leading-5 text-slate-500">Please cancel unused rooms early so other teams can plan around them.</p><a class="text-link mt-3 inline-flex" href="#/schedule" data-action="navigate" data-route="/schedule">Check schedule ${icon('fa-arrow-right')}</a></div></aside></div>`;
}

function renderUserKeyAccess() {
  return `<div class="card p-5"><div class="section-heading mb-4"><h2>Key access</h2><span class="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">Physical keys</span></div><div class="grid gap-2">${db.keys.slice(0, 3).map((key) => { const venue = venueById(key.venueId); const mine = key.status === 'taken' && key.holder === db.currentUser.name; const taken = key.status === 'taken'; return `<div class="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3"><div class="min-w-0"><p class="truncate text-xs font-extrabold text-forest-950">${esc(venue?.name)}</p><p class="mt-1 text-[10px] text-slate-500">${taken ? `With ${esc(key.holder)}` : 'Ready at the office'}</p></div>${taken && !mine ? badge('In use', 'gold', 'fa-lock') : `<button class="button-${mine ? 'secondary' : 'primary'} !min-h-8 !px-2.5 !text-[10px]" type="button" data-action="toggle-user-key" data-id="${key.id}">${icon(mine ? 'fa-arrow-right-from-bracket' : 'fa-key')} ${mine ? 'Return' : 'Take key'}</button>`}</div>`; }).join('')}</div></div>`;
}

function renderReserve() {
  const venue = venueById(ui.reserveVenueId);
  const duration = ui.reserveDuration;
  const intervals = timeSlots.map((start) => getInterval(ui.reserveVenueId, ui.reserveDate, start, duration));
  const available = intervals.filter((record) => record.status === 'available');
  const selected = ui.selectedSlots.filter((start) => available.some((record) => record.start === start));
  const durationChips = durationOptions.map((option) => `<button type="button" class="duration-chip ${ui.reserveDuration === option.value ? 'active' : ''}" data-action="duration" data-duration="${option.value}" aria-pressed="${ui.reserveDuration === option.value}">${option.label}</button>`).join('');
  const groups = [['Morning', available.filter((record) => toMinutes(record.start) < 720)], ['Afternoon', available.filter((record) => toMinutes(record.start) >= 720 && toMinutes(record.start) < 1080)], ['Evening', available.filter((record) => toMinutes(record.start) >= 1080)]];
  const sections = groups.map(([label, rows]) => `<div class="mb-5 last:mb-0"><div class="mb-2 flex items-center justify-between"><h3 class="text-xs font-extrabold uppercase tracking-[0.1em] text-forest-800">${label}</h3><span class="text-[10px] font-bold text-slate-400">${rows.length} start${rows.length === 1 ? '' : 's'} available</span></div><div class="availability-grid">${rows.map((record) => slotButton(record.start, record.end, record.status, selected.includes(record.start), record.owner)).join('')}</div></div>`).join('');
  let gridMarkup;
  if (!venue?.active) gridMarkup = emptyState('Venue is paused', `${venue?.name} is not accepting bookings right now. Ask the school technician if you expected it to be available.`);
  else if (ui.reserveDate < today) gridMarkup = emptyState('Pick a future date', 'Availability only covers today and upcoming days.');
  else if (!available.length) gridMarkup = emptyState('Nothing fits this duration', `No ${duration}-minute block fits around existing bookings on ${formatLongDate(ui.reserveDate)}. Try a shorter duration or another day.`);
  else gridMarkup = sections;
  return pageIntro('New booking', 'Reserve a space', 'Start with the venue and date, then choose how long your session runs. Only start times that fit are shown.') +
    `<div class="grid items-start gap-7 lg:grid-cols-[minmax(0,1.45fr)_minmax(17rem,0.55fr)]"><section class="card p-5 sm:p-7"><form data-form="reserve"><div class="grid gap-4 sm:grid-cols-[1.2fr_0.8fr]"><div><label class="form-label" for="reserve-venue">Venue</label><select class="form-control" id="reserve-venue" data-field="reserve-venue"><option value="">Choose a venue</option>${db.venues.filter((item) => item.active).map((item) => `<option value="${item.id}" ${item.id === ui.reserveVenueId ? 'selected' : ''}>${esc(item.name)} · ${item.capacity} seats</option>`).join('')}</select><p class="mt-1.5 text-[11px] text-slate-500">${esc(venue?.location || 'Select a venue to see its location')}</p></div><div><label class="form-label" for="reserve-date">Date</label><input class="form-control" id="reserve-date" data-field="reserve-date" type="date" min="${today}" value="${ui.reserveDate}" /></div></div><div class="my-7 border-t border-slate-100"></div><div><p class="eyebrow">Session length</p><h2 class="mt-1 text-lg font-extrabold tracking-[-0.04em] text-forest-950">How long is your session?</h2><p class="mt-1 text-xs text-slate-500">Classes are not locked to 30 minutes — pick the length that actually fits your lesson.</p><div class="duration-chips mt-4" role="group" aria-label="Booking duration">${durationChips}</div></div><div class="my-7 border-t border-slate-100"></div><div class="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p class="eyebrow">Start times</p><h2 class="mt-1 text-lg font-extrabold tracking-[-0.04em] text-forest-950">Blocks that fit</h2><p class="mt-1 text-xs text-slate-500">${esc(venue?.name || 'Select a venue')} · ${esc(formatLongDate(ui.reserveDate))} · ${duration} minutes</p></div><button class="button-secondary" type="button" data-action="select-all" ${available.length === 0 ? 'disabled' : ''}>${icon('fa-check-double')} Select all available</button></div><div class="mb-5 flex flex-wrap gap-2 text-[10px] font-bold text-slate-500"><span>${badge('Available', 'muted', 'fa-circle')}</span><span>${badge('Selected', 'gold', 'fa-check')}</span><span class="text-slate-400">Every block shows its full start–end time.</span></div>${gridMarkup}<div class="mt-6"><label class="form-label" for="reserve-reason">Reason for booking</label><textarea class="form-control" id="reserve-reason" name="reason" required placeholder="What will the space be used for?"></textarea></div><div class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5"><p class="text-xs text-slate-500"><strong class="text-forest-800">${selected.length}</strong> block${selected.length === 1 ? '' : 's'} selected</p><button class="button-primary" type="submit" ${selected.length === 0 ? 'disabled' : ''}>${icon('fa-calendar-check')} Reserve ${selected.length} block${selected.length === 1 ? '' : 's'}</button></div></form></section><aside class="summary-card"><p class="eyebrow">Booking summary</p><h3 class="mt-2">Review before you reserve</h3><div class="summary-row mt-3"><span>Venue</span><strong>${esc(venue?.name || 'Not selected')}</strong></div><div class="summary-row"><span>Date</span><strong>${esc(formatDate(ui.reserveDate, { day: 'numeric', month: 'short', year: 'numeric' }))}</strong></div><div class="summary-row"><span>Duration</span><strong>${duration} minutes</strong></div><div class="summary-row"><span>Capacity</span><strong>${venue ? `${venue.capacity} seats` : '—'}</strong></div><div class="pt-3"><span class="text-xs font-bold text-slate-500">Selected blocks</span><div class="summary-slots">${selected.length ? selected.map((start) => `<span class="summary-slot">${esc(timeRange(start, addMinutes(start, duration)))}</span>`).join('') : '<span class="text-xs text-slate-400">Select a block above</span>'}</div></div><div class="mt-5 rounded-lg bg-forest-50 p-3 text-xs leading-5 text-forest-800">${icon('fa-circle-info', 'mr-1')} You can select several blocks in one booking, each with the same duration.</div></aside></div>`;
}

function renderSchedule() {
  const venue = venueById(ui.scheduleVenueId);
  const segments = buildDayLane(ui.scheduleVenueId, ui.scheduleDate);
  const bookedCount = segments.filter((segment) => segment.type === 'booked').length;
  const freeMinutes = segments.filter((segment) => segment.type === 'free').reduce((sum, segment) => sum + (segment.end - segment.start), 0);
  const lane = segments.length ? segments.map((segment) => segment.type === 'free'
    ? `<div class="day-row free"><span class="range">${fromMinutes(segment.start)}–${fromMinutes(segment.end)}</span><span class="day-row-status">${icon('fa-circle')} Free window</span></div>`
    : `<div class="day-row booked"><div class="min-w-0"><span class="range">${fromMinutes(segment.start)}–${fromMinutes(segment.end)}</span><strong class="day-row-title">${esc(userById(segment.booking.userId).name)}</strong><span class="day-row-meta">${esc(segment.booking.reason)} · ${segment.booking.durationMin} minutes</span></div>${segment.booking.userId === db.currentUser.id ? badge('Your booking', 'success', 'fa-user-check') : badge('Booked', 'danger', 'fa-lock')}</div>`).join('')
    : emptyState('No schedule for this day', 'Choose another date or venue to see bookings.');
  return pageIntro('Campus schedule', 'Check availability', 'A day lane of booked blocks and free windows, so you can see exactly what fits before you book.') +
    `<div class="filter-bar mb-7"><div class="filter-field"><label class="form-label" for="schedule-venue">Venue</label><select class="form-control" id="schedule-venue" data-field="schedule-venue">${db.venues.map((item) => `<option value="${item.id}" ${item.id === ui.scheduleVenueId ? 'selected' : ''}>${esc(item.name)}</option>`).join('')}</select></div><div class="filter-field"><label class="form-label" for="schedule-date">Date</label><input class="form-control" id="schedule-date" data-field="schedule-date" type="date" value="${ui.scheduleDate}" /></div><div class="pb-0.5">${badge(venue?.active ? 'Venue active' : 'Venue unavailable', venue?.active ? 'success' : 'danger', venue?.active ? 'fa-circle-check' : 'fa-ban')}</div></div><section class="card p-5 sm:p-7"><div class="mb-7 flex flex-wrap items-start justify-between gap-4"><div><p class="eyebrow">${esc(venue?.location || '')}</p><h2 class="mt-1 text-xl font-extrabold tracking-[-0.05em] text-forest-950">${esc(venue?.name || '')}</h2><p class="mt-1 text-xs text-slate-500">${esc(formatLongDate(ui.scheduleDate))} · ${venue?.capacity || 0} seats · ${bookedCount} booking${bookedCount === 1 ? '' : 's'} · ${Math.round((freeMinutes / 60) * 10) / 10}h free</p></div><div class="flex flex-wrap gap-2">${badge('Free window', 'muted', 'fa-circle')} ${badge('Booked', 'danger', 'fa-lock')} ${badge('Your booking', 'success', 'fa-user-check')}</div></div><div class="day-lane">${lane}</div></section>`;
}

function renderBookings() {
  const all = activeReservations().sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  const bookings = ui.bookingFilter === 'completed' ? db.reservations.filter((booking) => booking.userId === db.currentUser.id && booking.status === 'history') : all;
  return pageIntro('Your activity', 'My bookings', 'Manage upcoming reservations and keep your schedule clean.') +
    `<div class="mb-6 flex flex-wrap gap-2"><button class="${ui.bookingFilter === 'upcoming' ? 'button-primary' : 'button-secondary'}" type="button" data-action="booking-filter" data-filter="upcoming">Upcoming <span class="ml-1 opacity-70">${all.length}</span></button><button class="${ui.bookingFilter === 'completed' ? 'button-primary' : 'button-secondary'}" type="button" data-action="booking-filter" data-filter="completed">Completed</button></div><div class="grid gap-3">${bookings.length ? bookings.map((booking) => bookingCard(booking, venueById(booking.venueId))).join('') : emptyState(ui.bookingFilter === 'completed' ? 'No completed bookings' : 'Your calendar is open', 'Choose a venue and date to create your next reservation.', 'Reserve a space', '/reserve')}</div>`;
}

function renderProfile() {
  return pageIntro('Account', 'Your profile', 'Your MITS identity is managed securely through the school account.') +
    `<div class="grid gap-6 lg:grid-cols-[0.7fr_1.3fr]"><section class="card p-6 text-center"><div class="mx-auto grid h-20 w-20 place-items-center rounded-full border-4 border-gold-200 bg-forest-100 text-2xl font-extrabold text-forest-800">${esc(db.currentUser.initials)}</div><h2 class="mt-4 text-lg font-extrabold tracking-[-0.04em] text-forest-950">${esc(db.currentUser.name)}</h2><p class="mt-1 text-xs text-slate-500">${esc(db.currentUser.email)}</p>${badge('Active MITS account', 'success', 'fa-circle-check')}<button class="button-secondary mt-6 w-full" type="button" data-action="account-settings">${icon('fa-arrow-up-right-from-square')} Manage account security</button></section><section class="card p-6"><p class="eyebrow">Account information</p><div class="mt-5 grid gap-5 sm:grid-cols-2"><div><span class="form-label">Full name</span><p class="text-sm font-bold text-forest-950">${esc(db.currentUser.name)}</p></div><div><span class="form-label">Email address</span><p class="break-all text-sm font-bold text-forest-950">${esc(db.currentUser.email)}</p></div><div><span class="form-label">Access level</span><p class="text-sm font-bold text-forest-950">Standard user</p></div><div><span class="form-label">Member since</span><p class="text-sm font-bold text-forest-950">August 2025</p></div></div><div class="mt-7 rounded-xl bg-forest-50 p-4 text-xs leading-5 text-forest-800">${icon('fa-shield-halved', 'mr-1')} Passwords, multi-factor authentication, and sessions are managed by Zitadel. You will not need to maintain a separate booking password.</div></section></div>`;
}

function renderAdminOverview() {
  const activeBookings = db.reservations.filter((booking) => booking.status === 'confirmed');
  const availableKeys = db.keys.filter((key) => key.status === 'available').length;
  const todayBookings = activeBookings.filter((booking) => booking.date === today);
  return pageIntro('Admin workspace', 'Keep the campus moving', 'A focused view of capacity, bookings, and the small operational details that keep every room ready.', `<a class="button-primary" href="#/admin/inventory" data-action="navigate" data-route="/admin/inventory">${icon('fa-calendar-plus')} Create booking</a>`) +
    `<div class="stat-grid mb-7">${statCard('fa-calendar-check', activeBookings.length, 'Active bookings')}${statCard('fa-building', db.venues.filter((venue) => venue.active).length, 'Active venues', 'admin-stat')}${statCard('fa-key', availableKeys, 'Keys available', 'admin-stat gold')}</div><div class="grid gap-7 xl:grid-cols-[1.3fr_0.7fr]"><section class="card p-5 sm:p-7"><div class="section-heading"><div><p class="eyebrow">Today · ${esc(formatDate(today, { day: 'numeric', month: 'short', year: 'numeric' }))}</p><h2 class="mt-1">Live booking activity</h2></div>${badge(`${todayBookings.length} bookings`, 'gold', 'fa-signal')}</div><div class="grid gap-3">${todayBookings.length ? todayBookings.slice(0, 5).map((booking) => `<div class="key-row"><div><h3>${esc(venueById(booking.venueId)?.name)}</h3><p>${esc(timeRange(booking.startTime, booking.endTime))} · ${esc(userById(booking.userId).name)}</p></div>${badge('Confirmed', 'success', 'fa-circle-check')}</div>`).join('') : emptyState('No bookings today', 'The campus schedule is clear for today.')}</div><a class="text-link mt-5 inline-flex" href="#/admin/bookings" data-action="navigate" data-route="/admin/bookings">Open booking register ${icon('fa-arrow-right')}</a></section><aside class="grid gap-4"><div class="card p-5"><div class="section-heading mb-4"><h2>Venue health</h2><a class="text-link" href="#/admin/venues" data-action="navigate" data-route="/admin/venues">Manage</a></div><div class="grid gap-3">${db.venues.map((venue) => `<div class="flex items-center justify-between gap-3"><div class="min-w-0"><p class="truncate text-xs font-extrabold text-forest-950">${esc(venue.name)}</p><p class="text-[10px] text-slate-500">${venue.capacity} seats</p></div>${badge(venue.active ? 'Active' : 'Paused', venue.active ? 'success' : 'danger', venue.active ? 'fa-circle-check' : 'fa-pause')}</div>`).join('')}</div></div><div class="hero-card !rounded-xl !p-5"><p class="hero-eyebrow">Quick access</p><h2 class="!mt-2 !text-lg">The next decision is usually a venue.</h2><a class="button-primary mt-4" href="#/admin/venues" data-action="navigate" data-route="/admin/venues">Review venues ${icon('fa-arrow-right')}</a></div></aside></div>`;
}

function renderAdminBookings() {
  const filters = { all: 'All bookings', confirmed: 'Active', history: 'Completed' };
  const bookings = db.reservations.filter((booking) => ui.adminBookingFilter === 'all' || booking.status === ui.adminBookingFilter);
  const rows = bookings.map((booking) => `<tr><td><strong>${esc(venueById(booking.venueId)?.name)}</strong><span class="mt-1 block text-[11px] text-slate-500">${esc(venueById(booking.venueId)?.location)}</span></td><td><strong>${esc(userById(booking.userId).name)}</strong><span class="mt-1 block text-[11px] text-slate-500">${esc(userById(booking.userId).email)}</span></td><td>${esc(formatDate(booking.date, { day: 'numeric', month: 'short', year: 'numeric' }))}<span class="mono mt-1 block text-[11px] text-slate-500">${esc(timeRange(booking.startTime, booking.endTime))} · ${booking.durationMin} min</span></td><td>${badge(booking.status === 'history' ? 'Completed' : 'Confirmed', booking.status === 'history' ? 'muted' : 'success', booking.status === 'history' ? 'fa-clock-rotate-left' : 'fa-circle-check')}</td><td>${booking.status === 'confirmed' ? `<button class="button-quiet" type="button" data-action="booking-menu" data-id="${booking.id}">${icon('fa-trash-can')} Cancel</button>` : '<span class="text-xs text-slate-400">Archived</span>'}</td></tr>`).join('');
  return pageIntro('Operations', 'Booking register', 'Search the complete campus record, review ownership, and remove conflicts before they become surprises.', `<button class="button-primary" type="button" data-action="open-modal" data-modal="mass-booking">${icon('fa-calendar-plus')} Bulk booking</button>`) +
    `<div class="mb-5 flex flex-wrap gap-2">${Object.entries(filters).map(([key, label]) => `<button class="${ui.adminBookingFilter === key ? 'button-primary' : 'button-secondary'}" type="button" data-action="admin-booking-filter" data-filter="${key}">${label}</button>`).join('')}</div><div class="table-wrap hidden md:block"><table class="data-table"><thead><tr><th>Venue</th><th>Booked by</th><th>Date & time</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows || '<tr><td colspan="5">No bookings match this view.</td></tr>'}</tbody></table></div><div class="grid gap-3 md:hidden">${bookings.length ? bookings.map((booking) => `<article class="card p-4"><div class="flex items-start justify-between gap-3"><div><h3 class="text-sm font-extrabold text-forest-950">${esc(venueById(booking.venueId)?.name)}</h3><p class="mt-1 text-xs text-slate-500">${esc(userById(booking.userId).name)}</p></div>${badge(booking.status === 'history' ? 'Completed' : 'Confirmed', booking.status === 'history' ? 'muted' : 'success', booking.status === 'history' ? 'fa-clock-rotate-left' : 'fa-circle-check')}</div><div class="booking-meta mt-4"><span>${icon('fa-calendar-day')}${esc(formatDate(booking.date, { day: 'numeric', month: 'short', year: 'numeric' }))}</span><span>${icon('fa-clock')}${esc(timeRange(booking.startTime, booking.endTime))}</span></div>${booking.status === 'confirmed' ? `<button class="button-quiet mt-3" type="button" data-action="booking-menu" data-id="${booking.id}">${icon('fa-trash-can')} Cancel booking</button>` : ''}</article>`).join('') : emptyState('No matching bookings', 'Try another status filter.')}</div>`;
}

function renderAdminVenues() {
  return pageIntro('Facilities', 'Venues', 'Keep every space useful, discoverable, and honest about its current status.', `<button class="button-primary" type="button" data-action="open-modal" data-modal="create-venue">${icon('fa-plus')} Add venue</button>`) +
    `<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">${db.venues.map((venue) => `<article class="card flex flex-col p-5"><div class="flex items-start justify-between gap-3"><span class="grid h-10 w-10 place-items-center rounded-xl bg-forest-50 text-forest-700">${icon('fa-building')}</span>${badge(venue.active ? 'Active' : 'Paused', venue.active ? 'success' : 'danger', venue.active ? 'fa-circle-check' : 'fa-pause')}</div><h2 class="mt-5 text-base font-extrabold tracking-[-0.04em] text-forest-950">${esc(venue.name)}</h2><p class="mt-1 text-xs text-slate-500">${esc(venue.location)}</p><div class="mt-5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4"><div><span class="form-label">Capacity</span><p class="text-sm font-extrabold text-forest-950">${venue.capacity} <span class="text-xs font-medium text-slate-500">seats</span></p></div><div><span class="form-label">Key</span><p class="text-sm font-extrabold text-forest-950">${venue.keyStatus === 'taken' ? 'In use' : 'Ready'}</p></div></div><button class="button-${venue.active ? 'secondary' : 'primary'} mt-5 w-full" type="button" data-action="toggle-venue" data-id="${venue.id}">${icon(venue.active ? 'fa-pause' : 'fa-play')} ${venue.active ? 'Pause venue' : 'Activate venue'}</button></article>`).join('')}</div>`;
}

function renderAdminUsers() {
  return pageIntro('Access', 'People and permissions', 'Invite MITS colleagues and keep access aligned with who is active on campus.', `<button class="button-primary" type="button" data-action="open-modal" data-modal="invite-user">${icon('fa-user-plus')} Invite person</button>`) +
    `<div class="table-wrap hidden md:block"><table class="data-table"><thead><tr><th>Person</th><th>Role</th><th>Status</th><th>Action</th></tr></thead><tbody>${db.users.map((user) => `<tr><td><strong>${esc(user.name)}</strong><span class="mt-1 block text-[11px] text-slate-500">${esc(user.email)}</span></td><td>${badge(user.role, 'gold', 'fa-id-badge')}</td><td>${badge(user.active ? 'Active' : 'Deactivated', user.active ? 'success' : 'danger', user.active ? 'fa-circle-check' : 'fa-ban')}</td><td><button class="button-quiet" type="button" data-action="toggle-user" data-id="${user.id}">${icon(user.active ? 'fa-user-slash' : 'fa-user-check')} ${user.active ? 'Deactivate' : 'Reactivate'}</button></td></tr>`).join('')}</tbody></table></div><div class="grid gap-3 md:hidden">${db.users.map((user) => `<article class="card p-4"><div class="flex items-start justify-between gap-3"><div><h2 class="text-sm font-extrabold text-forest-950">${esc(user.name)}</h2><p class="mt-1 break-all text-xs text-slate-500">${esc(user.email)}</p></div>${badge(user.active ? 'Active' : 'Deactivated', user.active ? 'success' : 'danger', user.active ? 'fa-circle-check' : 'fa-ban')}</div><div class="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">${badge(user.role, 'gold', 'fa-id-badge')}<button class="button-quiet" type="button" data-action="toggle-user" data-id="${user.id}">${icon(user.active ? 'fa-user-slash' : 'fa-user-check')} ${user.active ? 'Deactivate' : 'Reactivate'}</button></div></article>`).join('')}</div>`;
}

function renderAdminKeys() {
  return pageIntro('Access control', 'Key storage', 'See which physical keys are ready, in use, or still waiting to be returned.') +
    `<div class="stat-grid mb-7">${statCard('fa-key', db.keys.length, 'Total keys', 'admin-stat')}${statCard('fa-unlock-keyhole', db.keys.filter((key) => key.status === 'available').length, 'Available now', 'admin-stat gold')}${statCard('fa-lock', db.keys.filter((key) => key.status === 'taken').length, 'Checked out', 'admin-stat danger')}</div><div class="grid gap-7 xl:grid-cols-[1fr_0.85fr]"><section class="card p-5 sm:p-7"><div class="section-heading"><h2>Live key board</h2>${badge('Updates live', 'success', 'fa-signal')}</div><div>${db.keys.map((key) => { const venue = venueById(key.venueId); return `<div class="key-row"><div class="flex min-w-0 items-center gap-3"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg ${key.status === 'taken' ? 'bg-amber-50 text-gold-700' : 'bg-forest-50 text-forest-700'}">${icon(key.status === 'taken' ? 'fa-lock' : 'fa-key')}</span><div class="min-w-0"><h3 class="truncate">${esc(venue?.name)}</h3><p>${key.status === 'taken' ? `With ${esc(key.holder)} · ${esc(key.takenAt)}` : 'Ready at the office'}</p></div></div>${badge(key.status === 'taken' ? 'Checked out' : 'Available', key.status === 'taken' ? 'gold' : 'success', key.status === 'taken' ? 'fa-lock' : 'fa-unlock')}</div>`; }).join('')}</div></section><section class="card p-5 sm:p-7"><div class="section-heading"><h2>Recent returns</h2><button class="button-quiet" type="button" data-action="export-keys">${icon('fa-download')} Export</button></div><div>${db.keyHistory.map((item) => `<div class="key-row"><div><h3>${esc(item.venue)}</h3><p>${esc(item.holder)} · returned ${esc(item.returnedAt)}</p></div>${badge('Returned', 'muted', 'fa-clock-rotate-left')}</div>`).join('')}</div></section></div>`;
}

function renderAdminNews() {
  return pageIntro('Communication', 'Campus notices', 'Publish short updates where people will actually see them before booking.', `<button class="button-primary" type="button" data-action="open-modal" data-modal="create-news">${icon('fa-plus')} Publish notice</button>`) +
    `<div class="grid gap-4 lg:grid-cols-2">${db.news.map((news) => `<article class="card flex flex-col p-5"><div class="flex items-center justify-between gap-3">${badge(news.category, 'gold', 'fa-tag')}<span class="text-[11px] font-bold text-slate-400">${esc(formatDate(news.date, { day: 'numeric', month: 'short', year: 'numeric' }))}</span></div><h2 class="mt-5 text-base font-extrabold tracking-[-0.04em] text-forest-950">${esc(news.title)}</h2><p class="mt-2 flex-1 text-sm leading-6 text-slate-500">${esc(news.description)}</p><button class="button-quiet mt-5 self-start" type="button" data-action="delete-news" data-id="${news.id}">${icon('fa-trash-can')} Delete notice</button></article>`).join('')}</div>`;
}

function renderAdminInventory() {
  return pageIntro('Planning', 'Bulk booking', 'Reserve a full date range for events, exams, or campus-wide activities.', `<button class="button-primary" type="button" data-action="open-modal" data-modal="mass-booking">${icon('fa-calendar-plus')} New date range</button>`) +
    `<div class="card p-5 sm:p-7"><div class="section-heading"><div><p class="eyebrow">Venue readiness</p><h2 class="mt-1">Choose a space to plan around</h2></div><span class="text-xs font-bold text-slate-500">${db.venues.filter((venue) => venue.active).length} active venues</span></div><div class="grid gap-3">${db.venues.filter((venue) => venue.active).map((venue) => `<div class="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-100 p-4"><div class="flex items-center gap-3"><span class="grid h-10 w-10 place-items-center rounded-lg bg-forest-50 text-forest-700">${icon('fa-building')}</span><div><h3 class="text-sm font-extrabold text-forest-950">${esc(venue.name)}</h3><p class="mt-1 text-xs text-slate-500">${esc(venue.location)} · ${venue.capacity} seats</p></div></div><button class="button-secondary" type="button" data-action="open-mass-for-venue" data-id="${venue.id}">${icon('fa-calendar-plus')} Plan dates</button></div>`).join('')}</div></div>`;
}

function renderPage() {
  const route = getRoute();
  const path = route.path;
  if (path === '/login') return renderLogin();

  if (path === '/dashboard') return shell({ title: 'Overview', active: 'dashboard', content: renderDashboard(), user: db.currentUser });
  if (path === '/reserve') return shell({ title: 'Reserve a space', active: 'reserve', content: renderReserve(), user: db.currentUser });
  if (path === '/schedule') return shell({ title: 'Check schedule', active: 'schedule', content: renderSchedule(), user: db.currentUser });
  if (path === '/bookings') return shell({ title: 'My bookings', active: 'bookings', content: renderBookings(), user: db.currentUser });
  if (path === '/profile') return shell({ title: 'Your profile', active: 'profile', content: renderProfile(), user: db.currentUser });

  if (path === '/admin') return shell({ title: 'Overview', active: 'admin', content: renderAdminOverview(), admin: true, user: adminUser });
  if (path === '/admin/bookings') return shell({ title: 'Booking register', active: 'admin-bookings', content: renderAdminBookings(), admin: true, user: adminUser });
  if (path === '/admin/venues') return shell({ title: 'Venues', active: 'admin-venues', content: renderAdminVenues(), admin: true, user: adminUser });
  if (path === '/admin/users') return shell({ title: 'People and permissions', active: 'admin-users', content: renderAdminUsers(), admin: true, user: adminUser });
  if (path === '/admin/keys') return shell({ title: 'Key storage', active: 'admin-keys', content: renderAdminKeys(), admin: true, user: adminUser });
  if (path === '/admin/news') return shell({ title: 'Campus notices', active: 'admin-news', content: renderAdminNews(), admin: true, user: adminUser });
  if (path === '/admin/inventory') return shell({ title: 'Bulk booking', active: 'admin-inventory', content: renderAdminInventory(), admin: true, user: adminUser });

  navigate('/dashboard');
  return '';
}

function render() {
  document.querySelector('#app').innerHTML = renderPage();
  if (getRoute().path === '/dashboard') {
    const aside = document.querySelector('#main-content aside.grid');
    if (aside) {
      const keyCard = document.createElement('div');
      keyCard.innerHTML = renderUserKeyAccess();
      aside.insertBefore(keyCard.firstElementChild, aside.children[1] || null);
    }
  }
  renderModal();
}

function handleClick(event) {
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;

  if (action === 'navigate') {
    event.preventDefault();
    ui.modal = null;
    navigate(target.dataset.route);
    return;
  }

  if (action === 'continue-login') {
    showToast('Signed in', 'Welcome back to your MITS workspace.');
    navigate('/dashboard');
    return;
  }

  if (action === 'preview-admin') {
    navigate('/admin');
    return;
  }

  if (action === 'logout') {
    event.preventDefault();
    showToast('Signed out', 'Your prototype session has ended.');
    navigate('/login');
    return;
  }

  if (action === 'help') {
    showToast('Need a hand?', 'Contact the school technician for account or venue support.');
    return;
  }

  if (action === 'notifications') {
    showToast('You are all caught up', 'No new booking alerts right now.');
    return;
  }

  if (action === 'account-settings') {
    showToast('Zitadel account centre', 'This will open your secure identity settings in the Next.js implementation.');
    return;
  }

  if (action === 'duration') {
    ui.reserveDuration = Number(target.dataset.duration);
    ui.selectedSlots = [];
    render();
    return;
  }

  if (action === 'select-slot') {
    const slot = target.dataset.slot;
    ui.selectedSlots = ui.selectedSlots.includes(slot) ? ui.selectedSlots.filter((item) => item !== slot) : [...ui.selectedSlots, slot].sort();
    render();
    return;
  }

  if (action === 'select-all') {
    ui.selectedSlots = timeSlots.map((start) => getInterval(ui.reserveVenueId, ui.reserveDate, start, ui.reserveDuration)).filter((record) => record.status === 'available').map((record) => record.start);
    render();
    return;
  }

  if (action === 'booking-menu') {
    setModal({ type: 'cancel', id: target.dataset.id });
    return;
  }

  if (action === 'booking-filter') {
    ui.bookingFilter = target.dataset.filter;
    render();
    return;
  }

  if (action === 'admin-booking-filter') {
    ui.adminBookingFilter = target.dataset.filter;
    render();
    return;
  }

  if (action === 'open-modal') {
    setModal({ type: target.dataset.modal });
    return;
  }

  if (action === 'open-mass-for-venue') {
    setModal({ type: 'mass-booking', venueId: target.dataset.id });
    return;
  }

  if (action === 'close-modal' || action === 'modal-backdrop' && event.target === target) {
    setModal(null);
    return;
  }

  if (action === 'confirm-cancel') {
    const index = db.reservations.findIndex((booking) => booking.id === target.dataset.id);
    if (index >= 0) db.reservations.splice(index, 1);
    setModal(null);
    showToast('Booking cancelled', 'The time is available for another team.');
    render();
    return;
  }

  if (action === 'toggle-venue') {
    const venue = venueById(target.dataset.id);
    if (venue) venue.active = !venue.active;
    showToast(venue?.active ? 'Venue activated' : 'Venue paused', `${venue?.name} is now ${venue?.active ? 'available for booking' : 'hidden from new bookings'}.`);
    render();
    return;
  }

  if (action === 'toggle-user-key') {
    const key = db.keys.find((item) => item.id === target.dataset.id);
    const venue = venueById(key?.venueId);
    if (!key) return;
    if (key.status === 'available') {
      key.status = 'taken';
      key.holder = db.currentUser.name;
      key.takenAt = `${today} 09:00`;
      showToast('Key checked out', `${venue?.name} key is now assigned to you.`);
    } else if (key.holder === db.currentUser.name) {
      key.status = 'available';
      db.keyHistory.unshift({ id: `key-history-${Date.now()}`, venue: venue?.name, holder: db.currentUser.name, takenAt: key.takenAt, returnedAt: `${today} 12:00` });
      key.holder = null;
      key.takenAt = null;
      showToast('Key returned', `${venue?.name} key is available again.`);
    } else {
      showToast('Key is in use', `${key.holder} has not returned this key yet.`, 'error');
      return;
    }
    render();
    return;
  }

  if (action === 'toggle-user') {
    const user = userById(target.dataset.id);
    if (user && user.id !== db.currentUser.id) user.active = !user.active;
    showToast(user?.active ? 'Access restored' : 'Access deactivated', `${user?.name} is now ${user?.active ? 'active' : 'inactive'}.`);
    render();
    return;
  }

  if (action === 'delete-news') {
    const index = db.news.findIndex((news) => news.id === target.dataset.id);
    if (index >= 0) db.news.splice(index, 1);
    showToast('Notice deleted', 'The notice is no longer visible to users.');
    render();
    return;
  }

  if (action === 'export-keys') {
    const csv = ['Venue,Holder,Taken at,Returned at', ...db.keyHistory.map((item) => `"${item.venue}","${item.holder}","${item.takenAt}","${item.returnedAt}"`)].join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    link.download = 'mits-key-history.csv';
    link.click();
    URL.revokeObjectURL(link.href);
    showToast('Export ready', 'Key history downloaded as a CSV file.');
    return;
  }

  if (action === 'mobile-more') {
    setModal({ type: 'mobile-more' });
  }
}

function handleChange(event) {
  const field = event.target.dataset.field;
  if (!field) return;
  if (field === 'reserve-venue') {
    ui.reserveVenueId = event.target.value;
    ui.selectedSlots = [];
    render();
  }
  if (field === 'reserve-date') {
    ui.reserveDate = event.target.value;
    ui.selectedSlots = [];
    render();
  }
  if (field === 'schedule-venue') {
    ui.scheduleVenueId = event.target.value;
    render();
  }
  if (field === 'schedule-date') {
    ui.scheduleDate = event.target.value;
    render();
  }
}

function handleReserveSubmit(form) {
  const reason = new FormData(form).get('reason')?.toString().trim();
  if (!reason) {
    showToast('Add a reason', 'Tell your team what this space is needed for.', 'error');
    return;
  }
  const duration = ui.reserveDuration;
  const conflicts = ui.selectedSlots.filter((start) => overlappingBookings(ui.reserveVenueId, ui.reserveDate, start, addMinutes(start, duration)).length > 0);
  if (conflicts.length) {
    showToast('Time just became unavailable', `${conflicts.map((start) => timeRange(start, addMinutes(start, duration))).join(', ')} is already booked. Choose another start time.`, 'error');
    ui.selectedSlots = ui.selectedSlots.filter((start) => !conflicts.includes(start));
    render();
    return;
  }
  const createdCount = ui.selectedSlots.length;
  ui.selectedSlots.forEach((start, index) => db.reservations.push({ id: `booking-new-${Date.now()}-${index}`, venueId: ui.reserveVenueId, userId: db.currentUser.id, date: ui.reserveDate, startTime: start, endTime: addMinutes(start, duration), durationMin: duration, reason, status: 'confirmed' }));
  ui.selectedSlots = [];
  showToast('Booking confirmed', `${createdCount} block${createdCount === 1 ? '' : 's'} added to your calendar.`);
  navigate('/bookings');
}

function handleSubmit(event) {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  const formType = form.dataset.form;
  if (formType === 'reserve') {
    handleReserveSubmit(form);
    return;
  }
  const values = Object.fromEntries(new FormData(form).entries());

  if (formType === 'create-venue') {
    const venue = { id: `venue-${Date.now()}`, name: values.name, location: values.location, capacity: Number(values.capacity), active: true, keyStatus: 'available' };
    db.venues.push(venue);
    db.keys.push({ id: `key-${Date.now()}`, venueId: venue.id, status: 'available', holder: null, takenAt: null });
    setModal(null);
    showToast('Venue added', `${venue.name} is ready for bookings.`);
    render();
    return;
  }

  if (formType === 'create-news') {
    db.news.unshift({ id: `news-${Date.now()}`, title: values.title, category: values.category, description: values.description, date: today });
    setModal(null);
    showToast('Notice published', 'The update is now visible in the campus workspace.');
    render();
    return;
  }

  if (formType === 'invite-user') {
    db.users.push({ id: `user-${Date.now()}`, name: values.name, email: values.email, role: values.role, active: true });
    setModal(null);
    showToast('Invite sent', `${values.name} will finish setup through MITS identity.`);
    render();
    return;
  }

  if (formType === 'mass-booking') {
    const start = new Date(`${values.start}T12:00:00`);
    const end = new Date(`${values.end}T12:00:00`);
    if (end < start) {
      showToast('Check the date range', 'The end date must be after the start date.', 'error');
      return;
    }
    const duration = Number(values.duration) || 60;
    const maxEnd = toMinutes(venueHours.end);
    let created = 0;
    let cursor = new Date(start);
    while (cursor <= end) {
      const date = cursor.toISOString().slice(0, 10);
      timeSlots.forEach((slotStart) => {
        const slotEnd = addMinutes(slotStart, duration);
        if (toMinutes(slotEnd) > maxEnd) return;
        const conflict = db.reservations.some((booking) => booking.venueId === values.venueId && booking.date === date && booking.status === 'confirmed' && overlaps(slotStart, slotEnd, booking.startTime, booking.endTime));
        if (!conflict) {
          db.reservations.push({ id: `booking-bulk-${Date.now()}-${created}`, venueId: values.venueId, userId: 'user-022', date, startTime: slotStart, endTime: slotEnd, durationMin: duration, reason: values.reason, status: 'confirmed' });
          created += 1;
        }
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    setModal(null);
    showToast('Date range created', `${created} ${duration}-minute blocks were added to the booking register.`);
    render();
  }
}

document.addEventListener('click', handleClick);
document.addEventListener('change', handleChange);
document.addEventListener('submit', handleSubmit);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && ui.modal) setModal(null);
});
window.addEventListener('hashchange', render);

if (!window.location.hash) window.location.hash = '/dashboard';
render();
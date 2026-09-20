const MYT_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kuala_Lumpur',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

function shiftDate(iso, days) {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

const realToday = MYT_DATE.format(new Date());
const realWeekday = new Date(`${realToday}T12:00:00Z`).getUTCDay();
const anchorShift = realWeekday === 6 ? 2 : realWeekday === 0 ? 1 : 0;

export const today = shiftDate(realToday, anchorShift);

export function dayOffset(days) {
  return shiftDate(today, days);
}

export const venueHours = { start: '07:30', end: '23:30' };

export const durationOptions = [
  { value: 30, label: '30 min' },
  { value: 45, label: '45 min' },
  { value: 60, label: '1 hour' },
  { value: 75, label: '1h 15m' },
  { value: 90, label: '1h 30m' },
  { value: 120, label: '2 hours' }
];

function generateStartTimes() {
  const starts = [];
  let hours = Number(venueHours.start.slice(0, 2));
  let minutes = Number(venueHours.start.slice(3, 5));
  const endTotal = Number(venueHours.end.slice(0, 2)) * 60 + Number(venueHours.end.slice(3, 5));
  while (hours * 60 + minutes <= endTotal) {
    starts.push(`${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`);
    minutes += 15;
    if (minutes >= 60) {
      minutes -= 60;
      hours += 1;
    }
  }
  return starts;
}

export const timeSlots = generateStartTimes();

export const seedData = {
  currentUser: {
    id: 'user-001',
    name: 'Aina Rahman',
    email: 'aina.rahman@mits.edu.my',
    initials: 'AR',
    role: 'user'
  },
  venues: [
    { id: 'venue-001', name: 'Dewan Al-Farabi', location: 'Block A · Level 1', capacity: 180, active: true },
    { id: 'venue-002', name: 'Makmal Komputer', location: 'Block B · Level 2', capacity: 36, active: true },
    { id: 'venue-003', name: 'Bilik Seminar 1', location: 'Block A · Level 2', capacity: 24, active: true },
    { id: 'venue-004', name: 'Bilik Seminar 2', location: 'Block A · Level 2', capacity: 24, active: true },
    { id: 'venue-005', name: 'Makmal Sains', location: 'Block B · Level 1', capacity: 32, active: true },
    { id: 'venue-006', name: 'Bilik Kuliah Al-Ghazali', location: 'Block C · Level 1', capacity: 40, active: true },
    { id: 'venue-007', name: 'Perpustakaan', location: 'Block C · Level 2', capacity: 50, active: true },
    { id: 'venue-008', name: 'Surau Utama', location: 'Blok D', capacity: 120, active: true },
    { id: 'venue-009', name: 'Studio Kreatif', location: 'Block C · Level 1', capacity: 20, active: false }
  ],
  reservations: [
    { id: 'booking-h01', venueId: 'venue-004', userId: 'user-018', date: dayOffset(-1), startTime: '15:00', endTime: '16:00', durationMin: 60, reason: 'Student leadership session', status: 'history' },
    { id: 'booking-h02', venueId: 'venue-001', userId: 'user-022', date: dayOffset(-1), startTime: '09:00', endTime: '11:00', durationMin: 120, reason: 'Graduation rehearsal', status: 'history' },
    { id: 'booking-h03', venueId: 'venue-002', userId: 'user-015', date: dayOffset(-2), startTime: '10:00', endTime: '11:30', durationMin: 90, reason: 'ICT assessment', status: 'history' },
    { id: 'booking-h04', venueId: 'venue-003', userId: 'user-001', date: dayOffset(-2), startTime: '14:30', endTime: '15:30', durationMin: 60, reason: 'Parent-teacher coordination', status: 'history' },
    { id: 'booking-h05', venueId: 'venue-005', userId: 'user-014', date: dayOffset(-3), startTime: '09:30', endTime: '11:00', durationMin: 90, reason: 'Lab safety briefing', status: 'history' },
    { id: 'booking-h06', venueId: 'venue-007', userId: 'user-024', date: dayOffset(-4), startTime: '10:00', endTime: '12:00', durationMin: 120, reason: 'New intake registration', status: 'history' },
    { id: 'booking-h07', venueId: 'venue-006', userId: 'user-016', date: dayOffset(-4), startTime: '14:00', endTime: '15:00', durationMin: 60, reason: 'Tahfiz placement test', status: 'history' },

    { id: 'booking-101', venueId: 'venue-001', userId: 'user-002', date: dayOffset(0), startTime: '07:30', endTime: '08:30', durationMin: 60, reason: 'Morning assembly & tazkirah', status: 'confirmed' },
    { id: 'booking-102', venueId: 'venue-007', userId: 'user-003', date: dayOffset(0), startTime: '08:00', endTime: '10:00', durationMin: 120, reason: 'Reading programme', status: 'confirmed' },
    { id: 'booking-103', venueId: 'venue-002', userId: 'user-015', date: dayOffset(0), startTime: '08:45', endTime: '10:15', durationMin: 90, reason: 'ICT Form 2 practical class', status: 'confirmed' },
    { id: 'booking-104', venueId: 'venue-003', userId: 'user-018', date: dayOffset(0), startTime: '09:00', endTime: '10:30', durationMin: 90, reason: 'Staff jadual meeting', status: 'confirmed' },
    { id: 'booking-105', venueId: 'venue-005', userId: 'user-014', date: dayOffset(0), startTime: '10:30', endTime: '12:00', durationMin: 90, reason: 'Chemistry practical', status: 'confirmed' },
    { id: 'booking-106', venueId: 'venue-001', userId: 'user-016', date: dayOffset(0), startTime: '15:00', endTime: '16:15', durationMin: 75, reason: 'Tahfiz revision programme', status: 'confirmed' },
    { id: 'booking-107', venueId: 'venue-006', userId: 'user-002', date: dayOffset(0), startTime: '16:30', endTime: '18:00', durationMin: 90, reason: 'Surah revision class', status: 'confirmed' },

    { id: 'booking-111', venueId: 'venue-001', userId: 'user-022', date: dayOffset(1), startTime: '08:00', endTime: '10:00', durationMin: 120, reason: 'Jawatankuasa meeting', status: 'confirmed' },
    { id: 'booking-112', venueId: 'venue-002', userId: 'user-015', date: dayOffset(1), startTime: '10:15', endTime: '11:45', durationMin: 90, reason: 'ICT Form 1 practical class', status: 'confirmed' },
    { id: 'booking-113', venueId: 'venue-004', userId: 'user-018', date: dayOffset(1), startTime: '14:00', endTime: '15:30', durationMin: 90, reason: 'Exam planning committee', status: 'confirmed' },

    { id: 'booking-121', venueId: 'venue-003', userId: 'user-016', date: dayOffset(2), startTime: '09:00', endTime: '11:00', durationMin: 120, reason: 'Hafazan assessment preparation', status: 'confirmed' },

    { id: 'booking-131', venueId: 'venue-001', userId: 'user-002', date: dayOffset(3), startTime: '07:30', endTime: '08:30', durationMin: 60, reason: 'Morning assembly & tazkirah', status: 'confirmed' },
    { id: 'booking-132', venueId: 'venue-002', userId: 'user-015', date: dayOffset(3), startTime: '09:00', endTime: '10:30', durationMin: 90, reason: 'ICT Form 3 practical class', status: 'confirmed' },
    { id: 'booking-133', venueId: 'venue-007', userId: 'user-024', date: dayOffset(3), startTime: '10:00', endTime: '12:00', durationMin: 120, reason: 'Library orientation week', status: 'confirmed' },
    { id: 'booking-134', venueId: 'venue-005', userId: 'user-014', date: dayOffset(3), startTime: '11:00', endTime: '12:30', durationMin: 90, reason: 'Physics practical', status: 'confirmed' },
    { id: 'booking-135', venueId: 'venue-004', userId: 'user-003', date: dayOffset(3), startTime: '09:30', endTime: '11:00', durationMin: 90, reason: 'English department meeting', status: 'confirmed' },
    { id: 'booking-136', venueId: 'venue-006', userId: 'user-018', date: dayOffset(3), startTime: '14:00', endTime: '15:00', durationMin: 60, reason: 'Tahfiz class 5B', status: 'confirmed' },
    { id: 'booking-137', venueId: 'venue-001', userId: 'user-022', date: dayOffset(3), startTime: '15:30', endTime: '17:30', durationMin: 120, reason: 'School concert rehearsal', status: 'confirmed' },

    { id: 'booking-141', venueId: 'venue-001', userId: 'user-002', date: dayOffset(4), startTime: '07:30', endTime: '08:30', durationMin: 60, reason: 'Morning assembly & tazkirah', status: 'confirmed' },
    { id: 'booking-142', venueId: 'venue-003', userId: 'user-001', date: dayOffset(4), startTime: '09:00', endTime: '10:15', durationMin: 75, reason: 'Weekly department meeting', status: 'confirmed' },
    { id: 'booking-143', venueId: 'venue-005', userId: 'user-003', date: dayOffset(4), startTime: '09:00', endTime: '10:30', durationMin: 90, reason: 'Biology practical', status: 'confirmed' },
    { id: 'booking-144', venueId: 'venue-004', userId: 'user-018', date: dayOffset(4), startTime: '11:00', endTime: '12:30', durationMin: 90, reason: 'Administration staff meeting', status: 'confirmed' },
    { id: 'booking-145', venueId: 'venue-002', userId: 'user-014', date: dayOffset(4), startTime: '14:00', endTime: '15:30', durationMin: 90, reason: 'ICT practical class', status: 'confirmed' },
    { id: 'booking-146', venueId: 'venue-007', userId: 'user-016', date: dayOffset(4), startTime: '14:30', endTime: '16:00', durationMin: 90, reason: 'Hafazan study circle', status: 'confirmed' },

    { id: 'booking-151', venueId: 'venue-001', userId: 'user-022', date: dayOffset(5), startTime: '11:00', endTime: '12:30', durationMin: 90, reason: 'Parent briefing', status: 'confirmed' },
    { id: 'booking-152', venueId: 'venue-002', userId: 'user-015', date: dayOffset(5), startTime: '08:45', endTime: '10:15', durationMin: 90, reason: 'ICT Form 2 practical class', status: 'confirmed' },
    { id: 'booking-153', venueId: 'venue-003', userId: 'user-001', date: dayOffset(5), startTime: '14:00', endTime: '15:30', durationMin: 90, reason: 'Staff welfare committee', status: 'confirmed' },
    { id: 'booking-154', venueId: 'venue-005', userId: 'user-014', date: dayOffset(5), startTime: '10:30', endTime: '12:00', durationMin: 90, reason: 'Chemistry practical', status: 'confirmed' },
    { id: 'booking-155', venueId: 'venue-006', userId: 'user-003', date: dayOffset(5), startTime: '15:30', endTime: '17:00', durationMin: 90, reason: 'Academic writing class', status: 'confirmed' },

    { id: 'booking-161', venueId: 'venue-001', userId: 'user-002', date: dayOffset(6), startTime: '07:30', endTime: '08:30', durationMin: 60, reason: 'Morning assembly & tazkirah', status: 'confirmed' },
    { id: 'booking-162', venueId: 'venue-002', userId: 'user-015', date: dayOffset(6), startTime: '09:00', endTime: '10:30', durationMin: 90, reason: 'ICT Form 1 practical class', status: 'confirmed' },
    { id: 'booking-163', venueId: 'venue-004', userId: 'user-018', date: dayOffset(6), startTime: '10:45', endTime: '12:15', durationMin: 90, reason: 'Exam paper vetting', status: 'confirmed' },
    { id: 'booking-164', venueId: 'venue-007', userId: 'user-024', date: dayOffset(6), startTime: '14:00', endTime: '16:00', durationMin: 120, reason: 'Staff reading circle', status: 'confirmed' },

    { id: 'booking-171', venueId: 'venue-003', userId: 'user-001', date: dayOffset(7), startTime: '10:00', endTime: '11:15', durationMin: 75, reason: 'Curriculum planning', status: 'confirmed' },
    { id: 'booking-172', venueId: 'venue-005', userId: 'user-014', date: dayOffset(7), startTime: '08:30', endTime: '10:00', durationMin: 90, reason: 'Science project supervision', status: 'confirmed' },
    { id: 'booking-173', venueId: 'venue-006', userId: 'user-016', date: dayOffset(7), startTime: '11:30', endTime: '12:30', durationMin: 60, reason: 'Tahfiz class 4A', status: 'confirmed' },
    { id: 'booking-174', venueId: 'venue-001', userId: 'user-022', date: dayOffset(7), startTime: '15:00', endTime: '16:30', durationMin: 90, reason: 'Student awards rehearsal', status: 'confirmed' }
  ],
  users: [
    { id: 'user-001', name: 'Aina Rahman', email: 'aina.rahman@mits.edu.my', role: 'Staff', active: true },
    { id: 'user-002', name: 'Ustaz Ahmad Fauzi', email: 'ahmad.fauzi@mits.edu.my', role: 'Teacher', active: true },
    { id: 'user-003', name: 'Ustazah Farah Diana', email: 'farah.diana@mits.edu.my', role: 'Teacher', active: true },
    { id: 'user-014', name: 'Ustaz Hakim Zulkifli', email: 'hakim.z@mits.edu.my', role: 'Teacher', active: true },
    { id: 'user-015', name: 'Ustaz Muhammad Syafiq', email: 'syafiq.m@mits.edu.my', role: 'Teacher', active: true },
    { id: 'user-016', name: 'Ustazah Hana Sufia', email: 'hana.sufia@mits.edu.my', role: 'Teacher', active: true },
    { id: 'user-018', name: 'Ustazah Nur Izzati', email: 'nur.izzati@mits.edu.my', role: 'Teacher', active: true },
    { id: 'user-022', name: 'Encik Farid Ismail', email: 'farid.ismail@mits.edu.my', role: 'Staff', active: true },
    { id: 'user-023', name: 'Encik Roslan Abdullah', email: 'roslan.a@mits.edu.my', role: 'Staff', active: true },
    { id: 'user-024', name: 'Puan Zainab Omar', email: 'zainab.omar@mits.edu.my', role: 'Staff', active: true },
    { id: 'user-031', name: 'Ustazah Siti Mariam', email: 'siti.mariam@mits.edu.my', role: 'Teacher', active: false }
  ],
  news: [
    { id: 'news-001', title: 'Dewan Al-Farabi audio upgrade', category: 'Facilities', description: 'The sound system upgrade is complete. Please report any feedback or volume issues to Encik Roslan.', date: dayOffset(-2) },
    { id: 'news-002', title: 'Friday prayer schedule', category: 'General', description: 'All rooms are released every Friday from 12:30 to 14:30 for Jumaat prayer. Booking requests in that window will be declined.', date: dayOffset(-6) },
    { id: 'news-003', title: 'Year-end exam dates announced', category: 'Event', description: 'Exams run from 19 to 24 October. Venue requests for exam use will be prioritised from next week.', date: dayOffset(-3) },
    { id: 'news-004', title: 'Makmal Komputer upgrade', category: 'Facilities', description: 'New systems arrive on Monday. ICT practical classes continue as scheduled; please report any issues to the technician.', date: dayOffset(-1) },
    { id: 'news-005', title: 'Booking window reminder', category: 'Booking', description: 'Please cancel unused rooms early so other teams can plan around them.', date: dayOffset(-10) }
  ],
  notifications: [
    { id: 'notification-001', title: "Don't forget to sign the key book", message: 'Morning assembly & tazkirah starts at 07:30 in Dewan Al-Farabi. Please sign the key book at the office before your session.', createdAt: dayOffset(0), readAt: null },
    { id: 'notification-002', title: 'Booking confirmed', message: 'Weekly department meeting at Bilik Seminar 1 is confirmed. One 75-minute block was added to your calendar.', createdAt: dayOffset(0), readAt: null },
    { id: 'notification-003', title: 'Booking completed', message: 'Parent-teacher coordination at Bilik Seminar 1 has been archived to your completed list.', createdAt: dayOffset(-2), readAt: dayOffset(-2) }
  ]
};

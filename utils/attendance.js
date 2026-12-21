const STATUSES = ['Present', 'Absent', 'Half Day', 'Leave'];
const LATE_AFTER = '09:30:00';
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function isRealDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));

  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isFutureDate(value) {
  return isRealDate(value) && value > todayIso();
}

function badgeClass(status) {
  if (status === 'Present') {
    return 'text-bg-success';
  }

  if (status === 'Absent') {
    return 'text-bg-danger';
  }

  if (status === 'Half Day') {
    return 'text-bg-warning';
  }

  if (status === 'Leave') {
    return 'text-bg-info';
  }

  return 'text-bg-secondary';
}

function normalizeTime(value) {
  if (value === undefined) {
    return undefined;
  }

  if (value === null || String(value).trim() === '') {
    return null;
  }

  const text = String(value).trim();

  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(text)) {
    return undefined;
  }

  return text.length === 5 ? `${text}:00` : text;
}

function isLate(checkIn, status) {
  const time = normalizeTime(checkIn);

  if (!time || (status !== 'Present' && status !== 'Half Day')) {
    return false;
  }

  return time > LATE_AFTER;
}

function timeError(status, checkIn, checkOut) {
  if (!STATUSES.includes(status)) {
    return 'Status must be Present, Absent, Half Day, or Leave.';
  }

  if ((status === 'Present' || status === 'Half Day') && !checkIn) {
    return 'Check-in is required when the status is Present or Half Day.';
  }

  if (checkOut && !checkIn) {
    return 'Check-out requires a check-in time.';
  }

  if (checkIn && checkOut && checkOut < checkIn) {
    return 'Check-out cannot be earlier than check-in.';
  }

  return '';
}

function cleanRemarks(value) {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  const text = String(value).trim();

  if (text.length > 500) {
    return undefined;
  }

  return text || null;
}

function roundPercent(attended, total) {
  if (!total) {
    return null;
  }

  return Math.round((attended / total) * 1000) / 10;
}

function score(counts, denominator) {
  const present = Number(counts.present) || 0;
  const absent = Number(counts.absent) || 0;
  const half = Number(counts.half) || 0;
  const leave = Number(counts.leave) || 0;
  const marked = present + absent + half + leave;
  const attended = present + half * 0.5;
  const base = denominator === undefined ? marked : Number(denominator) || 0;

  return {
    present,
    absent,
    half,
    leave,
    marked,
    attended,
    percentage: roundPercent(attended, base)
  };
}

function monthBounds(year, month) {
  const start = `${year}-${String(month).padStart(2, '0')}-01`;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${year}-${String(month).padStart(2, '0')}-${String(last).padStart(2, '0')}`;

  return { from: start, to: end, label: `${MONTHS[month - 1]} ${year}` };
}

function shiftMonth(year, month, delta) {
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1
  };
}

function monthKey(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function parseMonth(value, fallback = todayIso().slice(0, 7)) {
  const source = value || fallback;
  const match = /^(\d{4})-(\d{2})$/.exec(source);

  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (month < 1 || month > 12) {
    return null;
  }

  return { year, month, key: monthKey(year, month) };
}

function monthGrid(year, month, byDate) {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const leading = first.getUTCDay();
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = [];

  for (let index = 0; index < leading; index += 1) {
    cells.push({ inMonth: false });
  }

  for (let day = 1; day <= days; day += 1) {
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const entry = byDate.get(iso) || {};
    cells.push({
      inMonth: true,
      iso,
      day,
      status: entry.status || '',
      counts: entry.counts || null
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ inMonth: false });
  }

  return cells;
}

module.exports = {
  STATUSES,
  LATE_AFTER,
  WEEKDAYS,
  MONTHS,
  todayIso,
  isRealDate,
  isFutureDate,
  badgeClass,
  normalizeTime,
  isLate,
  timeError,
  cleanRemarks,
  roundPercent,
  score,
  monthBounds,
  shiftMonth,
  monthKey,
  parseMonth,
  monthGrid
};

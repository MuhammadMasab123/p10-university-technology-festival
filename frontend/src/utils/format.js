// All festival times are shown and entered in Asia/Karachi wall time.
export function formatDateTime(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: true
  }).format(new Date(value)) + ' PKT';
}

export function formatDate(dateKey) {
  if (!dateKey) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric'
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatPKR(value) {
  return value === 0 ? 'Free (PKR 0)'
    : new Intl.NumberFormat('en-PK', {
      style: 'currency', currency: 'PKR', maximumFractionDigits: 0
    }).format(value || 0);
}

// datetime-local value (Karachi wall time) -> ISO instant. Karachi is UTC+05:00.
export function karachiInputToISO(value) {
  if (!value) return '';
  return new Date(`${value}:00+05:00`).toISOString();
}

// ISO instant -> datetime-local value in Karachi wall time.
export function isoToKarachiInput(value) {
  if (!value) return '';
  const shifted = new Date(new Date(value).getTime() + 5 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16);
}

export function stateBadgeClass(state) {
  return {
    Open: 'border-emerald-400/40 bg-emerald-400/10 text-emerald-200',
    Upcoming: 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200',
    Closed: 'border-rose-400/40 bg-rose-400/10 text-rose-200',
    Draft: 'border-amber-400/40 bg-amber-400/10 text-amber-200'
  }[state] || '';
}

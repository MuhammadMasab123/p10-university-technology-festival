import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { apiError } from '../services/api';
import Notice from '../components/Notice';
import { formatDateTime, formatPKR, stateBadgeClass } from '../utils/format';

export default function EventDetails() {
  const { code } = useParams();
  const [event, setEvent] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/events/${code}`)
      .then(({ data }) => setEvent(data.event))
      .catch((err) => setError(apiError(err)));
  }, [code]);

  if (error) return <div className="space-y-4"><h1 className="text-4xl font-black">Event Details</h1><Notice>{error}</Notice></div>;
  if (!event) return <div className="card p-8">Loading {code}…</div>;

  const rows = [
    ['Code', event.code],
    ['Title', event.title],
    ['Description', event.description],
    ['Format', event.format],
    ['Capacity', `${event.capacity} entries (one entry is a ${event.format === 'Workshop' ? 'workshop attendee' : 'competition team'})`],
    ['Entry fee', formatPKR(event.entryFee)],
    ['Opening time', formatDateTime(event.openingAt)],
    ['Closing time', formatDateTime(event.closingAt)],
    ['Registration state', event.state],
    ['Organizer', event.organizer?.name || '']
  ];

  return (
    <div className="space-y-8">
      <div>
        <div className="flex flex-wrap gap-2">
          <span className="badge">{event.code}</span>
          <span className="badge">{event.format}</span>
          <span className={`badge ${stateBadgeClass(event.state)}`}>{event.state}</span>
        </div>
        <h1 className="mt-4 text-4xl font-black">Event Details</h1>
        <p className="mt-2 text-2xl font-bold text-slate-200">{event.title}</p>
      </div>
      <dl className="card divide-y divide-white/10">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-1 p-5 sm:grid-cols-[220px_1fr]">
            <dt className="font-semibold text-slate-300">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Link className="btn-secondary" to="/events">Browse Events</Link>
    </div>
  );
}

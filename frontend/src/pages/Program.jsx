import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, MapPin, Ticket } from 'lucide-react';
import api, { apiError } from '../services/api';
import Notice from '../components/Notice';
import FestivalClock from '../components/FestivalClock';
import { formatDate, formatPKR, scheduleLabel, stateBadgeClass } from '../utils/format';

export default function Program() {
  const [settings, setSettings] = useState(null);
  const [venues, setVenues] = useState([]);
  const [events, setEvents] = useState(null);
  const [day, setDay] = useState('');
  const [venue, setVenue] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    const params = {};
    if (day) params.day = day;
    if (venue) params.venue = venue;
    api.get('/program', { params })
      .then(({ data }) => {
        if (data.settings) setSettings(data.settings);
        if (data.venues) setVenues(data.venues);
        setEvents(data.events || []);
        setError('');
      })
      .catch((err) => { setError(apiError(err)); setEvents([]); });
  }, [day, venue]);
  useEffect(load, [load]);

  const festivalDates = settings?.festivalDates || [];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-4xl font-black">Festival Program</h1>
          <p className="mt-2 text-slate-300">Sessions by day and venue. Unscheduled events are still being placed.</p>
        </div>
        <FestivalClock />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">Festival day</span>
          <select className="input" value={day} onChange={(e) => setDay(e.target.value)}>
            <option value="">All days</option>
            {festivalDates.map((d) => (
              <option key={d} value={d}>{formatDate(d)}</option>
            ))}
            <option value="unscheduled">Unscheduled</option>
          </select>
        </label>
        <label className="block">
          <span className="label">Venue</span>
          <select className="input" value={venue} onChange={(e) => setVenue(e.target.value)}>
            <option value="">All venues</option>
            {venues.map((v) => (
              <option key={v.code} value={v.code}>{v.name} ({v.code})</option>
            ))}
          </select>
        </label>
      </div>

      <Notice>{error}</Notice>

      {events === null ? (
        <div className="card p-8">Loading program…</div>
      ) : events.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <article key={event.code} className="card flex flex-col gap-3 p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge">{event.code}</span>
                <span className="badge">{event.format}</span>
                <span className={`badge ${stateBadgeClass(event.state)}`}>{event.state}</span>
                {event.canceled && (
                  <span className="badge border-rose-400/40 bg-rose-400/10 text-rose-200">Canceled</span>
                )}
              </div>
              <h2 className="text-xl font-bold">
                <Link className="hover:text-accent" to={`/events/${event.code}`}>{event.title}</Link>
              </h2>
              {event.canceled && event.cancellationReason && (
                <p className="text-sm text-rose-200">Cancellation reason: {event.cancellationReason}</p>
              )}
              <p className="inline-flex items-center gap-2 text-sm text-slate-300">
                <CalendarClock size={16} className="shrink-0 text-accent" />
                {event.schedule ? scheduleLabel(event.schedule) : 'Unscheduled'}
              </p>
              {event.schedule?.venueName && (
                <p className="inline-flex items-center gap-2 text-sm text-slate-300">
                  <MapPin size={16} className="shrink-0 text-accent" />
                  {event.schedule.venueName}
                  {event.schedule.venueCode ? ` (${event.schedule.venueCode})` : ''}
                </p>
              )}
              <p className="inline-flex items-center gap-2 text-sm text-slate-300">
                <Ticket size={16} className="shrink-0 text-accent" /> Entry fee: {formatPKR(event.entryFee)}
              </p>
              <p className="text-sm text-slate-300">
                Vacancies: {event.vacancies ?? '—'} of {event.capacity} · Queue size: {event.queueSize ?? 0}
              </p>
              {event.organizer && (
                <p className="text-sm text-slate-400">
                  Organizer: {typeof event.organizer === 'string' ? event.organizer : event.organizer.name}
                </p>
              )}
              <Link className="btn-secondary mt-auto" to={`/events/${event.code}`}>View {event.code}</Link>
            </article>
          ))}
        </div>
      ) : (
        <div className="card p-8 text-slate-300">No events match this day and venue.</div>
      )}
    </div>
  );
}

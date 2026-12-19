import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from '../services/api';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';
import { formatDateTime, formatPKR, stateBadgeClass } from '../utils/format';

export default function ManageEvents() {
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    api.get('/events/mine', { params: search.trim() ? { search: search.trim() } : {} })
      .then(({ data }) => setEvents(data.events))
      .catch((err) => setError(apiError(err)));
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function setPublication(event, action) {
    try {
      const { data } = await api.patch(`/events/${event.code}/${action}`);
      setMessage(data.message); setError('');
      load();
    } catch (err) { setError(apiError(err)); setMessage(''); }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Manage Events</h1>
        <FestivalClock />
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <label className="min-w-64 flex-1">
          <span className="label">Search my events by title or code</span>
          <input
            className="input" placeholder="Title or code" value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <Link className="btn-primary" to="/organizer/events/new">Create Event</Link>
      </div>
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>
      {events.length ? (
        <div className="space-y-4">
          {events.map((event) => (
            <article key={event.code} className="card flex flex-wrap items-center justify-between gap-4 p-5">
              <div>
                <div className="flex flex-wrap gap-2">
                  <span className="badge">{event.code}</span>
                  <span className="badge">{event.format}</span>
                  <span className={`badge ${stateBadgeClass(event.state)}`}>{event.state}</span>
                </div>
                <h2 className="mt-2 text-xl font-bold">{event.title}</h2>
                <p className="text-sm text-slate-300">
                  Entry fee: {formatPKR(event.entryFee)} · Capacity: {event.capacity} entries · Vacancies: {event.vacancies ?? '—'} · Queue size: {event.queueSize ?? 0} ·
                  Opening time: {formatDateTime(event.openingAt)} ·
                  Closing time: {formatDateTime(event.closingAt)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link className="btn-secondary" to={`/events/${event.code}`}>View {event.code}</Link>
                <Link className="btn-secondary" to={`/organizer/events/${event.code}/edit`}>Edit {event.code}</Link>
                <Link className="btn-secondary" to={`/organizer/events/${event.code}/entries`}>Entries {event.code}</Link>
                <Link className="btn-secondary" to={`/organizer/events/${event.code}/program`}>Program {event.code}</Link>
                {event.status === 'draft'
                  ? <button className="btn-primary" onClick={() => setPublication(event, 'publish')}>Publish</button>
                  : <button className="btn-secondary" onClick={() => setPublication(event, 'unpublish')}>Unpublish</button>}
              </div>
            </article>
          ))}
        </div>
      ) : <div className="card p-8 text-slate-300">No events found. Create Event to add your first draft.</div>}
    </div>
  );
}

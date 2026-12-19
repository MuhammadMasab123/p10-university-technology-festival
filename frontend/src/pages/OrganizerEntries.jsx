import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { apiError } from '../services/api';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';
import { formatDateTime } from '../utils/format';

export default function OrganizerEntries() {
  const { code } = useParams();
  const [data, setData] = useState(null);
  const [reasons, setReasons] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const load = useCallback(() => {
    api.get(`/registration/organizer/events/${code}/entries`)
      .then(({ data: d }) => setData(d)).catch((err) => setError(apiError(err)));
  }, [code]);
  useEffect(load, [load]);
  async function withdraw(entry) {
    try {
      const { data: d } = await api.post(
        `/registration/entries/${entry._id}/withdraw`, { reason: reasons[entry._id] || '' });
      setMessage(d.message); setError(''); load();
    } catch (err) { setError(apiError(err)); }
  }
  if (error && !data) return <div className="space-y-4"><h1 className="text-4xl font-black">Event Entries</h1><Notice>{error}</Notice></div>;
  if (!data) return <div className="card p-8">Loading entries for {code}…</div>;
  const { event, entries } = data;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Event Entries</h1><FestivalClock />
      </div>
      <section className="card p-6">
        <div className="flex flex-wrap gap-2">
          <span className="badge">{event.code}</span><span className="badge">{event.format}</span>
          <span className="badge">{event.state}</span>
        </div>
        <h2 className="mt-3 text-2xl font-bold">{event.title}</h2>
        <p className="mt-2 text-slate-300">
          Capacity: {event.capacity} · Occupancy: {event.occupancy} ·
          Vacancies: {event.vacancies} · Queue size: {event.queueSize}
        </p>
      </section>
      <Notice>{error}</Notice><Notice type="success">{message}</Notice>
      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">Ordered claims</h2>
        {entries.length ? entries.map((entry) => (
          <article key={entry._id} className="card space-y-2 p-5">
            <div className="flex flex-wrap gap-2">
              <span className="badge">{entry.status}</span>
              {entry.queuePosition && <span className="badge">Queue #{entry.queuePosition}</span>}
              <span className="badge">Division {entry.division}</span>
              {entry.teamName && <span className="badge">Team {entry.teamName}</span>}
            </div>
            <p className="text-sm text-slate-300">
              Entry ID: {entry.entryId} · Submitted: {formatDateTime(entry.submittedAt)}
              {entry.confirmedAt && <> · Confirmed: {formatDateTime(entry.confirmedAt)}</>}
            </p>
            <p className="text-slate-200">Roster: {entry.roster.map((m) => `${m.name} (${m.email})`).join(', ')}</p>
            {entry.blockingMembers.length > 0 && (
              <p className="text-amber-200">
                Blocked by allowance limit: {entry.blockingMembers.map((m) => m.name).join(', ')}
              </p>
            )}
            {['confirmed', 'waiting'].includes(entry.status) && (
              <div className="flex flex-wrap gap-3">
                <input className="input max-w-sm" placeholder="Reason (required for owner withdrawal)"
                  value={reasons[entry._id] || ''}
                  onChange={(e) => setReasons({ ...reasons, [entry._id]: e.target.value })} />
                <button className="btn-secondary" onClick={() => withdraw(entry)}>Withdraw entry</button>
              </div>
            )}
          </article>
        )) : <div className="card p-8 text-slate-300">No entries yet.</div>}
      </section>
      <div className="flex flex-wrap gap-3">
        <Link className="btn-secondary" to={`/organizer/events/${code}/program`}>Program {code}</Link>
        <Link className="btn-secondary" to="/organizer/events">Manage Events</Link>
      </div>
    </div>
  );
}

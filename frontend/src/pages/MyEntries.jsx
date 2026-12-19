import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from '../services/api';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';
import { formatDateTime } from '../utils/format';

export default function MyEntries() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const load = useCallback(() => {
    api.get('/registration/my-entries').then(({ data: d }) => setData(d))
      .catch((err) => setError(apiError(err)));
  }, []);
  useEffect(load, [load]);

  async function withdraw(entry) {
    try {
      const { data: d } = await api.post(`/registration/entries/${entry._id}/withdraw`, {});
      setMessage(d.message); setError(''); load();
    } catch (err) { setError(apiError(err)); }
  }
  if (!data) return <div className="card p-8">Loading my entries…</div>;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">My Entries</h1><FestivalClock />
      </div>
      <section className="card p-6">
        <h2 className="text-xl font-bold">Remaining allowance</h2>
        <p className="mt-2 text-slate-300">
          {data.allowance.used} of {data.allowance.limit} confirmed entries used ·
          {' '}{data.allowance.remaining} remaining. Waiting-list entries consume no allowance.
        </p>
      </section>
      <Notice>{error}</Notice><Notice type="success">{message}</Notice>
      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">Confirmations and history</h2>
        {data.entries.length ? data.entries.map((entry) => (
          <article key={entry._id} className="card space-y-2 p-5">
            <div className="flex flex-wrap gap-2">
              <span className="badge">{entry.eventCode}</span>
              <span className="badge">{entry.format}</span>
              <span className="badge">{entry.status}</span>
              {entry.teamName && <span className="badge">Team {entry.teamName}</span>}
            </div>
            <p className="text-sm text-slate-300">
              Entry ID: {entry.entryId} · Submitted: {formatDateTime(entry.submittedAt)}
              {entry.confirmedAt && <> · Confirmed: {formatDateTime(entry.confirmedAt)}</>}
              {entry.withdrawalReason && <> · Withdrawal reason: {entry.withdrawalReason}</>}
            </p>
            <p className="text-sm text-slate-300">
              Roster: {entry.roster.map((m) => m.name).join(', ')}
            </p>
            {['confirmed', 'waiting'].includes(entry.status) && (
              <button className="btn-secondary" onClick={() => withdraw(entry)}>Withdraw entry</button>
            )}
            <Link className="btn-secondary ml-2" to={`/events/${entry.eventCode}`}>View {entry.eventCode}</Link>
          </article>
        )) : <div className="card p-8 text-slate-300">No entries yet. Browse open events to request a place.</div>}
      </section>
    </div>
  );
}

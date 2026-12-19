import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from '../services/api';
import Notice from '../components/Notice';
import FestivalClock from '../components/FestivalClock';
import { formatDate, minutesToTime } from '../utils/format';

function SessionCard({ item }) {
  const scheduled = item.festivalDay && item.sessionStartMin != null;
  return (
    <article className="card space-y-2 p-5">
      <div className="flex flex-wrap gap-2">
        <span className="badge">{item.eventCode}</span>
        {item.status && <span className="badge">{item.status}</span>}
        {item.teamName && <span className="badge">Team {item.teamName}</span>}
      </div>
      <h3 className="text-lg font-bold">
        <Link className="hover:text-accent" to={`/events/${item.eventCode}`}>{item.title}</Link>
      </h3>
      <p className="text-sm text-slate-300">
        {scheduled
          ? `${formatDate(item.festivalDay)} · ${minutesToTime(item.sessionStartMin)}–${minutesToTime(item.sessionEndMin)}${item.venueCode ? ` · ${item.venueCode}` : ''}`
          : 'Unscheduled — session time to be announced'}
      </p>
      <p className="text-xs text-slate-400">Entry ID: {item.entryId}</p>
    </article>
  );
}

function Section({ title, items, empty }) {
  return (
    <section className="space-y-4">
      <h2 className="text-2xl font-extrabold">{title}</h2>
      {items.length
        ? items.map((item) => <SessionCard key={item.entryId} item={item} />)
        : <div className="card p-6 text-slate-300">{empty}</div>}
    </section>
  );
}

export default function MySessions() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/program/my-sessions')
      .then(({ data: d }) => setData(d))
      .catch((err) => setError(apiError(err)));
  }, []);

  if (error && !data) return <div className="space-y-4"><h1 className="text-4xl font-black">My Sessions</h1><Notice>{error}</Notice></div>;
  if (!data) return <div className="card p-8">Loading your sessions…</div>;

  const scheduled = [...(data.confirmedScheduled || [])].sort((a, b) =>
    String(a.festivalDay).localeCompare(String(b.festivalDay)) ||
    (a.sessionStartMin ?? 0) - (b.sessionStartMin ?? 0));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">My Sessions</h1>
        <FestivalClock />
      </div>
      <Notice>{error}</Notice>
      <Section title="Confirmed sessions" items={scheduled} empty="No confirmed scheduled sessions yet." />
      <Section
        title="Confirmed — unscheduled"
        items={data.confirmedUnscheduled || []}
        empty="No confirmed unscheduled commitments."
      />
      <Section title="Waiting list" items={data.waiting || []} empty="You are not on any waiting list." />
    </div>
  );
}

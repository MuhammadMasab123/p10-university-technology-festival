import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock } from 'lucide-react';
import api, { apiError } from '../services/api';
import Notice from '../components/Notice';
import { formatDate, formatDateTime } from '../utils/format';

export default function Home() {
  const [settings, setSettings] = useState(null);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/settings'), api.get('/events/home')])
      .then(([s, e]) => { setSettings(s.data.settings); setSummary(e.data); })
      .catch((err) => setError(apiError(err)));
  }, []);

  return (
    <div className="space-y-10">
      <section className="card overflow-hidden p-8 sm:p-12">
        <span className="badge">Profile ID: P10</span>
        <h1 className="mt-6 max-w-4xl text-4xl font-black tracking-tight sm:text-6xl">
          {settings?.festivalTitle || 'University Technology Festival'}
        </h1>
        <h2 className="sr-only">Home</h2>
        {settings && (
          <div className="mt-5 space-y-2 text-slate-300">
            <p>
              Festival dates: {settings.festivalDates.map(formatDate).join(' · ')}
            </p>
            <p className="inline-flex items-center gap-2">
              <CalendarClock size={18} className="text-accent" />
              Current festival time: {formatDateTime(settings.clock)}
            </p>
            {summary && <p>Total published events: {summary.totalPublished}</p>}
          </div>
        )}
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/events" className="btn-primary">Browse Events <ArrowRight size={18} /></Link>
          <Link to="/register" className="btn-secondary">Register</Link>
          <Link to="/sign-in" className="btn-secondary">Sign In</Link>
        </div>
      </section>
      <Notice>{error}</Notice>
      <section>
        <h2 className="mb-5 text-3xl font-extrabold">Next registration deadlines</h2>
        {summary?.deadlines?.length ? (
          <div className="grid gap-5 md:grid-cols-3">
            {summary.deadlines.map((event) => (
              <article key={event.code} className="card p-6">
                <span className="badge">{event.code}</span>
                <h3 className="mt-3 text-xl font-bold">
                  <Link className="hover:text-accent" to={`/events/${event.code}`}>{event.title}</Link>
                </h3>
                <p className="mt-2 text-sm text-slate-300">
                  Closing time: {formatDateTime(event.closingAt)}
                </p>
                <Link className="btn-secondary mt-4" to={`/events/${event.code}`}>
                  View {event.code}
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <div className="card p-8 text-slate-300">No upcoming registration deadlines.</div>
        )}
      </section>
    </div>
  );
}

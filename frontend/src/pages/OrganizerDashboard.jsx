import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from '../services/api';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';

export default function OrganizerDashboard() {
  const [counts, setCounts] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/events/mine')
      .then(({ data }) => setCounts(data.counts))
      .catch((err) => setError(apiError(err)));
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Organizer Dashboard</h1>
        <FestivalClock />
      </div>
      <Notice>{error}</Notice>
      <section>
        <h2 className="mb-5 text-2xl font-extrabold">My events by state</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {['Draft', 'Upcoming', 'Open', 'Closed'].map((state) => (
            <article key={state} className="card p-6">
              <p className="text-sm font-semibold text-slate-300">{state}</p>
              <p className="mt-2 text-4xl font-black">{counts ? counts[state] : '…'}</p>
            </article>
          ))}
        </div>
      </section>
      <div className="flex flex-wrap gap-3">
        <Link className="btn-primary" to="/organizer/events/new">Create Event</Link>
        <Link className="btn-secondary" to="/organizer/events">Manage Events</Link>
      </div>
    </div>
  );
}

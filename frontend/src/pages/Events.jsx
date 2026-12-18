import { useEffect, useState } from 'react';
import api, { apiError } from '../services/api';
import EventCard from '../components/EventCard';
import Notice from '../components/Notice';

const DEFAULTS = { search: '', format: '', state: '', sort: 'default', page: 1 };

export default function Events() {
  const [filters, setFilters] = useState(DEFAULTS);
  const [data, setData] = useState({ events: [], total: 0, page: 1, totalPages: 1 });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      const params = { page: filters.page, sort: filters.sort };
      if (filters.search.trim()) params.search = filters.search.trim();
      if (filters.format) params.format = filters.format;
      if (filters.state) params.state = filters.state;
      api.get('/events', { params })
        .then(({ data: res }) => { setData(res); setError(''); })
        .catch((err) => setError(apiError(err)))
        .finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(timer);
  }, [filters]);

  // Changing any filter or sort returns to page one.
  const update = (patch) => setFilters((f) => ({ ...f, ...patch, page: 1 }));

  return (
    <div className="space-y-8">
      <div>
        <span className="badge">Profile ID: P10</span>
        <h1 className="mt-4 text-4xl font-black">Events</h1>
      </div>
      <div className="card grid gap-4 p-5 md:grid-cols-2 lg:grid-cols-5">
        <label>
          <span className="label">Title search</span>
          <input
            className="input" placeholder="Search by title" value={filters.search}
            onChange={(e) => update({ search: e.target.value })}
          />
        </label>
        <label>
          <span className="label">Format</span>
          <select className="input" value={filters.format} onChange={(e) => update({ format: e.target.value })}>
            <option value="">All formats</option>
            <option value="Workshop">Workshop</option>
            <option value="Competition">Competition</option>
          </select>
        </label>
        <label>
          <span className="label">State</span>
          <select className="input" value={filters.state} onChange={(e) => update({ state: e.target.value })}>
            <option value="">All states</option>
            <option value="Upcoming">Upcoming</option>
            <option value="Open">Open</option>
            <option value="Closed">Closed</option>
          </select>
        </label>
        <label>
          <span className="label">Sort</span>
          <select className="input" value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>
            <option value="default">Default (Upcoming, Closed, Open)</option>
            <option value="fee-asc">Entry fee: low to high</option>
            <option value="fee-desc">Entry fee: high to low</option>
            <option value="closing-asc">Closing time: earliest first</option>
            <option value="closing-desc">Closing time: latest first</option>
          </select>
        </label>
        <div className="flex items-end">
          <button className="btn-secondary w-full" onClick={() => setFilters(DEFAULTS)}>
            Clear Filters
          </button>
        </div>
      </div>
      <Notice>{error}</Notice>
      <p className="text-slate-300">{data.total} matching event{data.total === 1 ? '' : 's'}</p>
      {loading ? <div className="card p-8">Loading events…</div>
        : data.events.length ? (
          <>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {data.events.map((event) => <EventCard key={event.code} event={event} />)}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                className="btn-secondary" disabled={filters.page <= 1}
                onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
              >Previous</button>
              <span>Page {data.page} of {data.totalPages}</span>
              <button
                className="btn-secondary" disabled={filters.page >= data.totalPages}
                onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
              >Next</button>
            </div>
          </>
        ) : (
          <div className="card p-8 text-slate-300">No events match your filters.</div>
        )}
    </div>
  );
}

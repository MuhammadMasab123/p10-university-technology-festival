import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import api, { apiError } from '../services/api';
import Notice from '../components/Notice';
import { formatDate, formatDateTime, isoToKarachiInput, karachiInputToISO } from '../utils/format';

export default function AdminDashboard() {
  const [settings, setSettings] = useState(null);
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const configForm = useForm();
  const clockForm = useForm();

  const load = useCallback(() => {
    Promise.all([api.get('/settings'), api.get('/admin/stats'), api.get('/events/admin/all')])
      .then(([s, st, ev]) => {
        setSettings(s.data.settings);
        setStats(st.data);
        setEvents(ev.data.events);
        configForm.reset({
          festivalTitle: s.data.settings.festivalTitle,
          firstDate: s.data.settings.firstDate,
          clock: isoToKarachiInput(s.data.settings.clock)
        });
        clockForm.reset({ clock: isoToKarachiInput(s.data.settings.clock) });
      })
      .catch((err) => setError(apiError(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(load, [load]);

  async function saveConfig(values) {
    try {
      const payload = { festivalTitle: values.festivalTitle, firstDate: values.firstDate };
      if (settings && !settings.clockInitialized) payload.clock = karachiInputToISO(values.clock);
      const { data } = await api.put('/settings', payload);
      setMessage(data.message); setError('');
      load();
    } catch (err) { setError(apiError(err)); setMessage(''); }
  }

  async function advanceClock(values) {
    try {
      const { data } = await api.post('/settings/advance-clock', {
        clock: karachiInputToISO(values.clock)
      });
      setMessage(data.message); setError('');
      load();
    } catch (err) { setError(apiError(err)); setMessage(''); }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Admin Dashboard</h1>
        {settings && (
          <p className="badge !px-4 !py-2 text-sm">
            Current festival time: {formatDateTime(settings.clock)}
          </p>
        )}
      </div>
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>

      {stats && (
        <>
          <section>
            <h2 className="mb-4 text-2xl font-extrabold">Accounts by role</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(stats.usersByRole).map(([role, count]) => (
                <article key={role} className="card p-6">
                  <p className="text-sm font-semibold text-slate-300">{role}</p>
                  <p className="mt-2 text-4xl font-black">{count}</p>
                </article>
              ))}
            </div>
          </section>
          <section>
            <h2 className="mb-4 text-2xl font-extrabold">Events by state</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {Object.entries(stats.eventsByState).map(([state, count]) => (
                <article key={state} className="card p-6">
                  <p className="text-sm font-semibold text-slate-300">{state}</p>
                  <p className="mt-2 text-4xl font-black">{count}</p>
                </article>
              ))}
            </div>
            <p className="mt-3 text-slate-300">Total published events: {stats.totalPublished}</p>
          </section>
        </>
      )}

      <section className="grid gap-6 lg:grid-cols-2">
        <form className="card space-y-4 p-6" onSubmit={configForm.handleSubmit(saveConfig)}>
          <h2 className="text-2xl font-extrabold">Configure festival</h2>
          <label className="block">
            <span className="label">Festival title</span>
            <input className="input" required {...configForm.register('festivalTitle')} />
          </label>
          <label className="block">
            <span className="label">First date</span>
            <input
              className="input" type="date" required
              disabled={settings?.datesLocked}
              {...configForm.register('firstDate')}
            />
            {settings && (
              <span className="mt-1 block text-xs text-slate-400">
                Festival dates: {settings.festivalDates.map(formatDate).join(' · ')}
                {settings.datesLocked ? ' · Dates are permanently locked (an event has been published).' : ''}
              </span>
            )}
          </label>
          {settings && !settings.clockInitialized && (
            <label className="block">
              <span className="label">Initial festival clock (Asia/Karachi)</span>
              <input className="input" type="datetime-local" step={60} {...configForm.register('clock')} />
            </label>
          )}
          <button className="btn-primary" type="submit">Save</button>
        </form>

        <form className="card space-y-4 p-6" onSubmit={clockForm.handleSubmit(advanceClock)}>
          <h2 className="text-2xl font-extrabold">Festival clock</h2>
          <p className="text-slate-300">
            The stored clock advances only when you select a later date and time.
          </p>
          <label className="block">
            <span className="label">New festival time (Asia/Karachi)</span>
            <input className="input" type="datetime-local" required step={60} {...clockForm.register('clock')} />
          </label>
          <button className="btn-primary" type="submit">Advance Clock</button>
        </form>
      </section>

      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-extrabold">All events</h2>
          <Link className="btn-secondary" to="/admin/users">Users</Link>
        </div>
        {events.length ? (
          <div className="space-y-3">
            {events.map((event) => (
              <article key={event.code} className="card flex flex-wrap items-center justify-between gap-3 p-5">
                <div>
                  <span className="badge">{event.code}</span>{' '}
                  <span className="badge">{event.state}</span>
                  <h3 className="mt-2 font-bold">{event.title}</h3>
                  <p className="text-sm text-slate-300">
                    {event.format} · Organizer: {event.organizer?.name} ·
                    Closing time: {formatDateTime(event.closingAt)}
                  </p>
                </div>
                <Link className="btn-secondary" to={`/events/${event.code}`}>View {event.code}</Link>
              </article>
            ))}
          </div>
        ) : <div className="card p-8 text-slate-300">No events yet.</div>}
      </section>
    </div>
  );
}

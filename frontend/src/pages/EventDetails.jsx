import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import Notice from '../components/Notice';
import { formatDateTime, formatPKR, scheduleLabel, stateBadgeClass } from '../utils/format';

export default function EventDetails() {
  const { code } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [status, setStatus] = useState(null);
  const [programEvent, setProgramEvent] = useState(null);
  const [teamName, setTeamName] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    api.get(`/events/${code}`)
      .then(({ data }) => setEvent(data.event))
      .catch((err) => setError(apiError(err)));
    // Schedule/cancellation may only exist on the program API; be defensive.
    api.get('/program')
      .then(({ data }) => setProgramEvent(
        (data.events || []).find((e) => e.code === code) || null))
      .catch(() => {});
    if (user && user.role === 'Participant') {
      api.get(`/registration/events/${code}/my-status`)
        .then(({ data }) => setStatus(data)).catch(() => {});
    }
  }, [code, user]);
  useEffect(load, [load]);

  async function act(fn) {
    try {
      const { data } = await fn();
      setMessage(data.message); setError(''); load();
      return data;
    } catch (err) { setError(apiError(err)); setMessage(''); return null; }
  }

  if (error && !event) return <div className="space-y-4"><h1 className="text-4xl font-black">Event Details</h1><Notice>{error}</Notice></div>;
  if (!event) return <div className="card p-8">Loading {code}…</div>;

  const rows = [
    ['Code', event.code],
    ['Title', event.title],
    ['Description', event.description],
    ['Format', event.format],
    ['Capacity', `${event.capacity} entries (one entry is a ${event.format === 'Workshop' ? 'workshop attendee' : 'competition team'})`],
    ['Occupancy', `${event.occupancy ?? 0} confirmed entries`],
    ['Vacancies', `${event.vacancies ?? event.capacity} places available`],
    ['Queue size', `${event.queueSize ?? 0} waiting entries`],
    ['Entry fee', formatPKR(event.entryFee)],
    ['Opening time', formatDateTime(event.openingAt)],
    ['Closing time', formatDateTime(event.closingAt)],
    ['Registration state', event.state],
    ['Organizer', event.organizer?.name || programEvent?.organizer?.name || programEvent?.organizer || ''],
    ['Schedule', scheduleLabel(event.schedule || programEvent?.schedule)],
    ['Remaining places', `${(event.vacancies ?? programEvent?.vacancies ?? event.capacity)} places remaining`]
  ];
  const canceled = event.canceled ?? programEvent?.canceled;
  const cancellationReason = event.cancellationReason || programEvent?.cancellationReason;
  if (canceled) {
    rows.push(['Status', 'Canceled']);
    if (cancellationReason) rows.push(['Cancellation reason', cancellationReason]);
  }
  if (status) {
    rows.push(['Your status', status.myStatus]);
    rows.push(['Remaining allowance', `${status.allowance.remaining} of ${status.allowance.limit} confirmed entries remaining`]);
  }
  const isParticipant = user && user.role === 'Participant';
  const isOpen = event.state === 'Open' && !canceled;
  const hasActive = status && ['confirmed', 'waiting'].includes(status.myStatus);

  return (
    <div className="space-y-8">
      <div>
        <div className="flex flex-wrap gap-2">
          <span className="badge">{event.code}</span>
          <span className="badge">{event.format}</span>
          <span className={`badge ${stateBadgeClass(event.state)}`}>{event.state}</span>
          {canceled && (
            <span className="badge border-rose-400/40 bg-rose-400/10 text-rose-200">Canceled</span>
          )}
        </div>
        <h1 className="mt-4 text-4xl font-black">Event Details</h1>
        <p className="mt-2 text-2xl font-bold text-slate-200">{event.title}</p>
      </div>
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>
      <dl className="card divide-y divide-white/10">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-1 p-5 sm:grid-cols-[220px_1fr]">
            <dt className="font-semibold text-slate-300">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {isParticipant && isOpen && event.format === 'Workshop' && !hasActive && (
        <button className="btn-primary"
          onClick={() => act(() => api.post(`/registration/events/${code}/enter`, {}))}>
          {event.vacancies > 0 ? 'Request a place' : 'Join waiting list'}
        </button>
      )}
      {isParticipant && isOpen && event.format === 'Competition' && !status?.teamId && (
        <form className="card flex flex-wrap gap-3 p-6" onSubmit={async (e) => {
          e.preventDefault();
          const data = await act(() => api.post(`/registration/events/${code}/teams`, { name: teamName }));
          if (data) navigate('/my-teams');
        }}>
          <input className="input max-w-sm" required placeholder="Team name" value={teamName}
            onChange={(e) => setTeamName(e.target.value)} />
          <button className="btn-primary" type="submit">Form a team</button>
        </form>
      )}
      {isParticipant && status?.teamId && (
        <Link className="btn-primary" to="/my-teams">Manage my team for {code}</Link>
      )}
      {isParticipant && hasActive && (
        <Link className="btn-secondary" to="/my-entries">Review my entry</Link>
      )}
      {!user && isOpen && (
        <Link className="btn-primary" to="/register">Register to enter</Link>
      )}
      <div><Link className="btn-secondary" to="/events">Browse Events</Link></div>
    </div>
  );
}

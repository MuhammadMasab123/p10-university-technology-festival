import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import EventCard from '../components/EventCard';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';

export default function ParticipantDashboard() {
  const { user } = useAuth();
  const [events, setEvents] = useState([]);
  const [allowance, setAllowance] = useState(null);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/events', { params: { state: 'Open', sort: 'closing-asc' } })
      .then(({ data }) => setEvents(data.events))
      .catch((err) => setError(apiError(err)));
    api.get('/registration/my-entries')
      .then(({ data }) => setAllowance(data.allowance)).catch(() => {});
    api.get('/registration/my-notices')
      .then(({ data }) => setUnread(data.unreadCount)).catch(() => {});
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Participant Dashboard</h1>
        <FestivalClock />
      </div>
      <section className="card p-6">
        <h2 className="text-xl font-bold">Personal details</h2>
        <p className="mt-2 text-slate-300">
          {user.name} · {user.email} · {user.university} · Academic division {user.academicDivision}
        </p>
{allowance && (
          <p className="mt-2 text-slate-300">
            Confirmed entries: {allowance.used} of {allowance.limit} ·
            Remaining allowance: {allowance.remaining}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link className="btn-secondary" to="/my-entries">My Entries</Link>
          <Link className="btn-secondary" to="/my-teams">My Teams</Link>
          <Link className="btn-secondary" to="/invitations">Invitations</Link>
          <Link className="btn-secondary" to="/notices">Notices{unread ? ` (${unread} unread)` : ''}</Link>
          <Link className="btn-secondary" to="/profile">My Profile</Link>
        </div>
      </section>
      <Notice>{error}</Notice>
      <section>
        <h2 className="mb-5 text-2xl font-extrabold">Open events</h2>
        {events.length ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => <EventCard key={event.code} event={event} />)}
          </div>
        ) : <div className="card p-8 text-slate-300">No events are open right now.</div>}
      </section>
    </div>
  );
}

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
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/events', { params: { state: 'Open', sort: 'closing-asc' } })
      .then(({ data }) => setEvents(data.events))
      .catch((err) => setError(apiError(err)));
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
        <Link className="btn-secondary mt-4" to="/profile">My Profile</Link>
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

import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import FestivalClock from '../components/FestivalClock';

export default function JudgeDashboard() {
  const { user } = useAuth();
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Judge</h1>
        <FestivalClock />
      </div>
      <section className="card p-6">
        <h2 className="text-xl font-bold">Account identity</h2>
        <dl className="mt-4 space-y-2 text-slate-300">
          <div>Name: {user.name}</div>
          <div>Email: {user.email}</div>
          <div>University: {user.university}</div>
          <div>Academic division: {user.academicDivision}</div>
          <div>Role: {user.role}</div>
        </dl>
        <p className="mt-4 text-slate-300">
          Judges can view public festival pages and have no organizer or
          administrator privileges.
        </p>
        <Link className="btn-primary mt-5" to="/events">Browse Events</Link>
      </section>
    </div>
  );
}

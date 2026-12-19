import { Link } from 'react-router-dom';
import { CalendarClock, Ticket } from 'lucide-react';
import { formatDateTime, formatPKR, stateBadgeClass } from '../utils/format';

export default function EventCard({ event }) {
  return (
    <article className="card flex flex-col gap-3 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="badge">{event.code}</span>
        <span className="badge">{event.format}</span>
        <span className={`badge ${stateBadgeClass(event.state)}`}>{event.state}</span>
      </div>
      <h3 className="text-xl font-bold">
        <Link className="hover:text-accent" to={`/events/${event.code}`}>{event.title}</Link>
      </h3>
      <p className="inline-flex items-center gap-2 text-sm text-slate-300">
        <Ticket size={16} className="text-accent" /> Entry fee: {formatPKR(event.entryFee)}
      </p>
      <p className="inline-flex items-center gap-2 text-sm text-slate-300">
        <CalendarClock size={16} className="text-accent" /> Closing time: {formatDateTime(event.closingAt)}
      </p>
      <p className="text-sm text-slate-300">
        Vacancies: {event.vacancies ?? '—'} of {event.capacity} · Queue size: {event.queueSize ?? 0}
      </p>
      <Link className="btn-secondary mt-auto" to={`/events/${event.code}`}>View {event.code}</Link>
    </article>
  );
}

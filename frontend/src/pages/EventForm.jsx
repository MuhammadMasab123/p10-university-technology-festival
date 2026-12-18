import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import api, { apiError } from '../services/api';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';
import { isoToKarachiInput, karachiInputToISO } from '../utils/format';

export default function EventForm() {
  const { code } = useParams();
  const editing = Boolean(code);
  const navigate = useNavigate();
  const { register, handleSubmit, reset } = useForm({
    defaultValues: { format: 'Workshop', capacity: 20, entryFee: 0 }
  });
  const [event, setEvent] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!editing) return;
    api.get(`/events/${code}`)
      .then(({ data }) => {
        setEvent(data.event);
        reset({
          title: data.event.title,
          description: data.event.description,
          format: data.event.format,
          capacity: data.event.capacity,
          entryFee: data.event.entryFee,
          openingAt: isoToKarachiInput(data.event.openingAt),
          closingAt: isoToKarachiInput(data.event.closingAt)
        });
      })
      .catch((err) => setError(apiError(err)));
  }, [code, editing, reset]);

  async function onSubmit(values) {
    const payload = {
      ...values,
      capacity: Number(values.capacity),
      entryFee: Number(values.entryFee),
      openingAt: karachiInputToISO(values.openingAt),
      closingAt: karachiInputToISO(values.closingAt)
    };
    try {
      if (editing) {
        const { code: _ignored, ...update } = payload;
        await api.put(`/events/${code}`, update);
      } else {
        await api.post('/events', payload);
      }
      navigate('/organizer/events');
    } catch (err) { setError(apiError(err)); }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">{editing ? `Edit Event ${code}` : 'Create Event'}</h1>
        <FestivalClock />
      </div>
      {event && <p className="text-slate-300">State: {event.state}. Code {event.code} cannot be changed.</p>}
      <Notice>{error}</Notice>
      <form className="card grid gap-4 p-6 sm:grid-cols-2" onSubmit={handleSubmit(onSubmit)}>
        {!editing && (
          <label className="block">
            <span className="label">Code</span>
            <input
              className="input" required pattern="[A-Z0-9]+"
              title="Uppercase English letters and digits only"
              placeholder="ROBO1" {...register('code')}
            />
          </label>
        )}
        <label className="block">
          <span className="label">Title</span>
          <input className="input" required {...register('title')} />
        </label>
        <label className="block sm:col-span-2">
          <span className="label">Description</span>
          <textarea className="input" required rows={4} {...register('description')} />
        </label>
        <label className="block">
          <span className="label">Format</span>
          <select className="input" {...register('format')}>
            <option value="Workshop">Workshop</option>
            <option value="Competition">Competition</option>
          </select>
        </label>
        <label className="block">
          <span className="label">Capacity (entries, maximum 26)</span>
          <input className="input" type="number" required min={1} max={26} step={1} {...register('capacity')} />
          <span className="mt-1 block text-xs text-slate-400">
            One entry is a workshop attendee or a competition team.
          </span>
        </label>
        <label className="block">
          <span className="label">Entry fee (PKR, maximum 4,500)</span>
          <input className="input" type="number" required min={0} max={4500} step={1} {...register('entryFee')} />
        </label>
        <label className="block">
          <span className="label">Opening time (Asia/Karachi)</span>
          <input className="input" type="datetime-local" required step={60} {...register('openingAt')} />
        </label>
        <label className="block">
          <span className="label">Closing time (Asia/Karachi)</span>
          <input className="input" type="datetime-local" required step={60} {...register('closingAt')} />
          <span className="mt-1 block text-xs text-slate-400">
            Closing must be before 00:00 on the first festival date.
          </span>
        </label>
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <button className="btn-primary" type="submit">{editing ? 'Save' : 'Create Event'}</button>
          <Link className="btn-secondary" to="/organizer/events">Manage Events</Link>
        </div>
      </form>
    </div>
  );
}

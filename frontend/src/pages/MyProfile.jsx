import { useState } from 'react';
import { useForm } from 'react-hook-form';
import api, { apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';

export default function MyProfile() {
  const { user, updateUser } = useAuth();
  const { register, handleSubmit } = useForm({
    defaultValues: { name: user.name, university: user.university }
  });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function onSubmit(values) {
    try {
      const { data } = await api.patch('/auth/profile', values);
      updateUser(data.user);
      setMessage(data.message); setError('');
    } catch (err) { setError(apiError(err)); setMessage(''); }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">My Profile</h1>
        <FestivalClock />
      </div>
      <section className="card p-6 text-slate-300">
        <p>Email: {user.email}</p>
        <p>Academic division: {user.academicDivision}</p>
        <p>Role: {user.role}</p>
        <p className="mt-2 text-sm">Only name and university can be changed.</p>
      </section>
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>
      <form className="card space-y-4 p-6" onSubmit={handleSubmit(onSubmit)}>
        <label className="block">
          <span className="label">Name</span>
          <input className="input" required {...register('name')} />
        </label>
        <label className="block">
          <span className="label">University</span>
          <input className="input" required {...register('university')} />
        </label>
        <button className="btn-primary w-full" type="submit">Save</button>
      </form>
    </div>
  );
}

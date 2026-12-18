import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import api, { apiError } from '../services/api';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';

export default function Users() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const { register, handleSubmit, reset } = useForm({
    defaultValues: { role: 'Organizer', academicDivision: 'A' }
  });

  const load = useCallback(() => {
    const params = {};
    if (search.trim()) params.search = search.trim();
    if (role) params.role = role;
    api.get('/admin/users', { params })
      .then(({ data }) => setUsers(data.users))
      .catch((err) => setError(apiError(err)));
  }, [search, role]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function createUser(values) {
    try {
      const { data } = await api.post('/admin/users', values);
      setMessage(data.message); setError('');
      reset({ role: 'Organizer', academicDivision: 'A' });
      load();
    } catch (err) { setError(apiError(err)); setMessage(''); }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Users</h1>
        <FestivalClock />
      </div>
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>

      <form className="card grid gap-4 p-6 sm:grid-cols-2" onSubmit={handleSubmit(createUser)}>
        <h2 className="text-2xl font-extrabold sm:col-span-2">Create organizer or judge account</h2>
        <label className="block">
          <span className="label">Name</span>
          <input className="input" required {...register('name')} />
        </label>
        <label className="block">
          <span className="label">Email</span>
          <input className="input" type="email" required {...register('email')} />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input className="input" type="password" required minLength={8} {...register('password')} />
        </label>
        <label className="block">
          <span className="label">University</span>
          <input className="input" required {...register('university')} />
        </label>
        <label className="block">
          <span className="label">Academic division</span>
          <select className="input" {...register('academicDivision')}>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
          </select>
        </label>
        <label className="block">
          <span className="label">Role</span>
          <select className="input" {...register('role')}>
            <option value="Organizer">Organizer</option>
            <option value="Judge">Judge</option>
          </select>
        </label>
        <div className="sm:col-span-2">
          <button className="btn-primary" type="submit">Create User</button>
        </div>
      </form>

      <section className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Search by name or email</span>
            <input
              className="input" placeholder="Name or email" value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className="block">
            <span className="label">Role</span>
            <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="">All roles</option>
              <option value="Participant">Participant</option>
              <option value="Organizer">Organizer</option>
              <option value="Administrator">Administrator</option>
              <option value="Judge">Judge</option>
            </select>
          </label>
        </div>
        {users.length ? (
          <div className="space-y-3">
            {users.map((user) => (
              <article key={user.id} className="card flex flex-wrap justify-between gap-3 p-5">
                <div>
                  <h3 className="font-bold">{user.name}</h3>
                  <p className="text-sm text-slate-300">
                    {user.email} · {user.university} · Academic division {user.academicDivision}
                  </p>
                </div>
                <span className="badge">{user.role}</span>
              </article>
            ))}
          </div>
        ) : <div className="card p-8 text-slate-300">No users match.</div>}
      </section>
    </div>
  );
}

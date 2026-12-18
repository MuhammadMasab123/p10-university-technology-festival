import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useAuth } from '../context/AuthContext';
import { apiError } from '../services/api';
import Notice from '../components/Notice';

const HOME_BY_ROLE = {
  Participant: '/participant', Organizer: '/organizer',
  Administrator: '/admin', Judge: '/judge'
};

export default function Login() {
  const { register, handleSubmit } = useForm();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');

  async function onSubmit(values) {
    try {
      const user = await login(values);
      navigate(location.state?.from || HOME_BY_ROLE[user.role] || '/', { replace: true });
    } catch (err) { setError(apiError(err)); }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-4xl font-black">Sign In</h1>
      <Notice>{error}</Notice>
      <form className="card space-y-4 p-6" onSubmit={handleSubmit(onSubmit)}>
        <label className="block">
          <span className="label">Email</span>
          <input className="input" type="email" required {...register('email')} />
        </label>
        <label className="block">
          <span className="label">Password</span>
          <input className="input" type="password" required {...register('password')} />
        </label>
        <button className="btn-primary w-full" type="submit">Sign In</button>
      </form>
      <p className="text-slate-300">
        New participant? <Link className="text-accent underline" to="/register">Register</Link>
      </p>
    </div>
  );
}

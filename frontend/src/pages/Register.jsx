import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useAuth } from '../context/AuthContext';
import { apiError } from '../services/api';
import Notice from '../components/Notice';

export default function Register() {
  const { register, handleSubmit } = useForm({ defaultValues: { academicDivision: 'A' } });
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  async function onSubmit(values) {
    try {
      await registerAccount(values);
      navigate('/participant', { replace: true });
    } catch (err) { setError(apiError(err)); }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-4xl font-black">Register</h1>
      <p className="text-slate-300">Public registration creates a participant account.</p>
      <Notice>{error}</Notice>
      <form className="card space-y-4 p-6" onSubmit={handleSubmit(onSubmit)}>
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
        <button className="btn-primary w-full" type="submit">Register</button>
      </form>
      <p className="text-slate-300">
        Already registered? <Link className="text-accent underline" to="/sign-in">Sign In</Link>
      </p>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { apiError } from '../services/api';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';
import {
  formatDate, minutesToTime, scheduleLabel, SESSION_TIME_OPTIONS
} from '../utils/format';

export default function OrganizerProgram() {
  const { code } = useParams();
  const [venues, setVenues] = useState([]);
  const [festivalDates, setFestivalDates] = useState([]);
  const [allocation, setAllocation] = useState(null);
  const [form, setForm] = useState({ venueCode: '', festivalDay: '', sessionStartMin: 540, sessionEndMin: 600 });
  const [version, setVersion] = useState(null);
  const [conflicts, setConflicts] = useState([]);
  const [judgeEmails, setJudgeEmails] = useState(['', '', '']);
  const [attendance, setAttendance] = useState(null);
  const [decisions, setDecisions] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const applyAllocation = useCallback((data) => {
    setAllocation(data);
    const schedule = data?.schedule;
    setVersion(data?.version ?? schedule?.version ?? null);
    if (schedule) {
      setForm({
        venueCode: schedule.venueCode || '',
        festivalDay: schedule.festivalDay || '',
        sessionStartMin: schedule.sessionStartMin ?? 540,
        sessionEndMin: schedule.sessionEndMin ?? 600
      });
    }
    if (data?.judges?.length) {
      const emails = data.judges.map((j) => j.email || '');
      setJudgeEmails([emails[0] || '', emails[1] || '', emails[2] || '']);
    }
  }, []);

  const loadAttendance = useCallback(() => {
    api.get(`/program/events/${code}/attendance`)
      .then(({ data }) => {
        setAttendance(data);
        const next = {};
        (data.entries || []).forEach((entry) => (entry.members || []).forEach((m) => {
          next[`${entry.entryId}:${m.userId}`] = m.status || 'pending';
        }));
        setDecisions(next);
      })
      .catch(() => setAttendance(null));
  }, [code]);

  const load = useCallback(() => {
    api.get('/program')
      .then(({ data }) => {
        setVenues(data.venues || []);
        setFestivalDates(data.settings?.festivalDates || []);
        setForm((prev) => ({
          ...prev,
          venueCode: prev.venueCode || data.venues?.[0]?.code || '',
          festivalDay: prev.festivalDay || data.settings?.festivalDates?.[0] || ''
        }));
      })
      .catch((err) => setError(apiError(err)));
    api.get(`/program/events/${code}/allocation`)
      .then(({ data }) => applyAllocation(data))
      .catch((err) => setError(apiError(err)));
    loadAttendance();
  }, [code, applyAllocation, loadAttendance]);
  useEffect(load, [load]);

  async function act(fn, fallback) {
    try {
      const { data } = await fn();
      setMessage(data?.message || fallback);
      setError('');
      return data;
    } catch (err) {
      setError(apiError(err));
      setMessage('');
      return null;
    }
  }

  async function saveAllocation(e) {
    e.preventDefault();
    setConflicts([]);
    try {
      const { data } = await api.put(`/program/events/${code}/allocation`, {
        venueCode: form.venueCode,
        festivalDay: form.festivalDay,
        sessionStartMin: Number(form.sessionStartMin),
        sessionEndMin: Number(form.sessionEndMin),
        version
      });
      setMessage(data?.message || 'Allocation saved.');
      setError('');
      if (data?.schedule || data?.version != null) applyAllocation(data);
      else load();
    } catch (err) {
      setError(apiError(err));
      setMessage('');
      const body = err.response?.data || {};
      if (Array.isArray(body.conflicts)) setConflicts(body.conflicts);
      if (body.current) {
        // Someone else saved first: adopt the current version/schedule so a retry is informed.
        applyAllocation(body.current.schedule !== undefined || body.current.version !== undefined
          ? body.current
          : { schedule: body.current, version: body.current.version });
      }
    }
  }

  async function assignJudges(e) {
    e.preventDefault();
    const data = await act(
      () => api.post(`/program/events/${code}/judges`, {
        judgeEmails: judgeEmails.map((v) => v.trim()).filter(Boolean)
      }),
      'Judges assigned.'
    );
    if (data) load();
  }

  async function saveAttendance() {
    const list = [];
    (attendance?.entries || []).forEach((entry) => (entry.members || []).forEach((m) => {
      list.push({
        entryId: entry.entryId,
        userId: m.userId,
        status: decisions[`${entry.entryId}:${m.userId}`] || m.status || 'pending'
      });
    }));
    const data = await act(
      () => api.put(`/program/events/${code}/attendance`, { decisions: list }),
      'Attendance saved.'
    );
    if (data) loadAttendance();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="badge">{code}</span>
          <h1 className="mt-3 text-4xl font-black">Program &amp; Session</h1>
          <p className="mt-2 text-slate-300">
            Current allocation: {allocation ? scheduleLabel(allocation.schedule) : 'Loading…'}
            {allocation?.attendanceStatus ? ` · Attendance: ${allocation.attendanceStatus}` : ''}
          </p>
        </div>
        <FestivalClock />
      </div>
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>

      <form className="card space-y-4 p-6" onSubmit={saveAllocation}>
        <h2 className="text-2xl font-extrabold">Allocate venue and session</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Venue</span>
            <select
              className="input" required value={form.venueCode}
              onChange={(e) => setForm({ ...form, venueCode: e.target.value })}
            >
              <option value="">Select venue</option>
              {venues.map((v) => (
                <option key={v.code} value={v.code}>{v.name} ({v.code}) · {v.seats} seats</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Festival day</span>
            <select
              className="input" required value={form.festivalDay}
              onChange={(e) => setForm({ ...form, festivalDay: e.target.value })}
            >
              <option value="">Select day</option>
              {festivalDates.map((d) => <option key={d} value={d}>{formatDate(d)}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Session start</span>
            <select
              className="input" value={form.sessionStartMin}
              onChange={(e) => setForm({ ...form, sessionStartMin: Number(e.target.value) })}
            >
              {SESSION_TIME_OPTIONS.map((m) => <option key={m} value={m}>{minutesToTime(m)}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Session end</span>
            <select
              className="input" value={form.sessionEndMin}
              onChange={(e) => setForm({ ...form, sessionEndMin: Number(e.target.value) })}
            >
              {SESSION_TIME_OPTIONS.map((m) => <option key={m} value={m}>{minutesToTime(m)}</option>)}
            </select>
          </label>
        </div>
        {version != null && <p className="text-xs text-slate-400">Allocation version: {version}</p>}
        {conflicts.length > 0 && (
          <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
            <p className="font-bold">Scheduling conflicts</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {conflicts.map((c, i) => (
                <li key={i}>
                  {c.type}{c.eventCode ? ` · ${c.eventCode}` : ''}{c.detail ? ` — ${c.detail}` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
        <button className="btn-primary" type="submit">Save Allocation</button>
      </form>

      <form className="card space-y-4 p-6" onSubmit={assignJudges}>
        <h2 className="text-2xl font-extrabold">Assign judges</h2>
        <p className="text-sm text-slate-300">Competitions need exactly three judge accounts, by email.</p>
        {allocation?.judges?.length > 0 && (
          <p className="text-sm text-slate-300">
            Current: {allocation.judges.map((j) => `${j.name} (${j.email})`).join(', ')}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {judgeEmails.map((email, i) => (
            <label key={i} className="block">
              <span className="label">Judge {i + 1} email</span>
              <input
                className="input" type="email" required placeholder="judge@example.com" value={email}
                onChange={(e) => {
                  const next = [...judgeEmails];
                  next[i] = e.target.value;
                  setJudgeEmails(next);
                }}
              />
            </label>
          ))}
        </div>
        <button className="btn-primary" type="submit">Assign Judges</button>
      </form>

      <section className="card space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-extrabold">Attendance</h2>
          {attendance?.status && <span className="badge">{attendance.status}</span>}
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            className="btn-secondary"
            onClick={async () => {
              const data = await act(
                () => api.post(`/program/events/${code}/attendance/open`),
                'Attendance opened.'
              );
              if (data) loadAttendance();
            }}
          >
            Open Attendance
          </button>
          <button className="btn-secondary" onClick={saveAttendance} disabled={!attendance}>
            Save Decisions
          </button>
          <button
            className="btn-primary"
            onClick={async () => {
              const data = await act(
                () => api.post(`/program/events/${code}/attendance/finalize`),
                'Attendance finalized.'
              );
              if (data) { loadAttendance(); load(); }
            }}
          >
            Finalize Attendance
          </button>
        </div>
        {attendance?.entries?.length ? attendance.entries.map((entry) => (
          <article key={entry.entryId} className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="flex flex-wrap gap-2">
              <h3 className="font-bold">{entry.teamName || entry.entryId}</h3>
              <span className="badge">{entry.settled ? 'Settled' : 'Not settled'}</span>
            </div>
            <p className="mt-1 text-xs text-slate-400">Entry ID: {entry.entryId}</p>
            <div className="mt-3 space-y-2">
              {(entry.members || []).map((m) => {
                const key = `${entry.entryId}:${m.userId}`;
                return (
                  <div key={m.userId} className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm">{m.name}</span>
                    <select
                      className="input max-w-[180px]" aria-label={`Attendance for ${m.name}`}
                      value={decisions[key] || m.status || 'pending'}
                      onChange={(e) => setDecisions({ ...decisions, [key]: e.target.value })}
                    >
                      <option value="pending">Pending</option>
                      <option value="present">Present</option>
                      <option value="absent">Absent</option>
                    </select>
                  </div>
                );
              })}
            </div>
          </article>
        )) : <p className="text-slate-300">No attendance entries yet. Open attendance to begin.</p>}
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="text-2xl font-extrabold">Results</h2>
        <p className="text-sm text-slate-300">
          Publish rankings once judging is complete. Republishing creates a new version.
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            className="btn-primary"
            onClick={() => act(
              () => api.post(`/program/events/${code}/publish-results`),
              'Results published.'
            )}
          >
            Publish Results
          </button>
          <Link className="btn-secondary" to="/results">View Results</Link>
        </div>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link className="btn-secondary" to={`/organizer/events/${code}/entries`}>Entries {code}</Link>
        <Link className="btn-secondary" to="/organizer/events">Manage Events</Link>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';
import { scheduleLabel } from '../utils/format';

const CRITERIA = [['design', 'Design'], ['execution', 'Execution'], ['impact', 'Impact']];

export default function JudgeDashboard() {
  const { user } = useAuth();
  const [competitions, setCompetitions] = useState(null);
  const [scores, setScores] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    api.get('/program/judge/competitions')
      .then(({ data }) => {
        const list = data.competitions || [];
        setCompetitions(list);
        setScores((prev) => {
          const next = { ...prev };
          list.forEach((comp) => (comp.eligibleTeams || []).forEach((team) => {
            if (team.myEvaluation && !next[team.entryId]) {
              next[team.entryId] = {
                design: team.myEvaluation.design ?? '',
                execution: team.myEvaluation.execution ?? '',
                impact: team.myEvaluation.impact ?? ''
              };
            }
          }));
          return next;
        });
      })
      .catch((err) => setError(apiError(err)));
  }, []);
  useEffect(load, [load]);

  function setScore(entryId, field, value) {
    setScores((prev) => ({
      ...prev,
      [entryId]: { design: '', execution: '', impact: '', ...prev[entryId], [field]: value }
    }));
  }

  async function save(team, mode) {
    const s = scores[team.entryId] || {};
    const num = (v) => (v === '' || v == null ? null : Number(v));
    const payload = { design: num(s.design), execution: num(s.execution), impact: num(s.impact), mode };
    if (mode === 'submit' && [payload.design, payload.execution, payload.impact]
      .some((v) => v === null || Number.isNaN(v))) {
      setError('Enter Design, Execution and Impact scores before submitting.');
      setMessage('');
      return;
    }
    try {
      const { data } = await api.put(`/program/judge/evaluations/${team.entryId}`, payload);
      setMessage(data.message || (mode === 'submit' ? 'Evaluation submitted.' : 'Draft saved.'));
      setError('');
      load();
    } catch (err) { setError(apiError(err)); setMessage(''); }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-4xl font-black">Judge</h1>
          <p className="mt-2 text-slate-300">{user.name} · {user.email} · {user.role}</p>
        </div>
        <FestivalClock />
      </div>
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>

      {competitions === null ? (
        <div className="card p-8">Loading your assigned competitions…</div>
      ) : competitions.length ? competitions.map((comp) => (
        <section key={comp.eventCode} className="card space-y-5 p-6">
          <div>
            <div className="flex flex-wrap gap-2">
              <span className="badge">{comp.eventCode}</span>
              {comp.attendanceStatus && <span className="badge">Attendance: {comp.attendanceStatus}</span>}
            </div>
            <h2 className="mt-3 text-2xl font-bold">
              <Link className="hover:text-accent" to={`/events/${comp.eventCode}`}>{comp.title}</Link>
            </h2>
            <p className="mt-1 text-sm text-slate-300">Session: {scheduleLabel(comp.schedule)}</p>
            {comp.progress && (
              <p className="mt-1 text-sm text-slate-300">
                Progress: {comp.progress.submitted ?? 0} submitted · {comp.progress.drafts ?? 0} drafts
                {' '}of {comp.progress.totalEligible ?? 0} eligible teams
              </p>
            )}
          </div>

          {(comp.eligibleTeams || []).length ? (comp.eligibleTeams || []).map((team) => {
            const s = scores[team.entryId] || {};
            return (
              <article key={team.entryId} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold">{team.teamName || team.entryId}</h3>
                  {team.myEvaluation?.status && <span className="badge">{team.myEvaluation.status}</span>}
                  {!team.qualified && (
                    <span className="badge border-rose-400/40 bg-rose-400/10 text-rose-200">Not eligible</span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">Entry ID: {team.entryId}</p>
                {!team.qualified ? (
                  <p className="mt-2 text-sm text-rose-200">
                    {team.exclusionReason || 'This team is not eligible for evaluation.'}
                  </p>
                ) : (
                  <>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      {CRITERIA.map(([field, label]) => (
                        <label key={field} className="block">
                          <span className="label">{label}</span>
                          <input
                            className="input" type="number" min="0" step="0.1" inputMode="decimal"
                            aria-label={`${label} score for ${team.teamName || team.entryId}`}
                            value={s[field] ?? ''}
                            onChange={(e) => setScore(team.entryId, field, e.target.value)}
                          />
                        </label>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button className="btn-secondary" onClick={() => save(team, 'draft')}>Save Draft</button>
                      <button className="btn-primary" onClick={() => save(team, 'submit')}>Submit</button>
                    </div>
                  </>
                )}
              </article>
            );
          }) : <p className="text-slate-300">No eligible teams yet.</p>}
        </section>
      )) : (
        <div className="card p-8 text-slate-300">
          No competitions assigned yet. An organizer assigns judges by email.
          {' '}<Link className="text-accent underline" to="/events">Browse Events</Link>
        </div>
      )}
    </div>
  );
}

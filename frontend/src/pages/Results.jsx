import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import Notice from '../components/Notice';
import FestivalClock from '../components/FestivalClock';
import { formatDateTime } from '../utils/format';

const two = (v) => (v === null || v === undefined || Number.isNaN(Number(v)) ? '—' : Number(v).toFixed(2));

export default function Results() {
  const { user } = useAuth();
  const isParticipant = user?.role === 'Participant';
  const [competitions, setCompetitions] = useState(null);
  const [code, setCode] = useState('');
  const [version, setVersion] = useState('');
  const [result, setResult] = useState(null);
  const [appeal, setAppeal] = useState({ entryId: '', criterion: 'design', grounds: '' });
  const [myAppeals, setMyAppeals] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    api.get('/program/results')
      .then(({ data }) => {
        const list = data.competitions || [];
        setCompetitions(list);
        if (list.length) setCode((prev) => prev || list[0].eventCode);
      })
      .catch((err) => { setError(apiError(err)); setCompetitions([]); });
  }, []);

  const selected = (competitions || []).find((c) => c.eventCode === code);
  const versions = result?.versions || selected?.versions || [];

  const loadResult = useCallback(() => {
    if (!code) { setResult(null); return; }
    const params = version ? { version } : {};
    api.get(`/program/results/${code}`, { params })
      .then(({ data }) => { setResult(data); setError(''); })
      .catch((err) => { setError(apiError(err)); setResult(null); });
  }, [code, version]);
  useEffect(loadResult, [loadResult]);

  const loadAppeals = useCallback(() => {
    if (!isParticipant) return;
    api.get('/program/my-appeals')
      .then(({ data }) => setMyAppeals(Array.isArray(data) ? data : data.appeals || []))
      .catch(() => {});
  }, [isParticipant]);
  useEffect(loadAppeals, [loadAppeals]);

  async function submitAppeal(e) {
    e.preventDefault();
    try {
      const { data } = await api.post(`/program/events/${code}/appeals`, appeal);
      setMessage(data.message || 'Appeal submitted.');
      setError('');
      setAppeal({ entryId: '', criterion: 'design', grounds: '' });
      loadAppeals();
    } catch (err) {
      setError(apiError(err));
      setMessage('');
    }
  }

  const rankings = result?.rankings || [];
  const appealDeadline = result?.appealDeadline || selected?.appealDeadline;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-4xl font-black">Results</h1>
          <p className="mt-2 text-slate-300">Published competition rankings.</p>
        </div>
        <FestivalClock />
      </div>
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>

      {competitions === null ? (
        <div className="card p-8">Loading results…</div>
      ) : competitions.length ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Competition</span>
              <select
                className="input" value={code}
                onChange={(e) => { setCode(e.target.value); setVersion(''); setResult(null); }}
              >
                {competitions.map((c) => (
                  <option key={c.eventCode} value={c.eventCode}>{c.eventCode} — {c.title}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">Ranking version</span>
              <select className="input" value={version} onChange={(e) => setVersion(e.target.value)}>
                <option value="">Latest</option>
                {versions.map((v) => <option key={v} value={v}>Version {v}</option>)}
              </select>
            </label>
          </div>

          <section className="card space-y-4 p-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge">{code}</span>
              {result?.version != null && <span className="badge">Version {result.version}</span>}
              {selected?.firstPublishedAt && (
                <span className="text-sm text-slate-300">
                  First published: {formatDateTime(selected.firstPublishedAt)}
                </span>
              )}
              {appealDeadline && (
                <span className="text-sm text-slate-300">Appeal deadline: {formatDateTime(appealDeadline)}</span>
              )}
            </div>
            {rankings.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-slate-400">
                      <th className="py-2 pr-3">Rank</th>
                      <th className="py-2 pr-3">Team</th>
                      <th className="py-2 pr-3">Total</th>
                      <th className="py-2 pr-3">Design avg</th>
                      <th className="py-2 pr-3">Execution avg</th>
                      <th className="py-2">Impact avg</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rankings.map((r) => (
                      <tr key={r.entryId} className="border-b border-white/5">
                        <td className="py-2 pr-3 font-bold">{r.rank}</td>
                        <td className="py-2 pr-3">{r.teamName || r.entryId}</td>
                        <td className="py-2 pr-3">{two(r.total)}</td>
                        <td className="py-2 pr-3">{two(r.designAvg)}</td>
                        <td className="py-2 pr-3">{two(r.executionAvg)}</td>
                        <td className="py-2">{two(r.impactAvg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-slate-300">No rankings for this version yet.</p>}
            <Link className="btn-secondary" to={`/events/${code}`}>View {code}</Link>
          </section>

          {isParticipant && (
            <form className="card space-y-4 p-6" onSubmit={submitAppeal}>
              <h2 className="text-2xl font-extrabold">Appeal a result</h2>
              <p className="text-sm text-slate-300">Team captains may appeal one criterion for their entry.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">Entry (team)</span>
                  {rankings.length ? (
                    <select
                      className="input" required value={appeal.entryId}
                      onChange={(e) => setAppeal({ ...appeal, entryId: e.target.value })}
                    >
                      <option value="">Select your entry</option>
                      {rankings.map((r) => (
                        <option key={r.entryId} value={r.entryId}>
                          {r.teamName || r.entryId} ({r.entryId})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="input" required placeholder="Entry ID" value={appeal.entryId}
                      onChange={(e) => setAppeal({ ...appeal, entryId: e.target.value })}
                    />
                  )}
                </label>
                <label className="block">
                  <span className="label">Criterion</span>
                  <select
                    className="input" value={appeal.criterion}
                    onChange={(e) => setAppeal({ ...appeal, criterion: e.target.value })}
                  >
                    <option value="design">Design</option>
                    <option value="execution">Execution</option>
                    <option value="impact">Impact</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="label">Grounds</span>
                <textarea
                  className="input" required rows={3} placeholder="Why should this score be reviewed?"
                  value={appeal.grounds} onChange={(e) => setAppeal({ ...appeal, grounds: e.target.value })}
                />
              </label>
              <button className="btn-primary" type="submit">Submit Appeal</button>
            </form>
          )}

          {isParticipant && myAppeals.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-2xl font-extrabold">My appeals</h2>
              {myAppeals.map((a) => (
                <article key={a.id || `${a.eventCode}-${a.entryId}-${a.criterion}`} className="card space-y-1 p-5">
                  <div className="flex flex-wrap gap-2">
                    <span className="badge">{a.eventCode}</span>
                    <span className="badge">{a.criterion}</span>
                    {a.status && <span className="badge">{a.status}</span>}
                  </div>
                  {a.teamName && <p className="font-semibold">{a.teamName}</p>}
                  <p className="text-sm text-slate-300">{a.grounds}</p>
                  {a.reason && <p className="text-sm text-slate-300">Ruling: {a.reason}</p>}
                </article>
              ))}
            </section>
          )}
        </>
      ) : (
        <div className="card p-8 text-slate-300">No results have been published yet.</div>
      )}
    </div>
  );
}

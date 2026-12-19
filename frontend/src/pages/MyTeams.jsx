import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';

export default function MyTeams() {
  const { user } = useAuth();
  const [teams, setTeams] = useState(null);
  const [emails, setEmails] = useState({});
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const load = useCallback(() => {
    api.get('/registration/my-teams').then(({ data }) => setTeams(data.teams))
      .catch((err) => setError(apiError(err)));
  }, []);
  useEffect(load, [load]);

  async function act(fn, ok) {
    try { const { data } = await fn(); setMessage(data.message || ok); setError(''); load(); }
    catch (err) { setError(apiError(err)); setMessage(''); }
  }
  if (!teams) return <div className="card p-8">Loading my teams…</div>;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">My Teams</h1><FestivalClock />
      </div>
      <Notice>{error}</Notice><Notice type="success">{message}</Notice>
      {teams.length ? teams.map((team) => {
        const isCaptain = String(team.captain.id) === String(user.id);
        return (
          <article key={team._id} className="card space-y-4 p-6">
            <div className="flex flex-wrap gap-2">
              <span className="badge">{team.eventCode}</span>
              <span className="badge">{team.eventState}</span>
              <span className="badge">Registration: {team.registrationStatus}</span>
              {team.locked && <span className="badge">Roster locked</span>}
            </div>
            <h2 className="text-2xl font-bold">{team.name}</h2>
            <p className="text-slate-300">Captain: {team.captain.name} ({team.captain.email})</p>
            <div>
              <h3 className="font-bold">Accepted roster ({team.roster.length}/5)</h3>
              <ul className="mt-1 list-disc pl-5 text-slate-300">
                {team.roster.map((m) => (
                  <li key={m.id}>{m.name} · {m.email} · Division {m.academicDivision}
                    {isCaptain && !team.locked && String(m.id) !== String(user.id) && (
                      <button className="btn-secondary ml-3 !px-3 !py-1 text-xs"
                        onClick={() => act(() => api.post(`/registration/teams/${team._id}/transfer-captaincy`, { memberId: m.id }))}>
                        Make captain
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-bold">Outstanding invitations</h3>
              {team.outstandingInvitations.length ? (
                <ul className="mt-1 space-y-1 text-slate-300">
                  {team.outstandingInvitations.map((inv) => (
                    <li key={inv.id}>{inv.recipient?.name} · {inv.recipient?.email}
                      {isCaptain && (
                        <button className="btn-secondary ml-3 !px-3 !py-1 text-xs"
                          onClick={() => act(() => api.post(`/registration/invitations/${inv.id}/revoke`))}>
                          Revoke
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : <p className="text-slate-400">None</p>}
            </div>
            {isCaptain && !team.locked && (
              <form className="flex flex-wrap gap-3" onSubmit={(e) => {
                e.preventDefault();
                act(() => api.post(`/registration/teams/${team._id}/invitations`, { email: emails[team._id] || '' }));
              }}>
                <input className="input max-w-sm" type="email" required placeholder="Invite by email"
                  value={emails[team._id] || ''}
                  onChange={(e) => setEmails({ ...emails, [team._id]: e.target.value })} />
                <button className="btn-primary" type="submit">Invite</button>
              </form>
            )}
            <div className="flex flex-wrap gap-3">
              {isCaptain && !team.locked && (
                <button className="btn-primary"
                  onClick={() => act(() => api.post(`/registration/teams/${team._id}/enter`, {}))}>
                  Enter team in {team.eventCode}
                </button>
              )}
              {!team.locked && (
                <button className="btn-secondary"
                  onClick={() => act(() => api.post(`/registration/teams/${team._id}/leave`))}>
                  Leave team
                </button>
              )}
              <Link className="btn-secondary" to={`/events/${team.eventCode}`}>View {team.eventCode}</Link>
            </div>
          </article>
        );
      }) : <div className="card p-8 text-slate-300">No teams yet. Open a competition to form a team.</div>}
    </div>
  );
}

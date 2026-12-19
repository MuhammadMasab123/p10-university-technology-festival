import { useCallback, useEffect, useState } from 'react';
import api, { apiError } from '../services/api';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';
import { formatDateTime } from '../utils/format';

function Row({ inv, act }) {
  return (
    <article className="card space-y-2 p-5">
      <div className="flex flex-wrap gap-2">
        <span className="badge">{inv.eventCode}</span>
        <span className="badge">Team {inv.teamName}</span>
        <span className="badge">{inv.status}</span>
      </div>
      <p className="text-sm text-slate-300">
        From {inv.sender?.name} ({inv.sender?.email}) to {inv.recipient?.name} ({inv.recipient?.email})
        {' '}· {formatDateTime(inv.createdAtFestival)}
        {inv.respondedAtFestival && <> · Outcome time: {formatDateTime(inv.respondedAtFestival)}</>}
      </p>
      {inv.direction === 'received' && inv.status === 'pending' && (
        <div className="flex gap-3">
          <button className="btn-primary" onClick={() => act(inv, 'accept')}>Accept</button>
          <button className="btn-secondary" onClick={() => act(inv, 'decline')}>Decline</button>
        </div>
      )}
      {inv.direction === 'sent' && inv.status === 'pending' && (
        <button className="btn-secondary" onClick={() => act(inv, 'revoke')}>Revoke</button>
      )}
    </article>
  );
}

export default function Invitations() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const load = useCallback(() => {
    api.get('/registration/my-invitations').then(({ data: d }) => setData(d))
      .catch((err) => setError(apiError(err)));
  }, []);
  useEffect(load, [load]);
  async function act(inv, action) {
    try {
      const { data: d } = await api.post(`/registration/invitations/${inv._id}/${action}`);
      setMessage(d.message); setError(''); load();
    } catch (err) { setError(apiError(err)); }
  }
  if (!data) return <div className="card p-8">Loading invitations…</div>;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Invitations</h1><FestivalClock />
      </div>
      <Notice>{error}</Notice><Notice type="success">{message}</Notice>
      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">Received</h2>
        {data.received.length ? data.received.map((inv) => <Row key={inv._id} inv={inv} act={act} />)
          : <div className="card p-6 text-slate-300">No invitations received.</div>}
      </section>
      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold">Sent</h2>
        {data.sent.length ? data.sent.map((inv) => <Row key={inv._id} inv={inv} act={act} />)
          : <div className="card p-6 text-slate-300">No invitations sent.</div>}
      </section>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import api, { apiError } from '../services/api';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';
import { formatDateTime } from '../utils/format';

export default function Notices() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    api.get('/registration/my-notices').then(({ data: d }) => setData(d))
      .catch((err) => setError(apiError(err)));
  }, []);
  useEffect(load, [load]);
  async function markRead(id) {
    try { await api.patch(`/registration/my-notices/${id}/read`); load(); }
    catch (err) { setError(apiError(err)); }
  }
  async function markAll() {
    try { await api.patch('/registration/my-notices/read-all'); load(); }
    catch (err) { setError(apiError(err)); }
  }
  if (!data) return <div className="card p-8">Loading notices…</div>;
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Notices</h1><FestivalClock />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <p className="text-slate-300">{data.unreadCount} unread</p>
        {data.unreadCount > 0 && <button className="btn-secondary" onClick={markAll}>Mark all as read</button>}
      </div>
      <Notice>{error}</Notice>
      <section className="space-y-4">
        {data.notices.length ? data.notices.map((notice) => (
          <article key={notice._id} className={`card space-y-2 p-5 ${notice.read ? 'opacity-70' : ''}`}>
            <div className="flex flex-wrap gap-2">
              {notice.eventCode && <span className="badge">{notice.eventCode}</span>}
              <span className="badge">{notice.type}</span>
              <span className="badge">{notice.read ? 'Read' : 'Unread'}</span>
            </div>
            <p>{notice.message}</p>
            <p className="text-sm text-slate-400">{formatDateTime(notice.createdAtFestival)}</p>
            {!notice.read && (
              <button className="btn-secondary" onClick={() => markRead(notice._id)}>Mark as read</button>
            )}
          </article>
        )) : <div className="card p-8 text-slate-300">No notices yet.</div>}
      </section>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import api, { apiError } from '../services/api';
import Notice from '../components/Notice';
import FestivalClock from '../components/FestivalClock';
import StatementCard from '../components/StatementCard';

export default function Statements() {
  const [statements, setStatements] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(() => {
    api.get('/program/my-statements')
      .then(({ data }) => setStatements(data.statements || []))
      .catch((err) => setError(apiError(err)));
  }, []);
  useEffect(load, [load]);

  async function pay(entryId, reference) {
    try {
      const { data } = await api.post(`/program/entries/${entryId}/payments`, { reference });
      setMessage(data.message || 'Payment reference submitted for verification.');
      setError('');
      load();
    } catch (err) {
      setError(apiError(err));
      setMessage('');
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-4xl font-black">My Statements</h1>
          <p className="mt-2 text-slate-300">Charges, verified payments, balances and refunds for your entries.</p>
        </div>
        <FestivalClock />
      </div>
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>
      {statements === null ? (
        <div className="card p-8">Loading statements…</div>
      ) : statements.length ? (
        <div className="space-y-5">
          {statements.map((s) => (
            <StatementCard key={s.invoiceId || s.entryId} statement={s} onPay={pay} />
          ))}
        </div>
      ) : (
        <div className="card p-8 text-slate-300">No statements yet. Confirmed entries will appear here.</div>
      )}
    </div>
  );
}

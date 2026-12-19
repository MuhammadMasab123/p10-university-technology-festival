import { useState } from 'react';
import { formatPKR } from '../utils/format';

// One invoice statement. If onPay is given and balance > 0, shows a pay form
// that submits a payment reference for this entry.
export default function StatementCard({ statement: s, onPay }) {
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  if (!s) return null;
  const payments = s.payments || [];
  const installments = s.installments || [];

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await onPay(s.entryId, reference.trim());
      setReference('');
    } finally {
      setBusy(false);
    }
  }

  const rows = [
    ['Invoice', s.invoiceId],
    ['Entry', s.entryId],
    ['Original fee', formatPKR(s.originalFee)],
    ['Discount', `${s.discountPercent ?? 0}% (${formatPKR(s.discountAmount)})`],
    ['Charge', formatPKR(s.charge)],
    ['Verified amount', formatPKR(s.verifiedAmount)],
    ['Balance', formatPKR(s.balance)],
    ['Refund entitlement', formatPKR(s.refundEntitlement)],
    ['Refunds paid', formatPKR(s.refundsPaid)],
    ['Refund due', formatPKR(s.refundDue)],
    ['Status', s.status]
  ];

  return (
    <article className="card space-y-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="badge">{s.eventCode}</span>
        {s.teamName && <span className="badge">Team {s.teamName}</span>}
        {s.status && <span className="badge">{s.status}</span>}
      </div>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b border-white/5 pb-1">
            <dt className="text-slate-400">{label}</dt>
            <dd className="text-right font-medium">{value ?? '—'}</dd>
          </div>
        ))}
      </dl>

      {payments.length > 0 && (
        <div>
          <h3 className="mb-2 font-bold">Payments</h3>
          <ul className="space-y-1 text-sm text-slate-300">
            {payments.map((p, i) => (
              <li key={p.reference || i}>
                {p.reference} · {formatPKR(p.amount)} · {p.status}
                {p.rejectionReason ? ` · Rejected: ${p.rejectionReason}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}
      {installments.length > 0 && (
        <div>
          <h3 className="mb-2 font-bold">Refund installments</h3>
          <ul className="space-y-1 text-sm text-slate-300">
            {installments.map((inst, i) => (
              <li key={inst.transactionId || i}>
                {inst.transactionId} · {formatPKR(inst.amount)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {onPay && Number(s.balance) > 0 && (
        <form className="flex flex-wrap gap-3" onSubmit={submit}>
          <input
            className="input max-w-sm" required placeholder="Payment reference"
            aria-label={`Payment reference for ${s.eventCode}`}
            value={reference} onChange={(e) => setReference(e.target.value)}
          />
          <button className="btn-primary" type="submit" disabled={busy}>
            {busy ? 'Submitting…' : 'Submit payment'}
          </button>
        </form>
      )}
    </article>
  );
}

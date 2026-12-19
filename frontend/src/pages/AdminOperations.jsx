import { useCallback, useEffect, useState } from 'react';
import api, { apiError } from '../services/api';
import FestivalClock from '../components/FestivalClock';
import Notice from '../components/Notice';
import StatementCard from '../components/StatementCard';
import { formatDateTime, formatPKR } from '../utils/format';

const isDone = (status) => /verified|rejected|approved/i.test(String(status || ''));

export default function AdminOperations() {
  const [venues, setVenues] = useState([]);
  const [venueForm, setVenueForm] = useState({ code: '', name: '', seats: '' });
  const [venueEdits, setVenueEdits] = useState({});
  const [payments, setPayments] = useState([]);
  const [paymentStatus, setPaymentStatus] = useState('');
  const [rejectReasons, setRejectReasons] = useState({});
  const [refund, setRefund] = useState({ invoiceId: '', transactionId: '', amount: '' });
  const [lookup, setLookup] = useState({ entryId: '', reference: '' });
  const [lookupResults, setLookupResults] = useState(null);
  const [reportFilters, setReportFilters] = useState({ organizer: '', event: '' });
  const [report, setReport] = useState(null);
  const [cancel, setCancel] = useState({ code: '', reason: '' });
  const [appeals, setAppeals] = useState([]);
  const [rulings, setRulings] = useState({});
  const [auditFilters, setAuditFilters] = useState({ event: '', action: '' });
  const [auditLogs, setAuditLogs] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const fail = (err) => { setError(apiError(err)); setMessage(''); };
  const ok = (data, fallback) => { setMessage(data?.message || fallback); setError(''); };

  const loadVenues = useCallback(() => {
    api.get('/program/venues')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : data.venues || [];
        setVenues(list);
        setVenueEdits(Object.fromEntries(list.map((v) => [v.code, { name: v.name, seats: v.seats }])));
      })
      .catch(fail);
  }, []);

  const loadPayments = useCallback(() => {
    const params = paymentStatus ? { status: paymentStatus } : {};
    api.get('/program/admin/payments', { params })
      .then(({ data }) => setPayments(data.payments || []))
      .catch(fail);
  }, [paymentStatus]);

  const loadAppeals = useCallback(() => {
    api.get('/program/admin/appeals')
      .then(({ data }) => setAppeals(data.appeals || []))
      .catch(fail);
  }, []);

  useEffect(loadVenues, [loadVenues]);
  useEffect(loadPayments, [loadPayments]);
  useEffect(loadAppeals, [loadAppeals]);

  async function createVenue(e) {
    e.preventDefault();
    try {
      const { data } = await api.post('/program/venues', {
        code: venueForm.code.trim(), name: venueForm.name.trim(), seats: Number(venueForm.seats)
      });
      ok(data, 'Venue created.');
      setVenueForm({ code: '', name: '', seats: '' });
      loadVenues();
    } catch (err) { fail(err); }
  }

  async function updateVenue(code) {
    const edit = venueEdits[code] || {};
    try {
      const { data } = await api.put(`/program/venues/${code}`, {
        name: edit.name, seats: Number(edit.seats)
      });
      ok(data, `Venue ${code} updated.`);
      loadVenues();
    } catch (err) { fail(err); }
  }

  async function verifyPayment(id) {
    try {
      const { data } = await api.post(`/program/admin/payments/${id}/verify`);
      ok(data, 'Payment verified.');
      loadPayments();
    } catch (err) { fail(err); }
  }

  async function rejectPayment(id) {
    try {
      const { data } = await api.post(`/program/admin/payments/${id}/reject`, {
        reason: (rejectReasons[id] || '').trim()
      });
      ok(data, 'Payment rejected.');
      loadPayments();
    } catch (err) { fail(err); }
  }

  async function submitRefund(e) {
    e.preventDefault();
    try {
      const { data } = await api.post(`/program/admin/invoices/${refund.invoiceId.trim()}/refunds`, {
        transactionId: refund.transactionId.trim(), amount: Number(refund.amount)
      });
      ok(data, 'Refund installment recorded.');
      setRefund({ invoiceId: '', transactionId: '', amount: '' });
    } catch (err) { fail(err); }
  }

  async function lookupStatement(e) {
    e.preventDefault();
    const params = {};
    if (lookup.entryId.trim()) params.entryId = lookup.entryId.trim();
    if (lookup.reference.trim()) params.reference = lookup.reference.trim();
    try {
      const { data } = await api.get('/program/admin/statement', { params });
      setLookupResults(data.statements || []);
      setError('');
    } catch (err) { fail(err); setLookupResults([]); }
  }

  async function loadReport(e) {
    e.preventDefault();
    const params = {};
    if (reportFilters.organizer.trim()) params.organizer = reportFilters.organizer.trim();
    if (reportFilters.event.trim()) params.event = reportFilters.event.trim();
    try {
      const { data } = await api.get('/program/admin/reports', { params });
      setReport(data);
      setError('');
    } catch (err) { fail(err); }
  }

  async function cancelEvent(e) {
    e.preventDefault();
    try {
      const { data } = await api.post(
        `/program/admin/events/${cancel.code.trim()}/cancel`, { reason: cancel.reason.trim() });
      ok(data, `Event ${cancel.code.trim()} canceled.`);
      setCancel({ code: '', reason: '' });
    } catch (err) { fail(err); }
  }

  function rulingFor(appeal) {
    return rulings[appeal.id] || {
      decision: 'accepted', reason: '', certifiedScore: '',
      rankingVersion: appeal.currentVersion ?? appeal.rankingVersionAtSubmission ?? ''
    };
  }

  async function ruleAppeal(appeal) {
    const r = rulingFor(appeal);
    const payload = { decision: r.decision, reason: r.reason.trim() };
    if (r.certifiedScore !== '') payload.certifiedScore = Number(r.certifiedScore);
    if (r.rankingVersion !== '') payload.rankingVersion = Number(r.rankingVersion);
    try {
      const { data } = await api.post(`/program/admin/appeals/${appeal.id}/rule`, payload);
      ok(data, 'Appeal ruled.');
      loadAppeals();
    } catch (err) { fail(err); }
  }

  async function loadAudit(e) {
    e.preventDefault();
    const params = {};
    if (auditFilters.event.trim()) params.event = auditFilters.event.trim();
    if (auditFilters.action.trim()) params.action = auditFilters.action.trim();
    try {
      const { data } = await api.get('/program/admin/audit', { params });
      setAuditLogs(data.logs || []);
      setError('');
    } catch (err) { fail(err); setAuditLogs([]); }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-black">Admin Operations</h1>
        <FestivalClock />
      </div>
      <Notice>{error}</Notice>
      <Notice type="success">{message}</Notice>

      <section className="card space-y-4 p-6">
        <h2 className="text-2xl font-extrabold">Venues</h2>
        <form className="grid gap-3 sm:grid-cols-[1fr_2fr_1fr_auto]" onSubmit={createVenue}>
          <input className="input" required placeholder="Code" aria-label="Venue code"
            value={venueForm.code} onChange={(e) => setVenueForm({ ...venueForm, code: e.target.value })} />
          <input className="input" required placeholder="Name" aria-label="Venue name"
            value={venueForm.name} onChange={(e) => setVenueForm({ ...venueForm, name: e.target.value })} />
          <input className="input" required type="number" min="1" placeholder="Seats" aria-label="Venue seats"
            value={venueForm.seats} onChange={(e) => setVenueForm({ ...venueForm, seats: e.target.value })} />
          <button className="btn-primary" type="submit">Add Venue</button>
        </form>
        {venues.length ? venues.map((v) => (
          <div key={v.code} className="grid items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 sm:grid-cols-[auto_2fr_1fr_auto]">
            <span className="badge">{v.code}</span>
            <input className="input" aria-label={`Name for ${v.code}`}
              value={venueEdits[v.code]?.name ?? v.name}
              onChange={(e) => setVenueEdits({ ...venueEdits, [v.code]: { ...venueEdits[v.code], name: e.target.value } })} />
            <input className="input" type="number" min="1" aria-label={`Seats for ${v.code}`}
              value={venueEdits[v.code]?.seats ?? v.seats}
              onChange={(e) => setVenueEdits({ ...venueEdits, [v.code]: { ...venueEdits[v.code], seats: e.target.value } })} />
            <button className="btn-secondary" onClick={() => updateVenue(v.code)}>Save {v.code}</button>
          </div>
        )) : <p className="text-slate-300">No venues yet.</p>}
      </section>

      <section className="card space-y-4 p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-2xl font-extrabold">Payments</h2>
          <label className="block min-w-52">
            <span className="label">Status filter</span>
            <select className="input" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
        </div>
        {payments.length ? payments.map((p) => (
          <article key={p.id} className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
            <div className="flex flex-wrap gap-2">
              <span className="badge">{p.eventCode}</span>
              <span className="badge">{p.status}</span>
              {p.verifiedBeforeCancellation && <span className="badge">Verified before cancellation</span>}
              {p.awaitingAtCancellation && <span className="badge">Awaiting at cancellation</span>}
            </div>
            <p className="text-sm text-slate-300">
              Reference: {p.reference} · Amount: {formatPKR(p.amount)} · Entry: {p.entryId}
              {p.rejectionReason ? ` · Rejection reason: ${p.rejectionReason}` : ''}
            </p>
            {!isDone(p.status) && (
              <div className="flex flex-wrap gap-3">
                <button className="btn-primary" onClick={() => verifyPayment(p.id)}>Verify</button>
                <input className="input max-w-sm" placeholder="Rejection reason"
                  aria-label={`Rejection reason for ${p.reference}`}
                  value={rejectReasons[p.id] || ''}
                  onChange={(e) => setRejectReasons({ ...rejectReasons, [p.id]: e.target.value })} />
                <button className="btn-secondary" onClick={() => rejectPayment(p.id)}>Reject</button>
              </div>
            )}
          </article>
        )) : <p className="text-slate-300">No payments match this filter.</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <form className="card space-y-4 p-6" onSubmit={submitRefund}>
          <h2 className="text-2xl font-extrabold">Record refund installment</h2>
          <label className="block"><span className="label">Invoice ID</span>
            <input className="input" required value={refund.invoiceId}
              onChange={(e) => setRefund({ ...refund, invoiceId: e.target.value })} /></label>
          <label className="block"><span className="label">Transaction ID</span>
            <input className="input" required value={refund.transactionId}
              onChange={(e) => setRefund({ ...refund, transactionId: e.target.value })} /></label>
          <label className="block"><span className="label">Amount (PKR)</span>
            <input className="input" required type="number" min="0" step="any" value={refund.amount}
              onChange={(e) => setRefund({ ...refund, amount: e.target.value })} /></label>
          <button className="btn-primary" type="submit">Record Refund</button>
        </form>

        <form className="card space-y-4 p-6" onSubmit={cancelEvent}>
          <h2 className="text-2xl font-extrabold">Cancel event</h2>
          <label className="block"><span className="label">Event code</span>
            <input className="input" required placeholder="e.g. HACK2" value={cancel.code}
              onChange={(e) => setCancel({ ...cancel, code: e.target.value })} /></label>
          <label className="block"><span className="label">Cancellation reason</span>
            <textarea className="input" required rows={3} value={cancel.reason}
              onChange={(e) => setCancel({ ...cancel, reason: e.target.value })} /></label>
          <button className="btn-primary" type="submit">Cancel Event</button>
        </form>
      </div>

      <section className="space-y-4">
        <form className="card space-y-4 p-6" onSubmit={lookupStatement}>
          <h2 className="text-2xl font-extrabold">Statement lookup</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="label">Entry ID</span>
              <input className="input" value={lookup.entryId}
                onChange={(e) => setLookup({ ...lookup, entryId: e.target.value })} /></label>
            <label className="block"><span className="label">Payment reference</span>
              <input className="input" value={lookup.reference}
                onChange={(e) => setLookup({ ...lookup, reference: e.target.value })} /></label>
          </div>
          <button className="btn-primary" type="submit">Look Up</button>
        </form>
        {lookupResults !== null && (lookupResults.length
          ? lookupResults.map((s) => <StatementCard key={s.invoiceId || s.entryId} statement={s} />)
          : <div className="card p-6 text-slate-300">No statement found.</div>)}
      </section>

      <section className="space-y-4">
        <form className="card space-y-4 p-6" onSubmit={loadReport}>
          <h2 className="text-2xl font-extrabold">Reports</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block"><span className="label">Organizer (name or email)</span>
              <input className="input" value={reportFilters.organizer}
                onChange={(e) => setReportFilters({ ...reportFilters, organizer: e.target.value })} /></label>
            <label className="block"><span className="label">Event code</span>
              <input className="input" value={reportFilters.event}
                onChange={(e) => setReportFilters({ ...reportFilters, event: e.target.value })} /></label>
          </div>
          <button className="btn-primary" type="submit">Run Report</button>
          {report && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Verified receipts', report.verifiedReceipts],
                  ['Refunds paid', report.refundsPaid],
                  ['Refunds outstanding', report.refundsOutstanding],
                  ['Net cash retained', report.netCashRetained]
                ].map(([label, value]) => (
                  <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                    <p className="text-sm text-slate-400">{label}</p>
                    <p className="mt-1 text-xl font-black">{formatPKR(value)}</p>
                  </div>
                ))}
              </div>
              {report.entryCountsByStatus && (
                <p className="text-sm text-slate-300">
                  Entries by status:{' '}
                  {Object.entries(report.entryCountsByStatus)
                    .map(([status, count]) => `${status}: ${count}`).join(' · ') || 'none'}
                </p>
              )}
            </div>
          )}
        </form>
        {report?.invoices?.length > 0 && report.invoices.map((s) => (
          <StatementCard key={s.invoiceId || s.entryId} statement={s} />
        ))}
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="text-2xl font-extrabold">Appeals</h2>
        {appeals.length ? appeals.map((a) => {
          const r = rulingFor(a);
          const setRuling = (patch) => setRulings({ ...rulings, [a.id]: { ...r, ...patch } });
          return (
            <article key={a.id} className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-5">
              <div className="flex flex-wrap gap-2">
                <span className="badge">{a.eventCode}</span>
                <span className="badge">{a.criterion}</span>
                {a.status && <span className="badge">{a.status}</span>}
              </div>
              <p className="font-semibold">{a.teamName}</p>
              <p className="text-sm text-slate-300">{a.grounds}</p>
              <p className="text-xs text-slate-400">
                Ranking version at submission: {a.rankingVersionAtSubmission ?? '—'}
                {' '}· Current version: {a.currentVersion ?? '—'}
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block"><span className="label">Decision</span>
                  <select className="input" value={r.decision}
                    onChange={(e) => setRuling({ decision: e.target.value })}>
                    <option value="accepted">Accepted</option>
                    <option value="rejected">Rejected</option>
                  </select></label>
                <label className="block"><span className="label">Certified score</span>
                  <input className="input" type="number" step="any" value={r.certifiedScore}
                    onChange={(e) => setRuling({ certifiedScore: e.target.value })} /></label>
                <label className="block"><span className="label">Ranking version</span>
                  <input className="input" type="number" step="1" value={r.rankingVersion}
                    onChange={(e) => setRuling({ rankingVersion: e.target.value })} /></label>
                <label className="block"><span className="label">Reason</span>
                  <input className="input" value={r.reason}
                    onChange={(e) => setRuling({ reason: e.target.value })} /></label>
              </div>
              <button className="btn-primary" onClick={() => ruleAppeal(a)}>Rule on Appeal</button>
            </article>
          );
        }) : <p className="text-slate-300">No appeals.</p>}
      </section>

      <section className="card space-y-4 p-6">
        <h2 className="text-2xl font-extrabold">Audit log</h2>
        <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={loadAudit}>
          <input className="input" placeholder="Event code" aria-label="Audit event filter"
            value={auditFilters.event}
            onChange={(e) => setAuditFilters({ ...auditFilters, event: e.target.value })} />
          <input className="input" placeholder="Action" aria-label="Audit action filter"
            value={auditFilters.action}
            onChange={(e) => setAuditFilters({ ...auditFilters, action: e.target.value })} />
          <button className="btn-primary" type="submit">Filter Audit</button>
        </form>
        {auditLogs !== null && (auditLogs.length ? (
          <ul className="space-y-3">
            {auditLogs.map((log, i) => (
              <li key={i} className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
                <div className="flex flex-wrap gap-2">
                  {log.eventCode && <span className="badge">{log.eventCode}</span>}
                  <span className="badge">{log.action}</span>
                </div>
                <p className="mt-2 text-slate-300">
                  {log.actorName}{log.festivalAt ? ` · ${formatDateTime(log.festivalAt)}` : ''}
                </p>
                {(log.before != null || log.after != null) && (
                  <p className="mt-1 break-words text-xs text-slate-400">
                    Before: {JSON.stringify(log.before)} · After: {JSON.stringify(log.after)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="text-slate-300">No audit entries match.</p>)}
      </section>
    </div>
  );
}

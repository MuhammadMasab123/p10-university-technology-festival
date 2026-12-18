export default function Notice({ type = 'error', children }) {
  if (!children) return null;
  const styles = type === 'success'
    ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
    : 'border-rose-400/30 bg-rose-400/10 text-rose-200';
  return <div role="alert" className={`rounded-2xl border px-4 py-3 text-sm ${styles}`}>{children}</div>;
}

export default function LoadingState({ label = 'Loading' }) {
  return (
    <div className="portal-state" role="status">
      <div className="spinner-border text-primary" aria-hidden="true"></div>
      <p>{label}…</p>
    </div>
  );
}

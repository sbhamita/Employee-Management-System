export default function EmptyState({ title, message }) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      {message ? <p>{message}</p> : null}
    </div>
  );
}

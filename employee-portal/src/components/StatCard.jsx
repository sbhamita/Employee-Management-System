export default function StatCard({ label, value, hint, icon: Icon }) {
  return (
    <article className="stat-card">
      {Icon ? (
        <span className="stat-card-icon" aria-hidden="true">
          <Icon />
        </span>
      ) : null}
      <p>{label}</p>
      <strong>{value}</strong>
      {hint ? <small>{hint}</small> : null}
    </article>
  );
}

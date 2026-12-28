export default function AuthShell({ children, wide = false }) {
  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div className="portal-brand">
          <span>EMS</span>
          <div>
            <strong>Employee Portal</strong>
            <small>Employee Management System</small>
          </div>
        </div>
        <h2>Your workplace, in one place.</h2>
        <p>Sign in to review attendance, apply for leave, and keep your employee profile up to date.</p>
        <ul>
          <li>Daily attendance and correction requests</li>
          <li>Leave balances and application history</li>
          <li>Notifications from the administrator</li>
        </ul>
      </section>
      <div className="auth-panel">
        <section className={`auth-card ${wide ? 'auth-card-wide' : ''}`}>
          {children}
        </section>
      </div>
    </div>
  );
}

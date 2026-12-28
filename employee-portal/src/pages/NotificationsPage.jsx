import { useEffect, useState } from 'react';
import api from '../services/api';
import LoadingState from '../components/LoadingState.jsx';
import ErrorAlert from '../components/ErrorAlert.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { apiError } from '../utils/errors';

export default function NotificationsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    const response = await api.get('/employee/notifications');
    setData(response.data.data);
  }

  useEffect(() => {
    load().catch((err) => setError(apiError(err)));
  }, []);

  async function markRead(id) {
    await api.patch(`/employee/notifications/${id}/read`);
    await load();
  }

  async function markAll() {
    await api.patch('/employee/notifications/read-all');
    await load();
  }

  if (!data && !error) {
    return <LoadingState label="Loading notifications" />;
  }

  return (
    <div className="page-stack">
      <ErrorAlert message={error} />
      <div className="heading-row">
        <h2 className="mb-0">Notifications</h2>
        <button className="btn btn-outline-primary" type="button" onClick={markAll}>Mark all as read</button>
      </div>
      <section className="panel">
        {data && data.rows.length === 0 ? <EmptyState title="No notifications available." /> : null}
        <ul className="notification-list">
          {data ? data.rows.map((row) => (
            <li key={row.id} className={row.is_read ? '' : 'is-unread'}>
              <div>
                <strong>{row.title}</strong>
                <p>{row.message}</p>
                <small>{new Date(row.created_at).toLocaleString()}</small>
              </div>
              {!row.is_read ? (
                <button className="btn btn-sm btn-outline-secondary" type="button" onClick={() => markRead(row.id)}>Mark as read</button>
              ) : <span className="text-muted">Read</span>}
            </li>
          )) : null}
        </ul>
      </section>
    </div>
  );
}

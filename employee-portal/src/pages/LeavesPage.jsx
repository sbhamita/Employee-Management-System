import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import LoadingState from '../components/LoadingState.jsx';
import ErrorAlert from '../components/ErrorAlert.jsx';
import SuccessAlert from '../components/SuccessAlert.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import StatCard from '../components/StatCard.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { apiError } from '../utils/errors';

export default function LeavesPage() {
  const [leaves, setLeaves] = useState(null);
  const [balance, setBalance] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function load() {
    const [leaveResponse, balanceResponse] = await Promise.all([
      api.get('/employee/leaves'),
      api.get('/employee/leaves/balance')
    ]);
    setLeaves(leaveResponse.data.data);
    setBalance(balanceResponse.data.data);
  }

  useEffect(() => {
    load().catch((err) => setError(apiError(err)));
  }, []);

  async function cancel(id) {
    setError('');
    setSuccess('');
    try {
      await api.patch(`/employee/leaves/${id}/cancel`);
      setSuccess('Leave request cancelled.');
      await load();
    } catch (err) {
      setError(apiError(err));
    }
  }

  if (!leaves && !error) {
    return <LoadingState label="Loading leave history" />;
  }

  return (
    <div className="page-stack">
      <ErrorAlert message={error} />
      <SuccessAlert message={success} />
      <div className="heading-row">
        <h2 className="mb-0">Leave history</h2>
        <Link className="btn btn-primary" to="/employee/leaves/apply">Apply for leave</Link>
      </div>
      {balance ? (
        <section className="stat-grid">
          {balance.balances.map((row) => (
            <StatCard key={row.id} label={row.leave_type} value={row.remaining_days} hint={`${row.used_days} used of ${row.allocated_days}`} />
          ))}
        </section>
      ) : null}
      {leaves ? (
        <section className="panel">
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Type</th>
                  <th>Dates</th>
                  <th>Days</th>
                  <th>Applied</th>
                  <th>Status</th>
                  <th>Remarks</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {leaves.rows.length === 0 ? (
                  <tr><td colSpan="8"><EmptyState title="No leave applications submitted." /></td></tr>
                ) : null}
                {leaves.rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.id}</td>
                    <td>{row.leave_type}</td>
                    <td>{row.start_date} to {row.end_date}</td>
                    <td>{row.total_days}</td>
                    <td>{row.created_at ? String(row.created_at).slice(0, 10) : '—'}</td>
                    <td><StatusBadge value={row.status} /></td>
                    <td>{row.admin_remarks || '—'}</td>
                    <td>
                      {row.status === 'Pending' ? (
                        <button className="btn btn-sm btn-outline-danger" type="button" onClick={() => cancel(row.id)}>Cancel</button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}

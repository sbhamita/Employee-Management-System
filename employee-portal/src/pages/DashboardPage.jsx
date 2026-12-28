import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FiBell, FiCalendar, FiCheckCircle, FiClock, FiUser, FiXCircle } from 'react-icons/fi';
import api from '../services/api';
import ErrorAlert from '../components/ErrorAlert.jsx';
import EmptyState from '../components/EmptyState.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { apiError, photoUrl } from '../utils/errors';
import { formatLongDate, greetingFor } from '../utils/greeting';

function workingHours(checkIn, checkOut) {
  if (!checkIn || !checkOut) {
    return '—';
  }
  const [startHour, startMinute] = String(checkIn).split(':').map(Number);
  const [endHour, endMinute] = String(checkOut).split(':').map(Number);
  const minutes = (endHour * 60 + endMinute) - (startHour * 60 + startMinute);
  if (!Number.isFinite(minutes) || minutes < 0) {
    return '—';
  }
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

function DashboardSkeleton() {
  return (
    <div className="page-stack" role="status" aria-label="Loading dashboard">
      <div className="skeleton-line" />
      <div className="skeleton-grid">
        <div className="skeleton-card" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
        <div className="skeleton-card" />
      </div>
      <div className="skeleton-card" />
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/employee/dashboard');
      setData(response.data.data);
    } catch (err) {
      setData(null);
      setError(apiError(err, 'Dashboard data could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return <DashboardSkeleton />;
  }

  if (error) {
    return (
      <div className="page-stack">
        <ErrorAlert message={error} />
        <button className="btn btn-primary" type="button" onClick={load}>Retry</button>
      </div>
    );
  }

  const month = data.monthSummary || {};
  const chartData = [
    { name: 'Present', value: month.present ?? data.stats.presentDays },
    { name: 'Absent', value: month.absent ?? data.stats.absentDays },
    { name: 'Half day', value: month.half ?? data.stats.halfDays },
    { name: 'Leave', value: month.leave ?? data.stats.leaveDays },
    { name: 'Late', value: month.late ?? data.stats.lateDays }
  ];
  const usedLeave = (data.leaveBalances || []).reduce((total, row) => total + Number(row.used_days || 0), 0);
  const allocatedLeave = (data.leaveBalances || []).reduce((total, row) => total + Number(row.allocated_days || 0), 0);
  const remainingLeave = data.stats.availableLeaveBalance;
  const hasChartData = chartData.some((row) => Number(row.value) > 0);

  return (
    <div className="page-stack">
      <section className="welcome-card dashboard-welcome">
        <div className="welcome-copy">
          <img src={photoUrl(data.employee)} alt="" />
          <div>
            <p className="eyebrow">{data.employee.employee_code}</p>
            <h2>{greetingFor()}, {data.employee.name}</h2>
            <p>Here&apos;s your employee activity overview.</p>
            <div className="welcome-meta">
              <span>{formatLongDate(data.today.date)}</span>
              <span>{data.employee.designation_name} · {data.employee.department_name}</span>
              <StatusBadge value={data.employee.employment_status} />
              <span>Today: {data.today.attendance ? data.today.attendance.status : 'Not marked'}</span>
            </div>
          </div>
        </div>
        <div className="quick-actions">
          <Link className="btn btn-outline-primary" to="/employee/profile">View Profile</Link>
          <Link className="btn btn-primary" to="/employee/leaves/apply">Apply for Leave</Link>
          <Link className="btn btn-outline-primary" to="/employee/attendance">View Attendance</Link>
          <Link className="btn btn-outline-primary" to="/employee/notifications">View Notifications</Link>
        </div>
      </section>

      <section className="stat-grid">
        <StatCard icon={FiCheckCircle} label="Total Present Days" value={data.stats.presentDays} hint="This year" />
        <StatCard icon={FiXCircle} label="Total Absent Days" value={data.stats.absentDays} hint="This year" />
        <StatCard icon={FiCalendar} label="Approved Leave Days" value={data.stats.approvedLeaves} hint="Approved applications" />
        <StatCard icon={FiClock} label="Pending Leave Requests" value={data.stats.pendingLeaves} hint="Awaiting review" />
        <StatCard icon={FiUser} label="Available Leave Balance" value={data.stats.availableLeaveBalance} hint="Remaining days" />
      </section>

      <section className="panel">
        <h2>Attendance analytics</h2>
        <div className="analytics-meta">
          <span>Present: {month.present ?? 0}</span>
          <span>Absent: {month.absent ?? 0}</span>
          <span>Late: {month.late ?? data.stats.lateDays ?? 0}</span>
          <span>Attendance: {month.percentage == null ? 'Not available' : `${month.percentage}%`}</span>
        </div>
        {hasChartData ? (
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fill: '#475569' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="value" name="Days" fill="#2563eb" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <EmptyState title="No attendance records found." message="Monthly attendance will appear here after records are marked." />
        )}
      </section>

      <section className="panel">
        <div className="heading-row">
          <h2>Leave summary</h2>
          <Link className="btn btn-primary" to="/employee/leaves/apply">Apply for Leave</Link>
        </div>
        <div className="leave-summary-grid">
          <div className="leave-summary-item">
            <span>Total allowance</span>
            <strong>{allocatedLeave}</strong>
          </div>
          <div className="leave-summary-item">
            <span>Used leave</span>
            <strong>{usedLeave}</strong>
          </div>
          <div className="leave-summary-item">
            <span>Remaining leave</span>
            <strong>{remainingLeave}</strong>
          </div>
          <div className="leave-summary-item">
            <span>Pending applications</span>
            <strong>{data.stats.pendingLeaves}</strong>
          </div>
        </div>
      </section>

      <div className="split-grid">
        <section className="panel">
          <h2>Recent attendance</h2>
          {data.recentAttendance.length === 0 ? (
            <EmptyState title="No attendance records found." message="No dashboard activity yet." />
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Check-in</th>
                    <th>Check-out</th>
                    <th>Hours</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentAttendance.map((row) => (
                    <tr key={row.id}>
                      <td>{row.attendance_date}</td>
                      <td>{row.check_in || '—'}</td>
                      <td>{row.check_out || '—'}</td>
                      <td>{row.working_hours || workingHours(row.check_in, row.check_out)}</td>
                      <td><StatusBadge value={row.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="panel">
          <h2>Recent leave applications</h2>
          {data.recentLeaves.length === 0 ? (
            <EmptyState title="No leave applications submitted." />
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Applied</th>
                    <th>Duration</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentLeaves.map((row) => (
                    <tr key={row.id}>
                      <td>{row.leave_type}</td>
                      <td>{row.created_at ? String(row.created_at).slice(0, 10) : row.start_date}</td>
                      <td>{row.total_days} day{Number(row.total_days) === 1 ? '' : 's'}</td>
                      <td><StatusBadge value={row.status} /></td>
                      <td><Link to="/employee/leaves/history">View details</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <div className="split-grid">
        <section className="panel">
          <h2>Upcoming approved leaves</h2>
          {(data.upcomingLeaves || []).length === 0 ? (
            <EmptyState title="No upcoming approved leaves." />
          ) : (
            <ul className="plain-list">
              {(data.upcomingLeaves || []).map((row) => (
                <li key={row.id}>
                  <span>{row.leave_type} · {row.start_date} to {row.end_date}</span>
                  <StatusBadge value={row.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="panel">
          <div className="heading-row">
            <h2>Notifications</h2>
            <FiBell aria-hidden="true" />
          </div>
          {(data.notifications || []).length === 0 ? (
            <EmptyState title="No notifications available." />
          ) : (
            <ul className="plain-list">
              {(data.notifications || []).map((row) => (
                <li key={row.id}>
                  <span>{row.title}</span>
                  <small>{row.is_read ? 'Read' : 'Unread'}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

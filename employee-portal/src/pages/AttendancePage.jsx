import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import api from '../services/api';
import LoadingState from '../components/LoadingState.jsx';
import ErrorAlert from '../components/ErrorAlert.jsx';
import SuccessAlert from '../components/SuccessAlert.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import StatCard from '../components/StatCard.jsx';
import { apiError } from '../utils/errors';

const schema = yup.object({
  attendance_date: yup.string().required('Choose a date'),
  requested_status: yup.string().required('Choose a status'),
  reason: yup.string().trim().min(5, 'Explain the correction').max(500).required()
});

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export default function AttendancePage() {
  const [month, setMonth] = useState(currentMonth());
  const [status, setStatus] = useState('');
  const [documentFile, setDocumentFile] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: yupResolver(schema),
    defaultValues: { requested_status: 'Present' }
  });

  async function load(selected = month, selectedStatus = status) {
    const response = await api.get('/employee/attendance', {
      params: { month: selected, status: selectedStatus || undefined }
    });
    setData(response.data.data);
  }

  useEffect(() => {
    load().catch((err) => setError(apiError(err)));
  }, [month, status]);

  async function punch(path) {
    setError('');
    setSuccess('');
    try {
      await api.post(path);
      setSuccess(path.endsWith('check-in') ? 'Checked in.' : 'Checked out.');
      await load();
    } catch (err) {
      setError(apiError(err));
    }
  }

  async function onSubmit(values) {
    setError('');
    setSuccess('');
    try {
      const body = new FormData();
      Object.entries(values).forEach(([key, value]) => body.append(key, value));
      if (documentFile) {
        body.append('document', documentFile);
      }
      await api.post('/employee/attendance/correction-request', body);
      setSuccess('Correction request submitted for administrator review.');
      setDocumentFile(null);
      reset({ attendance_date: '', requested_status: 'Present', reason: '' });
      await load();
    } catch (err) {
      setError(apiError(err));
    }
  }

  if (!data && !error) {
    return <LoadingState label="Loading attendance" />;
  }

  return (
    <div className="page-stack">
      <ErrorAlert message={error} />
      <SuccessAlert message={success} />
      {data ? (
        <>
          <section className="panel heading-row">
            <div>
              <h2>Today</h2>
              <p>{data.today ? `${data.today.status} · in ${data.today.check_in || '—'} · out ${data.today.check_out || '—'}` : 'No attendance recorded yet.'}</p>
            </div>
            <div className="heading-actions">
              <button className="btn btn-primary" type="button" onClick={() => punch('/employee/attendance/check-in')}>Check in</button>
              <button className="btn btn-outline-primary" type="button" onClick={() => punch('/employee/attendance/check-out')}>Check out</button>
            </div>
          </section>
          <section className="stat-grid">
            <StatCard label="Present" value={data.summary.present} />
            <StatCard label="Absent" value={data.summary.absent} />
            <StatCard label="Half day" value={data.summary.half} />
            <StatCard label="Leave" value={data.summary.leave} />
            <StatCard label="Late" value={data.summary.late} />
          </section>
          <section className="panel">
            <div className="heading-row">
              <h2>{data.label}</h2>
              <div className="heading-actions">
                <input className="form-control month-input" type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
                <select className="form-select month-input" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Attendance status">
                  <option value="">All statuses</option>
                  <option>Present</option>
                  <option>Absent</option>
                  <option>Half Day</option>
                  <option>Leave</option>
                </select>
              </div>
            </div>
            <div className="calendar-grid">
              {data.weekdays.map((day) => <strong key={day}>{day}</strong>)}
              {data.cells.map((cell, index) => (
                <div key={`${cell.iso || 'empty'}-${index}`} className={`calendar-cell ${cell.status ? 'has-status' : ''}`}>
                  <span>{cell.day || ''}</span>
                  {cell.status ? <StatusBadge value={cell.status} /> : null}
                </div>
              ))}
            </div>
          </section>
          <section className="panel">
            <h2>History</h2>
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr><th>Date</th><th>Status</th><th>In</th><th>Out</th><th>Hours</th><th>Remarks</th></tr>
                </thead>
                <tbody>
                  {data.rows.length === 0 ? (
                    <tr><td colSpan="6">No attendance records match these filters.</td></tr>
                  ) : null}
                  {data.rows.map((row) => (
                    <tr key={row.id}>
                      <td>{row.attendance_date}</td>
                      <td><StatusBadge value={row.status} /></td>
                      <td>{row.check_in || '—'}</td>
                      <td>{row.check_out || '—'}</td>
                      <td>{row.working_hours || '—'}</td>
                      <td>{row.remarks || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel">
            <h2>Request a correction</h2>
            <p>Historical attendance cannot be edited directly. Submit a request for administrator review.</p>
            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="form-grid">
                <div>
                  <label className="form-label" htmlFor="attendance_date">Date</label>
                  <input id="attendance_date" className="form-control" type="date" {...register('attendance_date')} />
                  {errors.attendance_date ? <p className="field-error">{errors.attendance_date.message}</p> : null}
                </div>
                <div>
                  <label className="form-label" htmlFor="requested_status">Requested status</label>
                  <select id="requested_status" className="form-select" {...register('requested_status')}>
                    <option>Present</option>
                    <option>Absent</option>
                    <option>Half Day</option>
                    <option>Leave</option>
                  </select>
                </div>
              </div>
              <label className="form-label mt-3" htmlFor="reason">Reason</label>
              <textarea id="reason" className="form-control" rows="3" {...register('reason')} />
              {errors.reason ? <p className="field-error">{errors.reason.message}</p> : null}
              <label className="form-label mt-3" htmlFor="correction_document">Supporting attachment</label>
              <input id="correction_document" className="form-control" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(event) => setDocumentFile(event.target.files[0] || null)} />
              <button className="btn btn-primary mt-3" type="submit" disabled={isSubmitting}>Submit request</button>
            </form>
          </section>
        </>
      ) : null}
    </div>
  );
}

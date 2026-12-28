import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import api from '../services/api';
import ErrorAlert from '../components/ErrorAlert.jsx';
import { apiError } from '../utils/errors';

const schema = yup.object({
  leave_type: yup.string().required('Leave type is required'),
  start_date: yup.string().required('Start date is required'),
  end_date: yup
    .string()
    .required('End date is required')
    .test('after-start', 'End date cannot precede start date', function afterStart(value) {
      return !this.parent.start_date || !value || value >= this.parent.start_date;
    }),
  reason: yup.string().trim().min(3, 'Reason is required').max(500).required()
});

export default function LeaveApplyPage() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [documentFile, setDocumentFile] = useState(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: yupResolver(schema),
    defaultValues: { leave_type: 'Casual Leave' }
  });

  async function onSubmit(values) {
    setError('');
    const body = new FormData();
    Object.entries(values).forEach(([key, value]) => body.append(key, value));
    if (documentFile) {
      body.append('document', documentFile);
    }
    try {
      await api.post('/employee/leaves', body);
      navigate('/employee/leaves');
    } catch (err) {
      setError(apiError(err));
    }
  }

  return (
    <section className="panel">
      <h2>Apply for leave</h2>
      <ErrorAlert message={error} />
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <label className="form-label" htmlFor="leave_type">Leave type</label>
        <select id="leave_type" className="form-select" {...register('leave_type')}>
          <option>Casual Leave</option>
          <option>Sick Leave</option>
          <option>Earned Leave</option>
          <option>Unpaid Leave</option>
          <option>Other</option>
        </select>
        <div className="form-grid mt-3">
          <div>
            <label className="form-label" htmlFor="start_date">Start date</label>
            <input id="start_date" className="form-control" type="date" {...register('start_date')} />
            {errors.start_date ? <p className="field-error">{errors.start_date.message}</p> : null}
          </div>
          <div>
            <label className="form-label" htmlFor="end_date">End date</label>
            <input id="end_date" className="form-control" type="date" {...register('end_date')} />
            {errors.end_date ? <p className="field-error">{errors.end_date.message}</p> : null}
          </div>
        </div>
        <label className="form-label mt-3" htmlFor="reason">Reason</label>
        <textarea id="reason" className="form-control" rows="3" {...register('reason')} />
        {errors.reason ? <p className="field-error">{errors.reason.message}</p> : null}
        <label className="form-label mt-3" htmlFor="document">Supporting document</label>
        <input id="document" className="form-control" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(event) => setDocumentFile(event.target.files[0] || null)} />
        <button className="btn btn-primary mt-3" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Submitting…' : 'Submit application'}
        </button>
      </form>
    </section>
  );
}

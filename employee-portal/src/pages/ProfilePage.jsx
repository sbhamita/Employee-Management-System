import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import api from '../services/api';
import { useAuth } from '../context/AuthContext.jsx';
import LoadingState from '../components/LoadingState.jsx';
import ErrorAlert from '../components/ErrorAlert.jsx';
import SuccessAlert from '../components/SuccessAlert.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { apiError, photoUrl } from '../utils/errors';

const schema = yup.object({
  phone: yup.string().trim().matches(/^[0-9+\-\s]{7,20}$/, 'Enter a valid phone number').required(),
  address: yup.string().trim().min(5).max(255).required('Address is required'),
  date_of_birth: yup.string().required('Date of birth is required')
});

export default function ProfilePage() {
  const { refresh } = useAuth();
  const [profile, setProfile] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: yupResolver(schema)
  });

  async function load() {
    const response = await api.get('/employee/profile');
    setProfile(response.data.data);
    reset({
      phone: response.data.data.phone,
      address: response.data.data.address,
      date_of_birth: response.data.data.date_of_birth
    });
  }

  useEffect(() => {
    load().catch((err) => setError(apiError(err)));
  }, []);

  async function onSubmit(values) {
    setError('');
    setSuccess('');
    try {
      const response = await api.patch('/employee/profile', values);
      setProfile(response.data.data);
      setSuccess('Profile updated.');
      await refresh();
    } catch (err) {
      setError(apiError(err));
    }
  }

  async function onPhoto(event) {
    const file = event.target.files[0];
    if (!file) {
      return;
    }
    const body = new FormData();
    body.append('profile_image', file);
    setError('');
    setSuccess('');
    try {
      const response = await api.post('/employee/profile/photo', body);
      setProfile(response.data.data);
      setSuccess('Profile photo updated.');
      await refresh();
    } catch (err) {
      setError(apiError(err));
    }
  }

  if (!profile && !error) {
    return <LoadingState label="Loading profile" />;
  }

  return (
    <div className="page-stack">
      <ErrorAlert message={error} />
      <SuccessAlert message={success} />
      {profile ? (
        <>
          <section className="welcome-card">
            <img src={photoUrl(profile)} alt="" />
            <div>
              <p className="eyebrow">{profile.employee_code}</p>
              <h2>{profile.name}</h2>
              <p>{profile.email}</p>
              <StatusBadge value={profile.employment_status} />
            </div>
          </section>
          <section className="panel">
            <h2>Personal details</h2>
            <dl className="detail-grid">
              <div><dt>Employee ID</dt><dd>{profile.employee_code}</dd></div>
              <div><dt>Gender</dt><dd>{profile.gender}</dd></div>
              <div><dt>Date of birth</dt><dd>{profile.date_of_birth}</dd></div>
              <div><dt>Department</dt><dd>{profile.department_name}</dd></div>
              <div><dt>Designation</dt><dd>{profile.designation_name}</dd></div>
              <div><dt>Joining date</dt><dd>{profile.joining_date}</dd></div>
            </dl>
          </section>
          <section className="panel">
            <h2>Update contact details</h2>
            <p>Salary, department, designation, employee ID, and employment status can be changed only by an administrator.</p>
            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <label className="form-label" htmlFor="phone">Phone</label>
              <input id="phone" className="form-control" {...register('phone')} />
              {errors.phone ? <p className="field-error">{errors.phone.message}</p> : null}
              <label className="form-label mt-3" htmlFor="address">Address</label>
              <input id="address" className="form-control" {...register('address')} />
              {errors.address ? <p className="field-error">{errors.address.message}</p> : null}
              <label className="form-label mt-3" htmlFor="date_of_birth">Date of birth</label>
              <input id="date_of_birth" className="form-control" type="date" {...register('date_of_birth')} />
              {errors.date_of_birth ? <p className="field-error">{errors.date_of_birth.message}</p> : null}
              <button className="btn btn-primary mt-3" type="submit" disabled={isSubmitting}>Save changes</button>
            </form>
          </section>
          <section className="panel">
            <h2>Profile photo</h2>
            <input className="form-control" type="file" accept=".jpg,.jpeg,.png,.webp" onChange={onPhoto} />
          </section>
        </>
      ) : null}
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import api, { ensureCsrf } from '../services/api';
import AuthShell from '../components/AuthShell.jsx';
import ErrorAlert from '../components/ErrorAlert.jsx';
import SuccessAlert from '../components/SuccessAlert.jsx';
import { apiError } from '../utils/errors';

const schema = yup.object({
  email: yup.string().trim().email('Enter a valid email address').required('Email is required')
});

export default function ForgotPasswordPage() {
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({ resolver: yupResolver(schema) });

  async function onSubmit(values) {
    setError('');
    setSuccess('');
    try {
      await ensureCsrf();
      const response = await api.post('/employee/auth/forgot-password', values);
      setSuccess(response.data.message);
    } catch (err) {
      setError(apiError(err));
    }
  }

  return (
    <AuthShell>
      <h1>Forgot password</h1>
      <p>Enter your registered email. If an account exists, reset instructions are created.</p>
      <ErrorAlert message={error} />
      <SuccessAlert message={success} />
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <label className="form-label" htmlFor="email">Registered email</label>
        <input id="email" className="form-control" type="email" {...register('email')} />
        {errors.email ? <p className="field-error">{errors.email.message}</p> : null}
        <button className="btn btn-primary w-100 mt-3" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Sending…' : 'Send reset instructions'}
        </button>
      </form>
      <p className="mt-3 mb-0"><Link to="/login">Back to sign in</Link></p>
    </AuthShell>
  );
}

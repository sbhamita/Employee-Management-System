import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import api, { ensureCsrf } from '../services/api';
import AuthShell from '../components/AuthShell.jsx';
import ErrorAlert from '../components/ErrorAlert.jsx';
import SuccessAlert from '../components/SuccessAlert.jsx';
import { apiError } from '../utils/errors';

const schema = yup.object({
  password: yup
    .string()
    .min(10, 'Password must be at least 10 characters')
    .matches(/[a-z]/, 'Include a lowercase letter')
    .matches(/[A-Z]/, 'Include an uppercase letter')
    .matches(/[0-9]/, 'Include a number')
    .matches(/[^A-Za-z0-9]/, 'Include a symbol')
    .required('Password is required'),
  confirm: yup.string().oneOf([yup.ref('password')], 'Passwords must match').required('Confirm your password')
});

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
      const response = await api.post('/employee/auth/reset-password', {
        token: params.get('token') || '',
        password: values.password
      });
      setSuccess(response.data.message);
    } catch (err) {
      setError(apiError(err));
    }
  }

  return (
    <AuthShell>
      <h1>Reset password</h1>
      <ErrorAlert message={error} />
      <SuccessAlert message={success} />
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <label className="form-label" htmlFor="password">New password</label>
        <div className="password-field">
          <input id="password" className="form-control" type={showPassword ? 'text' : 'password'} {...register('password')} />
          <button type="button" className="icon-button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
            {showPassword ? <FiEyeOff /> : <FiEye />}
          </button>
        </div>
        {errors.password ? <p className="field-error">{errors.password.message}</p> : null}
        <label className="form-label mt-3" htmlFor="confirm">Confirm password</label>
        <input id="confirm" className="form-control" type="password" {...register('confirm')} />
        {errors.confirm ? <p className="field-error">{errors.confirm.message}</p> : null}
        <button className="btn btn-primary w-100 mt-3" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Updating…' : 'Update password'}
        </button>
      </form>
      <p className="mt-3 mb-0"><Link to="/login">Back to sign in</Link></p>
    </AuthShell>
  );
}

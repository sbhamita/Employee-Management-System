import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import AuthShell from '../components/AuthShell.jsx';
import ErrorAlert from '../components/ErrorAlert.jsx';
import { apiError } from '../utils/errors';

const schema = yup.object({
  identifier: yup
    .string()
    .trim()
    .required('Employee ID or email is required')
    .test('email-format', 'Enter a valid email address', (value) => {
      if (!value || !value.includes('@')) {
        return true;
      }
      return yup.string().email().isValidSync(value);
    }),
  password: yup.string().required('Password is required'),
  remember: yup.boolean()
});

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const submittingRef = useRef(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: yupResolver(schema),
    defaultValues: { identifier: '', password: '', remember: false }
  });

  async function onSubmit(values) {
    if (submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setError('');
    try {
      await login(values);
      navigate('/employee/dashboard', { replace: true });
    } catch (err) {
      setError(apiError(err, 'Invalid employee ID, email, or password'));
    } finally {
      submittingRef.current = false;
    }
  }

  return (
    <AuthShell>
      <h1>Employee sign in</h1>
      <p>Use your employee ID or registered email to continue.</p>
      <ErrorAlert message={error} />
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <label className="form-label" htmlFor="identifier">Employee ID or email</label>
        <input
          id="identifier"
          className="form-control"
          autoComplete="username"
          aria-invalid={Boolean(errors.identifier)}
          aria-describedby={errors.identifier ? 'identifier-error' : undefined}
          {...register('identifier')}
        />
        {errors.identifier ? <p className="field-error" id="identifier-error">{errors.identifier.message}</p> : null}

        <label className="form-label mt-3" htmlFor="password">Password</label>
        <div className="password-field">
          <input
            id="password"
            className="form-control"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'password-error' : undefined}
            {...register('password')}
          />
          <button type="button" className="icon-button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
            {showPassword ? <FiEyeOff /> : <FiEye />}
          </button>
        </div>
        {errors.password ? <p className="field-error" id="password-error">{errors.password.message}</p> : null}

        <div className="auth-row mt-3 mb-3">
          <label className="form-check">
            <input className="form-check-input" type="checkbox" {...register('remember')} />
            <span className="form-check-label">Remember me</span>
          </label>
          <Link to="/forgot-password">Forgot password</Link>
        </div>

        <button className="btn btn-primary w-100" type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-3 mb-0">Need a portal account? <Link to="/register">Register</Link></p>
    </AuthShell>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { FiEye, FiEyeOff } from 'react-icons/fi';
import api, { ensureCsrf } from '../services/api';
import AuthShell from '../components/AuthShell.jsx';
import ErrorAlert from '../components/ErrorAlert.jsx';
import { apiError } from '../utils/errors';
import { passwordStrength } from '../utils/passwordStrength';

const schema = yup.object({
  first_name: yup.string().trim().required('First name is required').max(80),
  last_name: yup.string().trim().required('Last name is required').max(80),
  gender: yup.string().required('Choose a gender'),
  date_of_birth: yup.string().required('Date of birth is required'),
  email: yup.string().trim().email('Enter a valid email address').required('Email is required'),
  phone: yup.string().trim().matches(/^[0-9+\-\s]{7,20}$/, 'Enter a valid phone number').required('Phone number is required'),
  address: yup.string().trim().min(5, 'Address must be at least 5 characters').max(255).required('Address is required'),
  employee_code: yup.string().trim(),
  department_id: yup.string(),
  designation_id: yup.string(),
  password: yup
    .string()
    .required('Password is required')
    .min(10, 'Password must be at least 10 characters')
    .matches(/[a-z]/, 'Password must include a lowercase letter')
    .matches(/[A-Z]/, 'Password must include an uppercase letter')
    .matches(/[0-9]/, 'Password must include a number')
    .matches(/[^A-Za-z0-9]/, 'Password must include a symbol'),
  confirm_password: yup.string().oneOf([yup.ref('password')], 'Password and confirm password must match').required('Confirm password is required'),
  accepted_terms: yup.boolean().oneOf([true], 'Accept the terms before registering')
});

const steps = [
  { id: 1, title: 'Personal', fields: ['first_name', 'last_name', 'gender', 'date_of_birth'] },
  { id: 2, title: 'Contact', fields: ['email', 'phone', 'address'] },
  { id: 3, title: 'Employment', fields: ['employee_code', 'department_id', 'designation_id'] },
  { id: 4, title: 'Account', fields: ['password', 'confirm_password', 'accepted_terms'] }
];

export default function RegisterPage() {
  const [options, setOptions] = useState({ departments: [], designations: [] });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [step, setStep] = useState(1);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const {
    register,
    handleSubmit,
    watch,
    trigger,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: yupResolver(schema),
    defaultValues: {
      gender: '',
      accepted_terms: false
    },
    shouldUnregister: false
  });

  const departmentId = watch('department_id');
  const password = watch('password') || '';
  const confirmPassword = watch('confirm_password') || '';
  const strength = passwordStrength(password);
  const designations = useMemo(
    () => options.designations.filter((row) => String(row.department_id) === String(departmentId)),
    [options.designations, departmentId]
  );

  useEffect(() => {
    api.get('/employee/auth/register-options')
      .then((response) => setOptions(response.data.data))
      .catch((err) => setError(apiError(err, 'Registration options could not be loaded.')));
  }, []);

  async function goNext() {
    const valid = await trigger(steps[step - 1].fields);
    if (valid) {
      setStep((value) => Math.min(4, value + 1));
    }
  }

  async function onSubmit(values) {
    setError('');
    setSuccess('');
    try {
      await ensureCsrf();
      const response = await api.post('/employee/auth/register', values);
      setSuccess(`${response.data.message} Employee ID: ${response.data.data.employee_code}.`);
    } catch (err) {
      setError(apiError(err));
    }
  }

  if (success) {
    return (
      <AuthShell>
        <div className="success-screen">
          <h1>Registration submitted</h1>
          <p>Your registration has been submitted successfully. Your account is awaiting administrator approval.</p>
          <p>{success}</p>
          <Link className="btn btn-primary" to="/login">Return to login</Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell wide>
      <h1>Employee registration</h1>
      <p>Complete each step to request a portal account. New registrations stay pending until an administrator approves them.</p>
      <div className="step-indicator" aria-label="Registration progress">
        {steps.map((item) => (
          <span key={item.id} className={item.id === step ? 'is-active' : item.id < step ? 'is-complete' : ''}>
            {item.id}. {item.title}
          </span>
        ))}
      </div>
      <ErrorAlert message={error} />
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {step === 1 ? (
          <div className="form-grid">
            <div>
              <label className="form-label" htmlFor="first_name">First name</label>
              <input id="first_name" className="form-control" {...register('first_name')} />
              {errors.first_name ? <p className="field-error">{errors.first_name.message}</p> : null}
            </div>
            <div>
              <label className="form-label" htmlFor="last_name">Last name</label>
              <input id="last_name" className="form-control" {...register('last_name')} />
              {errors.last_name ? <p className="field-error">{errors.last_name.message}</p> : null}
            </div>
            <div>
              <label className="form-label" htmlFor="gender">Gender</label>
              <select id="gender" className="form-select" {...register('gender')}>
                <option value="">Choose gender</option>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
              {errors.gender ? <p className="field-error">{errors.gender.message}</p> : null}
            </div>
            <div>
              <label className="form-label" htmlFor="date_of_birth">Date of birth</label>
              <input id="date_of_birth" className="form-control" type="date" {...register('date_of_birth')} />
              {errors.date_of_birth ? <p className="field-error">{errors.date_of_birth.message}</p> : null}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <>
            <div className="form-grid">
              <div>
                <label className="form-label" htmlFor="email">Email address</label>
                <input id="email" className="form-control" type="email" autoComplete="email" {...register('email')} />
                {errors.email ? <p className="field-error">{errors.email.message}</p> : null}
              </div>
              <div>
                <label className="form-label" htmlFor="phone">Phone number</label>
                <input id="phone" className="form-control" {...register('phone')} />
                {errors.phone ? <p className="field-error">{errors.phone.message}</p> : null}
              </div>
            </div>
            <label className="form-label mt-3" htmlFor="address">Address</label>
            <input id="address" className="form-control" {...register('address')} />
            {errors.address ? <p className="field-error">{errors.address.message}</p> : null}
          </>
        ) : null}

        {step === 3 ? (
          <div className="form-grid">
            <div>
              <label className="form-label" htmlFor="employee_code">Employee ID, if already assigned</label>
              <input id="employee_code" className="form-control" {...register('employee_code')} />
            </div>
            <div>
              <label className="form-label" htmlFor="department_id">Department</label>
              <select id="department_id" className="form-select" {...register('department_id')}>
                <option value="">Choose department</option>
                {options.departments.map((row) => (
                  <option key={row.id} value={row.id}>{row.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="designation_id">Designation</label>
              <select id="designation_id" className="form-select" {...register('designation_id')}>
                <option value="">Choose designation</option>
                {designations.map((row) => (
                  <option key={row.id} value={row.id}>{row.name}</option>
                ))}
              </select>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <>
            <label className="form-label" htmlFor="password">Password</label>
            <div className="password-field">
              <input id="password" className="form-control" type={showPassword ? 'text' : 'password'} autoComplete="new-password" {...register('password')} />
              <button type="button" className="icon-button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                {showPassword ? <FiEyeOff /> : <FiEye />}
              </button>
            </div>
            <div className={`password-strength ${strength.score === 5 ? 'is-strong' : ''}`}>
              <div className="password-strength-bar" aria-hidden="true"><span style={{ width: strength.width }} /></div>
              <small>{strength.label}</small>
            </div>
            {errors.password ? <p className="field-error">{errors.password.message}</p> : null}

            <label className="form-label mt-3" htmlFor="confirm_password">Confirm password</label>
            <div className="password-field">
              <input id="confirm_password" className="form-control" type={showConfirm ? 'text' : 'password'} autoComplete="new-password" {...register('confirm_password')} />
              <button type="button" className="icon-button" onClick={() => setShowConfirm((value) => !value)} aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}>
                {showConfirm ? <FiEyeOff /> : <FiEye />}
              </button>
            </div>
            {confirmPassword ? (
              <p className="field-error">{confirmPassword === password ? '' : 'Password and confirm password must match'}</p>
            ) : null}
            {errors.confirm_password ? <p className="field-error">{errors.confirm_password.message}</p> : null}

            <label className="form-check mt-3">
              <input className="form-check-input" type="checkbox" {...register('accepted_terms')} />
              <span className="form-check-label">I accept the employee portal terms and conditions</span>
            </label>
            {errors.accepted_terms ? <p className="field-error">{errors.accepted_terms.message}</p> : null}
          </>
        ) : null}

        <div className="form-actions">
          {step > 1 ? (
            <button className="btn btn-outline-primary" type="button" onClick={() => setStep((value) => value - 1)}>Previous</button>
          ) : <span />}
          {step < 4 ? (
            <button className="btn btn-primary" type="button" onClick={goNext}>Next</button>
          ) : (
            <button className="btn btn-primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Submitting…' : 'Register'}
            </button>
          )}
        </div>
      </form>
      <p className="mt-3 mb-0">Already registered? <Link to="/login">Sign in</Link></p>
    </AuthShell>
  );
}

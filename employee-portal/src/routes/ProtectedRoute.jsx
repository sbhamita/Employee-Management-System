import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import LoadingState from '../components/LoadingState.jsx';

export function ProtectedRoute({ children }) {
  const { employee, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingState label="Checking your session" />;
  }

  if (!employee) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}

export function GuestRoute({ children }) {
  const { employee, loading } = useAuth();

  if (loading) {
    return <LoadingState label="Checking your session" />;
  }

  if (employee) {
    return <Navigate to="/employee/dashboard" replace />;
  }

  return children;
}

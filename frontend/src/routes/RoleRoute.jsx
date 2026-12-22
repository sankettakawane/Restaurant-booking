import { Navigate, Outlet } from 'react-router-dom';
import { PageLoader } from '../components/common/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLES } from '../utils/constants.js';

function getDefaultHomeForRole(role) {
  if (role === ROLES.OWNER) return '/owner';
  if (role === ROLES.SUPER_ADMIN) return '/admin';
  return '/dashboard';
}

export function RoleRoute({ allowedRoles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <PageLoader label="Checking permissions..." />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getDefaultHomeForRole(user.role)} replace />;
  }

  return <Outlet />;
}

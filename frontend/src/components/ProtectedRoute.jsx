import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ roles }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="card p-8 text-center">Loading your session…</div>;
  if (!user) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <div className="card p-8">You do not have permission to view this page as {user.role}.</div>;
  return <Outlet />;
}

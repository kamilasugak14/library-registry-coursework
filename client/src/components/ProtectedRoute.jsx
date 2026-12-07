/**
 * Обмеження доступу до маршрутів: неавторизованого користувача перенаправляє на вхід
 * (зі збереженням адреси повернення), а сторінки адміністратора відкриває лише ролі admin.
 * @module components/ProtectedRoute
 */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Spinner } from './ui.jsx';

/** @param {{requiredRole?: 'admin'}} props */
export function ProtectedRoute({ requiredRole }) {
  const { ready, user } = useAuth();
  const location = useLocation();

  if (!ready) return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (requiredRole && user.role !== requiredRole) return <Navigate to="/" replace />;
  return <Outlet />;
}

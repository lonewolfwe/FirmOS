import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { AuthLoadingScreen } from './AuthLoadingScreen';
import { UnauthorizedPage } from '../../pages/UnauthorizedPage';
import type { Permission, UserRole } from '../../types/auth';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: readonly UserRole[];
  requiredPermission?: Permission;
}

export function ProtectedRoute({
  children,
  allowedRoles,
  requiredPermission,
}: ProtectedRouteProps) {
  const { authReady, isAuthenticated, emailVerified, active, role, hasPermission } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!emailVerified) {
    return <UnauthorizedPage reason="email-unverified" />;
  }

  if (!active || !role) {
    return <UnauthorizedPage reason="membership-inactive" />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <UnauthorizedPage reason="forbidden-role" />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <UnauthorizedPage reason="forbidden-role" />;
  }

  return <>{children}</>;
}

import React from 'react';
import { useAuth } from '../context/AuthContext';
import LoadingState from './LoadingState';

export const ProtectedRoute = ({ children, allowedRoles = null, onGoHome }) => {
  const { user, role, effectiveRole, loading, initializing } = useAuth();

  if (initializing || loading) {
    return <LoadingState message="Checking your session..." />;
  }

  if (!user) {
    return (
      <div className="protected-denied panel" style={{ margin: '40px auto', maxWidth: 520, textAlign: 'center' }}>
        <h2>Session Expired</h2>
        <p>Your session is no longer valid. Please sign in again.</p>
        <button className="primary-button" onClick={() => window.location.reload()}>
          Back to Sign In
        </button>
      </div>
    );
  }

  const activeRole = effectiveRole || role;
  const isAllowed = !allowedRoles || allowedRoles.includes(activeRole) || (role === 'super_admin' && activeRole !== 'selection');

  if (!isAllowed || (allowedRoles && role !== 'super_admin' && !allowedRoles.includes(role))) {
    return (
      <div className="protected-denied panel" style={{ margin: '40px auto', maxWidth: 520, textAlign: 'center', padding: 32 }}>
        <h2>Access Restricted (403)</h2>
        <p>
          Your account role (<strong>{role}</strong>) does not have permission to access this restricted page.
        </p>
        {onGoHome && (
          <button className="primary-button" style={{ marginTop: 12 }} onClick={onGoHome}>
            Return to My Dashboard
          </button>
        )}
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;

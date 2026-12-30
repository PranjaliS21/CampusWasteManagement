import React, { useState } from 'react';
import {
  User,
  Shield,
  Database,
  CheckCircle,
  RefreshCw,
  KeyRound,
  AlertCircle,
  ArrowLeftRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';

export const Settings = ({ isLiveDatabase, onTestDbConnection }) => {
  const { user, role, switchInterface, logout } = useAuth();

  // Change password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (!currentPassword) { setPwError('Enter your current password.'); return; }
    if (newPassword.length < 8) { setPwError('New password must be at least 8 characters long.'); return; }
    if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPwError('New password must contain at least one letter and one number.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }

    setPwLoading(true);
    try {
      const res = await authApi.changePassword(currentPassword, newPassword, confirmPassword);
      setPwSuccess(res.message || 'Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwError(err.response?.data?.error || 'Unable to change your password. Please try again.');
    } finally {
      setPwLoading(false);
    }
  };

  return (
    <div className="settings-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">SYSTEM CONFIGURATION</span>
          <h1>CampusCare Settings &amp; Environment</h1>
          <p>Manage your account password, switch Super Admin interfaces, and monitor backend database connectivity.</p>
        </div>
      </div>

      <div className="settings-grid">
        {/* User Profile Card */}
        <div className="panel settings-card">
          <div className="settings-card-header">
            <User size={20} color="#2563eb" />
            <h3>Current Profile &amp; Credentials</h3>
          </div>
          <div className="profile-details-table">
            <div className="detail-row">
              <span className="label">Full Name:</span>
              <span className="value"><strong>{user?.name || "Campus User"}</strong></span>
            </div>
            <div className="detail-row">
              <span className="label">Email Address:</span>
              <span className="value">{user?.email || "—"}</span>
            </div>
            <div className="detail-row">
              <span className="label">Department:</span>
              <span className="value">{user?.department || "—"}</span>
            </div>
            <div className="detail-row">
              <span className="label">Active Role:</span>
              <span className="value">
                <span className={`badge-role role-${role}`}>
                  {role?.toUpperCase()}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Change Password */}
        <div className="panel settings-card">
          <div className="settings-card-header">
            <KeyRound size={20} color="#0d9488" />
            <h3>Change Password</h3>
          </div>
          <p className="card-desc">
            Update your account password. You will use the new password the next time you sign in.
          </p>

          {pwError && (
            <div className="login-error-banner" role="alert">
              <AlertCircle size={15} />
              <span>{pwError}</span>
            </div>
          )}
          {pwSuccess && (
            <div className="login-success-banner" role="status">
              <CheckCircle size={15} />
              <span>{pwSuccess}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="login-form" noValidate>
            <div className="form-group">
              <label htmlFor="pw-current">Current Password</label>
              <div className="input-with-icon">
                <KeyRound size={15} />
                <input
                  id="pw-current"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>
            </div>

            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="pw-new">New Password</label>
                <input
                  id="pw-new"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Min 8 chars, letters + numbers"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="pw-confirm">Confirm New Password</label>
                <input
                  id="pw-confirm"
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Repeat new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            </div>

            <label className="field-hint" style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={showPasswords}
                onChange={(e) => setShowPasswords(e.target.checked)}
              />
              Show passwords
            </label>

            <button type="submit" className="primary-button" disabled={pwLoading}>
              {pwLoading ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>

        {/* Super Admin Interface Switcher */}
        {role === 'super_admin' && switchInterface && (
          <div className="panel settings-card">
            <div className="settings-card-header">
              <Shield size={20} color="#7c3aed" />
              <h3>Super Admin — Switch Interface</h3>
            </div>
            <p className="card-desc">
              As the authorized Super Admin you can move between all three dashboards without signing out:
            </p>
            <div className="demo-role-grid">
              <button
                className={`demo-role-card ${user?.active_interface === 'admin' ? 'active' : ''}`}
                onClick={() => switchInterface('admin')}
              >
                <strong>Administrator</strong>
                <small>Approve issues, set priorities, assign staff, full analytics</small>
              </button>
              <button
                className={`demo-role-card ${user?.active_interface === 'staff' ? 'active' : ''}`}
                onClick={() => switchInterface('staff')}
              >
                <strong>Maintenance Staff</strong>
                <small>View work orders, record parts repaired/replaced and costs</small>
              </button>
              <button
                className={`demo-role-card ${user?.active_interface === 'student' ? 'active' : ''}`}
                onClick={() => switchInterface('student')}
              >
                <strong>Campus Student</strong>
                <small>Submit new grievances, track progress, view notifications</small>
              </button>
              <button
                className={`demo-role-card ${user?.active_interface === 'super_admin' ? 'active' : ''}`}
                onClick={() => switchInterface('super_admin')}
              >
                <strong>Command Center</strong>
                <small>All users, roles, audit activity, financials &amp; inventory oversight</small>
              </button>
            </div>
            <button
              type="button"
              className="secondary-button"
              style={{ marginTop: 12 }}
              onClick={() => switchInterface('selection')}
            >
              <ArrowLeftRight size={14} /> Back to Interface Selection
            </button>
          </div>
        )}

        {/* Database & Architecture Telemetry */}
        <div className="panel settings-card wide-card">
          <div className="settings-card-header">
            <Database size={20} color="#f59e0b" />
            <h3>Database &amp; Backend Connectivity</h3>
          </div>
          <div className="db-status-banner">
            <div className={`status-icon-circle ${isLiveDatabase ? 'online' : 'demo'}`}>
              <CheckCircle size={22} />
            </div>
            <div>
              <strong>Database Mode: {isLiveDatabase ? "Connected (live backend)" : "Not connected"}</strong>
              <p>
                {isLiveDatabase
                  ? "Backend Flask server is connected and serving live data."
                  : "Could not reach the CampusCare backend. Confirm the Flask server is running."}
              </p>
            </div>
            <button className="secondary-button" onClick={onTestDbConnection}>
              <RefreshCw size={14} /> Re-check Backend
            </button>
          </div>

          <div className="architecture-specs-grid">
            <div className="arch-item">
              <span className="arch-title">Frontend Framework</span>
              <span className="arch-val">React 19 + Vite 8</span>
            </div>
            <div className="arch-item">
              <span className="arch-title">Visualization</span>
              <span className="arch-val">Chart.js + react-chartjs-2</span>
            </div>
            <div className="arch-item">
              <span className="arch-title">Backend API</span>
              <span className="arch-val">Python Flask 3 + SQLAlchemy</span>
            </div>
            <div className="arch-item">
              <span className="arch-title">Relational Database</span>
              <span className="arch-val">MySQL Community Server 26 / 8.0</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;

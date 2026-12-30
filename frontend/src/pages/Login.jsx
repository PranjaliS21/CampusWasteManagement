import React, { useEffect, useRef, useState } from 'react';
import {
  Eye, EyeOff, Loader2, LogIn, Lock, Mail, ShieldCheck,
  AlertCircle, CheckCircle, KeyRound, UserPlus, User
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/api';

const RESET_LINK_TOKEN_RE = /[?&](?:token|reset)=([A-Za-z0-9_\-]+)/;

export const Login = ({ onLoginSuccess }) => {
  const { login, registerStudent, loginWithGoogle } = useAuth();
  const googleButtonRef = useRef(null);
  const googleCallbackRef = useRef(null);

  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot' | 'reset'
  const [resetToken, setResetToken] = useState('');
  const [resetTokenValid, setResetTokenValid] = useState(null);

  // Login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Student registration fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regDepartment, setRegDepartment] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');

  // Dev-mode Google OAuth fallback dialog
  const [showGoogleDevForm, setShowGoogleDevForm] = useState(false);
  const [googleDevEmail, setGoogleDevEmail] = useState('');
  const [googleDevName, setGoogleDevName] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Forgot / Reset password fields
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // Google Client ID: check Vite env first, then backend /auth/google/config
  const [googleClientId, setGoogleClientId] = useState(() => (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim());

  useEffect(() => {
    if (googleClientId) return;
    authApi.getGoogleConfig()
      .then((res) => {
        if (res?.client_id) setGoogleClientId(res.client_id);
      })
      .catch(() => {});
  }, [googleClientId]);

  useEffect(() => {
    const match = window.location.href.match(RESET_LINK_TOKEN_RE);
    if (match && match[1]) {
      setResetToken(match[1]);
      setMode('reset');
      authApi.validateResetToken(match[1])
        .then((res) => setResetTokenValid(!!res.valid))
        .catch(() => setResetTokenValid(false));
    }
  }, []);

  // ---- Google Sign-In callback ----
  useEffect(() => {
    googleCallbackRef.current = async (response) => {
      if (!response || (!response.credential && !response.access_token)) {
        setError('Google sign-in was cancelled or did not return a credential.');
        return;
      }
      setError('');
      setLoading(true);
      try {
        const data = await loginWithGoogle(response);
        if (onLoginSuccess) onLoginSuccess(data.user);
      } catch (err) {
        const serverMessage = err.response?.data?.error || err.response?.data?.message;
        setError(serverMessage || 'Unable to sign in with Google. Please try again.');
      } finally {
        setLoading(false);
      }
    };
  }, [loginWithGoogle, onLoginSuccess]);

  useEffect(() => {
    if (!googleClientId || !googleButtonRef.current || (mode !== 'login' && mode !== 'register')) return undefined;
    let cancelled = false;

    const renderGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id || !googleButtonRef.current) return;
      try {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (response) => googleCallbackRef.current?.(response),
          cancel_on_tap_outside: true,
        });
        googleButtonRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(googleButtonRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: Math.min(400, googleButtonRef.current.clientWidth || 360),
        });
      } catch (e) {
        if (!cancelled) setError('Google Sign-In failed to initialize. Check your Google Client ID origin settings.');
      }
    };

    const existingScript = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existingScript) {
      if (window.google?.accounts?.id) renderGoogleButton();
      existingScript.addEventListener('load', renderGoogleButton, { once: true });
    } else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = renderGoogleButton;
      script.onerror = () => {
        if (!cancelled) setError('Google sign-in library could not be loaded. Check internet connection or use email & password.');
      };
      document.head.appendChild(script);
    }

    return () => { cancelled = true; };
  }, [googleClientId, mode]);

  // ---- Validation ----
  const validateLogin = () => {
    if (!email.trim()) return 'Please enter your email address.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Please enter a valid email address.';
    if (!password) return 'Please enter your password.';
    return '';
  };

  const validateRegister = () => {
    if (!regName.trim()) return 'Please enter your full name.';
    if (!regEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) return 'Please enter a valid email address.';
    if (regPassword.length < 8) return 'Password must be at least 8 characters long.';
    if (!/[A-Za-z]/.test(regPassword) || !/\d/.test(regPassword)) return 'Password must contain at least one letter and one number.';
    if (regPassword !== regConfirm) return 'Password and confirmation do not match.';
    return '';
  };

  const validateReset = () => {
    if (newPassword.length < 8) return 'New password must be at least 8 characters long.';
    if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) return 'New password must contain at least one letter and one number.';
    if (newPassword !== confirmPassword) return 'New password and confirmation do not match.';
    return '';
  };

  // ---- Handlers ----
  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationError = validateLogin();
    if (validationError) { setError(validationError); return; }
    setError('');
    setLoading(true);
    try {
      const data = await login({ email: email.trim(), password });
      if (onLoginSuccess) onLoginSuccess(data.user);
    } catch (err) {
      const serverMessage = err.response?.data?.error || err.response?.data?.message;
      if (err.response?.status === 401) {
        setError('Incorrect email or password. Please try again.');
      } else if (err.response?.status === 403) {
        setError(serverMessage || 'This account is not permitted to log in.');
      } else {
        setError(serverMessage || 'Unable to reach the CampusCare server. Confirm the backend is running.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    const validationError = validateRegister();
    if (validationError) { setError(validationError); return; }
    setError('');
    setLoading(true);
    try {
      const data = await registerStudent({
        name: regName.trim(),
        email: regEmail.trim(),
        department: regDepartment.trim() || 'Campus Student',
        password: regPassword,
        confirm_password: regConfirm,
      });
      if (onLoginSuccess) onLoginSuccess(data.user);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not create student account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleDevSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = googleDevEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid Google email address (e.g. name@gmail.com).');
      return;
    }
    const payloadObj = {
      email: cleanEmail,
      name: googleDevName.trim() || cleanEmail.split('@')[0].replace(/\./g, ' '),
      email_verified: true,
    };
    setShowGoogleDevForm(false);
    await googleCallbackRef.current?.({ credential: JSON.stringify(payloadObj) });
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    if (!forgotEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forgotEmail.trim())) {
      setError('Please enter your registered email address.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await authApi.forgotPassword(forgotEmail.trim());
      setForgotSent(true);
      if (res.dev_reset_link) {
        setSuccess(`Development reset link (SMTP not configured): ${res.dev_reset_link}`);
      } else {
        setSuccess('If that email is registered and active, a password reset link has been sent to that inbox.');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to send the reset email. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    const validationError = validateReset();
    if (validationError) { setError(validationError); return; }
    setError('');
    setLoading(true);
    try {
      const res = await authApi.resetPassword(resetToken, newPassword, confirmPassword);
      setSuccess(res.message || 'Password has been reset. You can now log in.');
      window.history.replaceState({}, '', window.location.pathname);
      setMode('login');
    } catch (err) {
      setError(err.response?.data?.error || 'Unable to reset your password. The link may have expired.');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (m) => {
    setMode(m);
    setError('');
    setSuccess('');
    setForgotSent(false);
    setShowGoogleDevForm(false);
  };

  const renderHeader = () => (
    <div className="login-brand-header">
      <div className="login-brand-icon">
        <ShieldCheck size={28} />
      </div>
      <h2>CampusCare</h2>
      <p>Campus Waste &amp; Damage Management System</p>
    </div>
  );

  const renderMessages = () => (
    <>
      {error && (
        <div className="login-error-banner" role="alert">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="login-success-banner" role="status">
          <CheckCircle size={15} />
          <span>{success}</span>
        </div>
      )}
    </>
  );

  if (mode === 'forgot') {
    return (
      <div className="login-page-container">
        <div className="login-card panel">
          {renderHeader()}
          {renderMessages()}

          {forgotSent ? (
            <div className="login-form">
              <p className="field-hint" style={{ textAlign: 'center' }}>
                Check the registered email inbox for the secure, time-limited password reset link.
              </p>
              <button type="button" className="primary-button login-submit-btn" onClick={() => switchMode('login')}>
                Back to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleForgot} className="login-form" noValidate>
              <div className="form-group">
                <label htmlFor="forgot-email">Registered Email Address</label>
                <div className="input-with-icon">
                  <Mail size={16} />
                  <input
                    id="forgot-email"
                    type="email"
                    autoComplete="email"
                    placeholder="Enter your registered email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                  />
                </div>
              </div>

              <button type="submit" className="primary-button login-submit-btn" disabled={loading}>
                {loading ? <Loader2 size={16} className="spin-icon" /> : <Mail size={16} />}
                {loading ? 'Sending reset link...' : 'Send Password Reset Email'}
              </button>
            </form>
          )}

          <p className="login-mode-switch">
            Remembered it?{' '}
            <button type="button" className="link-button" onClick={() => switchMode('login')}>
              Back to Sign In
            </button>
          </p>
        </div>
      </div>
    );
  }

  if (mode === 'reset') {
    return (
      <div className="login-page-container">
        <div className="login-card panel">
          {renderHeader()}
          {renderMessages()}

          {resetTokenValid === false ? (
            <div className="login-form">
              <p className="field-hint" style={{ textAlign: 'center' }}>
                This reset link is invalid, expired, or already used.
              </p>
              <button type="button" className="primary-button login-submit-btn" onClick={() => switchMode('forgot')}>
                Request a New Reset Link
              </button>
            </div>
          ) : (
            <form onSubmit={handleReset} className="login-form" noValidate>
              <div className="form-group">
                <label htmlFor="new-password">New Password</label>
                <div className="input-with-icon">
                  <KeyRound size={16} />
                  <input
                    id="new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="At least 8 chars, letters + numbers"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  >
                    {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="confirm-password">Confirm New Password</label>
                <div className="input-with-icon">
                  <KeyRound size={16} />
                  <input
                    id="confirm-password"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              </div>

              <button type="submit" className="primary-button login-submit-btn" disabled={loading}>
                {loading ? <Loader2 size={16} className="spin-icon" /> : <KeyRound size={16} />}
                {loading ? 'Resetting password...' : 'Set New Password'}
              </button>
            </form>
          )}

          <p className="login-mode-switch">
            <button type="button" className="link-button" onClick={() => switchMode('login')}>
              Back to Sign In
            </button>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="login-page-container">
      <div className="login-card panel">
        {renderHeader()}

        <div className="auth-tabs" style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button
            type="button"
            className={mode === 'login' ? 'primary-button' : 'secondary-button'}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => switchMode('login')}
          >
            <LogIn size={15} /> Sign In
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'primary-button' : 'secondary-button'}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => switchMode('register')}
          >
            <UserPlus size={15} /> Student Sign Up
          </button>
        </div>

        {renderMessages()}

        {mode === 'login' ? (
          <form onSubmit={handleSubmit} className="login-form" noValidate>
            <div className="form-group">
              <label htmlFor="login-email">Email Address</label>
              <div className="input-with-icon">
                <Mail size={16} />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="Enter your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="login-password">Password</label>
              <div className="input-with-icon">
                <Lock size={16} />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button type="submit" className="primary-button login-submit-btn" disabled={loading}>
              {loading ? <Loader2 size={16} className="spin-icon" /> : <LogIn size={16} />}
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="login-form" noValidate>
            <p className="field-hint" style={{ margin: '0 0 8px' }}>
              Create a <strong>Student</strong> account to report and track campus issues.
            </p>
            <div className="form-group">
              <label htmlFor="reg-name">Full Name</label>
              <div className="input-with-icon">
                <User size={16} />
                <input
                  id="reg-name"
                  type="text"
                  placeholder="Your full name"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="reg-email">Email Address (Gmail or Campus Email)</label>
              <div className="input-with-icon">
                <Mail size={16} />
                <input
                  id="reg-email"
                  type="email"
                  placeholder="you@gmail.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="reg-dept">Department / Semester (Optional)</label>
              <input
                id="reg-dept"
                type="text"
                placeholder="e.g. AI & DS / 4th Sem"
                value={regDepartment}
                onChange={(e) => setRegDepartment(e.target.value)}
              />
            </div>
            <div className="form-row-2">
              <div className="form-group">
                <label htmlFor="reg-password">Password</label>
                <input
                  id="reg-password"
                  type="password"
                  placeholder="Min 8 chars, letters + numbers"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="reg-confirm">Confirm Password</label>
                <input
                  id="reg-confirm"
                  type="password"
                  placeholder="Repeat password"
                  value={regConfirm}
                  onChange={(e) => setRegConfirm(e.target.value)}
                />
              </div>
            </div>
            <button type="submit" className="primary-button login-submit-btn" disabled={loading}>
              {loading ? <Loader2 size={16} className="spin-icon" /> : <UserPlus size={16} />}
              {loading ? 'Creating Student Account...' : 'Create Student Account'}
            </button>
          </form>
        )}

        <div className="login-divider"><span>or continue with Google</span></div>
        {googleClientId ? (
          <div className="google-signin-button" ref={googleButtonRef} />
        ) : (
          <div className="google-demo-wrapper">
            {!showGoogleDevForm ? (
              <button
                type="button"
                className="google-sso-btn"
                onClick={() => setShowGoogleDevForm(true)}
                title="Sign in or register as a Student with your Google account"
              >
                <svg className="google-sso-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                </svg>
                <span>Continue with Google</span>
              </button>
            ) : (
              <form onSubmit={handleGoogleDevSubmit} className="panel" style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 8 }}>
                <div className="form-group" style={{ marginBottom: 8 }}>
                  <label htmlFor="google-dev-email">Google Email (Gmail or Institutional)</label>
                  <input
                    id="google-dev-email"
                    type="email"
                    required
                    placeholder="student@gmail.com"
                    value={googleDevEmail}
                    onChange={(e) => setGoogleDevEmail(e.target.value)}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 10 }}>
                  <label htmlFor="google-dev-name">Display Name (Optional)</label>
                  <input
                    id="google-dev-name"
                    type="text"
                    placeholder="Your Name"
                    value={googleDevName}
                    onChange={(e) => setGoogleDevName(e.target.value)}
                  />
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" className="primary-button" style={{ flex: 1, justifyContent: 'center' }} disabled={loading}>
                    Continue with Google
                  </button>
                  <button type="button" className="secondary-button" onClick={() => setShowGoogleDevForm(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
            <p className="field-hint google-signin-note">
              Open Student Google Sign-In (Gmail &amp; institutional accounts supported). Set <code>GOOGLE_CLIENT_ID</code> in <code>backend/.env</code> for Google OAuth popup.
            </p>
          </div>
        )}

        <div className="login-links-row">
          <button type="button" className="link-button" onClick={() => switchMode('forgot')}>
            Forgot Password?
          </button>
        </div>
      </div>
    </div>
  );
};

export default Login;

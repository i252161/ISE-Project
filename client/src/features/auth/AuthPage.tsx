import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AuthApiError, login, register, startDemoSession, type AuthStudent } from '../../session';

type Mode = 'login' | 'signup';

export function AuthPage({ initialMode, onAuthenticated }: { initialMode: Mode; onAuthenticated: (student: AuthStudent) => void }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    setMode(initialMode);
    setError('');
    setFieldErrors({});
  }, [initialMode]);

  const passwordStrength = useMemo(() => {
    const score = [password.length >= 12, /[a-z]/.test(password), /[A-Z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)]
      .filter(Boolean).length;
    if (password.length === 0) return null;
    if (score <= 2) return { label: 'Keep going', level: 'low' };
    if (score <= 4) return { label: 'Good', level: 'medium' };
    return { label: 'Strong', level: 'high' };
  }, [password]);

  function emailIssue(value: string): string {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? '' : 'Enter a valid email address.';
  }

  function updateFieldError(field: string, value: string) {
    setFieldErrors((current) => {
      const next = { ...current };
      if (value) next[field] = value;
      else delete next[field];
      return next;
    });
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = 'Enter a valid email address.';
    if (mode === 'signup') {
      if (displayName.trim().length < 1 || displayName.trim().length > 100) next.displayName = 'Enter a name between 1 and 100 characters.';
      const length = Array.from(password).length;
      if (length < 12) next.password = 'Use at least 12 characters.';
      else if (length > 128) next.password = 'Use no more than 128 characters.';
      if (password !== confirmPassword) next.confirmPassword = 'Passwords do not match.';
    } else if (!password) {
      next.password = 'Enter your password.';
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    if (!validate()) return;
    setBusy(true);
    try {
      const student = mode === 'signup'
        ? await register(displayName.trim(), email.trim(), password)
        : await login(email.trim(), password);
      onAuthenticated(student);
    } catch (cause) {
      if (cause instanceof AuthApiError && Object.keys(cause.fieldErrors).length > 0) {
        setFieldErrors(cause.fieldErrors);
      } else {
        setError(cause instanceof Error ? cause.message : 'We could not sign you in. Try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function continueAsDemo() {
    setError('');
    setBusy(true);
    try {
      onAuthenticated(await startDemoSession());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The demo session could not be started.');
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    window.location.hash = next === 'signup' ? '#/signup' : '#/login';
    setError('');
    setFieldErrors({});
    setPassword('');
    setConfirmPassword('');
  }

  return (
    <main className="auth-shell">
      <section className="auth-story" aria-label="Planner introduction">
        <div className="auth-brand-mark" aria-hidden="true">DP</div>
        <p className="app-eyebrow">A CLEARER STUDY PLAN</p>
        <h1>Make space for the work that matters.</h1>
        <p>Bring deadlines, available study time, and progress into one calm view.</p>
        <ul className="auth-benefits">
          <li><span aria-hidden="true">01</span> See when to start each assignment</li>
          <li><span aria-hidden="true">02</span> Plan study hours around your week</li>
          <li><span aria-hidden="true">03</span> Keep your progress in sync</li>
        </ul>
        <div className="auth-story-orbit" aria-hidden="true"><span /><span /><span /></div>
      </section>

      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-card-heading">
          <p className="auth-kicker">STUDENT WORKSPACE</p>
          <h2 id="auth-title">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
          <p>{mode === 'login' ? 'Sign in to continue planning your week.' : 'Set up a private workspace for your study plan.'}</p>
        </div>

        <div className="auth-mode-switch" role="group" aria-label="Account access">
          <button type="button" className={mode === 'login' ? 'is-selected' : ''} aria-pressed={mode === 'login'} onClick={() => switchMode('login')}>Sign in</button>
          <button type="button" className={mode === 'signup' ? 'is-selected' : ''} aria-pressed={mode === 'signup'} onClick={() => switchMode('signup')}>Create account</button>
        </div>

        <form className="auth-form" onSubmit={submit} noValidate>
          {mode === 'signup' && (
            <label className="auth-field" htmlFor="auth-name">
              <span>Your name</span>
              <input id="auth-name" autoComplete="name" maxLength={100} value={displayName} onChange={(event) => { const value = event.target.value; setDisplayName(value); if (fieldErrors.displayName) updateFieldError('displayName', value.trim() ? '' : 'Enter your name.'); }} onBlur={() => updateFieldError('displayName', displayName.trim() ? '' : 'Enter your name.')} aria-invalid={Boolean(fieldErrors.displayName)} aria-describedby={fieldErrors.displayName ? 'auth-name-error' : undefined} />
              {fieldErrors.displayName && <span className="field-error" id="auth-name-error">{fieldErrors.displayName}</span>}
            </label>
          )}
          <label className="auth-field" htmlFor="auth-email">
            <span>Email address</span>
            <input id="auth-email" type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => { const value = event.target.value; setEmail(value); if (fieldErrors.email) updateFieldError('email', emailIssue(value)); }} onBlur={() => updateFieldError('email', emailIssue(email))} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined} />
            {fieldErrors.email && <span className="field-error" id="auth-email-error">{fieldErrors.email}</span>}
          </label>
          <label className="auth-field" htmlFor="auth-password">
            <span>Password</span>
            <span className="password-input-wrap">
              <input id="auth-password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={mode === 'signup' ? 12 : undefined} maxLength={128} value={password} onChange={(event) => { const value = event.target.value; setPassword(value); if (fieldErrors.password && mode === 'signup') updateFieldError('password', Array.from(value).length >= 12 ? '' : 'Use at least 12 characters.'); }} onBlur={() => { if (mode === 'signup' && Array.from(password).length < 12) updateFieldError('password', 'Use at least 12 characters.'); }} aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? 'auth-password-error' : mode === 'signup' ? 'password-guidance' : undefined} />
              <button className="password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
            </span>
            {fieldErrors.password && <span className="field-error" id="auth-password-error">{fieldErrors.password}</span>}
            {mode === 'signup' && (
              <span className="password-guidance" id="password-guidance">
                <span>Use 12–128 characters.</span>
                {passwordStrength && <span className={`strength strength-${passwordStrength.level}`}><span className="strength-bar" />Password strength: {passwordStrength.label}</span>}
              </span>
            )}
          </label>
          {mode === 'signup' && (
            <label className="auth-field" htmlFor="auth-confirm-password">
              <span>Confirm password</span>
              <input id="auth-confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" maxLength={128} value={confirmPassword} onChange={(event) => { const value = event.target.value; setConfirmPassword(value); if (value) updateFieldError('confirmPassword', value === password ? '' : 'Passwords do not match.'); }} onBlur={() => { if (confirmPassword && confirmPassword !== password) updateFieldError('confirmPassword', 'Passwords do not match.'); }} aria-invalid={Boolean(fieldErrors.confirmPassword)} aria-describedby={fieldErrors.confirmPassword ? 'auth-confirm-error' : undefined} />
              {fieldErrors.confirmPassword && <span className="field-error" id="auth-confirm-error">{fieldErrors.confirmPassword}</span>}
            </label>
          )}

          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        </form>

        <div className="auth-divider"><span>or</span></div>
        <button className="demo-entry" type="button" disabled={busy} onClick={() => void continueAsDemo()}>
          Continue with demo data <span aria-hidden="true">→</span>
        </button>
        <p className="auth-footnote">Password recovery by email is not available in this build. Your password is used only to verify your account.</p>
      </section>
    </main>
  );
}

import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import { Logo } from '../components/Logo';
import { Spinner } from '../components/Loader';
import { AlertIcon, ArrowRightIcon, CheckIcon } from '../components/Icons';

function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="auth">
      <aside className="auth__aside">
        <Link to="/" className="auth__brand" aria-label="Abumusa AI home">
          <Logo size={40} tone="light" />
        </Link>
        <div className="auth__aside-body">
          <h2>Knowledge that benefits, intelligence that respects.</h2>
          <p>
            Abumusa AI serves Muslims and non-Muslims alike — for study, science, programming,
            research and the questions of everyday life.
          </p>
          <ul>
            <li>
              <CheckIcon size={16} /> Qur&apos;an and Sunnah with references
            </li>
            <li>
              <CheckIcon size={16} /> Private, per-account conversation history
            </li>
            <li>
              <CheckIcon size={16} /> No fabricated sources, ever
            </li>
          </ul>
        </div>
        <p className="auth__aside-foot">Knowledge, Intelligence and Beneficial Innovation.</p>
      </aside>

      <main className="auth__main">
        <div className="auth__card">
          <div className="auth__card-head">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          {children}
          <div className="auth__foot">{footer}</div>
        </div>
      </main>
    </div>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="alert alert--error" role="alert">
      <AlertIcon size={17} />
      <span>{message}</span>
    </div>
  );
}

export function LoginPage() {
  const { login } = useApp();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
      navigate('/chat', { replace: true });
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue your conversations with Abumusa AI."
      footer={
        <>
          New to Abumusa AI? <Link to="/register">Create an account</Link>
        </>
      }
    >
      <form className="form" onSubmit={submit}>
        <FormError message={error} />
        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Your password"
          />
        </label>
        <div className="form__row">
          <Link to="/forgot-password" className="link">
            Forgot your password?
          </Link>
        </div>
        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
          {busy ? <Spinner size={17} /> : null}
          {busy ? 'Signing in…' : 'Sign in'}
          {!busy ? <ArrowRightIcon size={17} /> : null}
        </button>
      </form>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { register } = useApp();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await register(name.trim(), email.trim(), password);
      navigate('/chat', { replace: true });
    } catch (registerError) {
      setError(registerError instanceof Error ? registerError.message : 'Could not create the account.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Free to start. Your conversations stay private to your account."
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      <form className="form" onSubmit={submit}>
        <FormError message={error} />
        <label className="field">
          <span>Name</span>
          <input
            type="text"
            autoComplete="name"
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="How should Abumusa AI address you?"
          />
        </label>
        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="At least 8 characters"
            />
          </label>
          <label className="field">
            <span>Confirm password</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              placeholder="Repeat password"
            />
          </label>
        </div>
        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
          {busy ? <Spinner size={17} /> : null}
          {busy ? 'Creating account…' : 'Create account'}
          {!busy ? <ArrowRightIcon size={17} /> : null}
        </button>
        <p className="form__note">
          By creating an account you agree to use Abumusa AI for beneficial purposes and to treat
          others with respect.
        </p>
      </form>
    </AuthLayout>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const result = await api.forgotPassword(email.trim());
      setMessage(result.message);
    } catch (recoveryError) {
      setError(recoveryError instanceof Error ? recoveryError.message : 'Could not start password recovery.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We will email you a secure link to choose a new password."
      footer={
        <>
          Remembered it? <Link to="/login">Back to sign in</Link>
        </>
      }
    >
      <form className="form" onSubmit={submit}>
        <FormError message={error} />
        {message ? (
          <div className="alert alert--success" role="status">
            <CheckIcon size={17} />
            <span>{message}</span>
          </div>
        ) : null}
        <label className="field">
          <span>Email address</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </label>
        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>
          {busy ? <Spinner size={17} /> : null}
          {busy ? 'Sending…' : 'Send reset link'}
        </button>
        <p className="form__note">
          Email recovery uses Supabase Auth. If it is not connected on this deployment, you can
          still change your password from Settings while signed in.
        </p>
      </form>
    </AuthLayout>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const accessToken = params.get('access_token') || hash.get('access_token') || '';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!accessToken) {
      setError('This reset link is incomplete. Please request a new one from the sign-in page.');
      return;
    }
    if (password.length < 8) {
      setError('Choose a password with at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await api.resetPassword(accessToken, password);
      setDone(true);
      window.setTimeout(() => navigate('/login', { replace: true }), 2200);
    } catch (resetError) {
      setError(resetError instanceof Error ? resetError.message : 'Could not reset the password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Enter a strong password for your Abumusa AI account."
      footer={
        <>
          <Link to="/login">Back to sign in</Link>
        </>
      }
    >
      <form className="form" onSubmit={submit}>
        <FormError message={error} />
        {done ? (
          <div className="alert alert--success" role="status">
            <CheckIcon size={17} />
            <span>Password updated. Taking you to the sign-in page…</span>
          </div>
        ) : null}
        <label className="field">
          <span>New password</span>
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 8 characters"
          />
        </label>
        <label className="field">
          <span>Confirm new password</span>
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder="Repeat password"
          />
        </label>
        <button type="submit" className="btn btn--primary btn--block" disabled={busy || done}>
          {busy ? <Spinner size={17} /> : null}
          {busy ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </AuthLayout>
  );
}

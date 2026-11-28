import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { api } from '../lib/api';
import type { LanguageCode, ThemeMode } from '../lib/types';
import { uiLanguages } from '../lib/i18n';
import { Logo } from '../components/Logo';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Spinner } from '../components/Loader';
import { AlertIcon, ArrowRightIcon, CheckIcon, LogoutIcon, ShieldIcon, TrashIcon } from '../components/Icons';

const LANGUAGE_OPTIONS: { value: LanguageCode; label: string }[] = [
  { value: 'auto', label: 'Detect automatically' },
  { value: 'en', label: 'English' },
  { value: 'ha', label: 'Hausa' },
  { value: 'ar', label: 'العربية — Arabic' },
  { value: 'fr', label: 'Français — French' },
  { value: 'sw', label: 'Kiswahili — Swahili' },
  { value: 'ur', label: 'اردو — Urdu' },
  { value: 'id', label: 'Bahasa Indonesia' },
  { value: 'tr', label: 'Türkçe — Turkish' },
];

const THEMES: { value: ThemeMode; label: string; description: string }[] = [
  { value: 'light', label: 'Light', description: 'White and gold, bright and clear' },
  { value: 'dark', label: 'Dark', description: 'Deep blue, easy on the eyes at night' },
  { value: 'system', label: 'System', description: 'Follow your device setting' },
];

export default function SettingsPage() {
  const { user, config, theme, setTheme, uiLanguage, setUiLanguage, saveProfile, logout, t } = useApp();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name ?? '');
  const [language, setLanguage] = useState<LanguageCode>(user?.language ?? 'auto');
  const [profileStatus, setProfileStatus] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearStatus, setClearStatus] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!user) return null;

  const onSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setSavingProfile(true);
    setProfileStatus(null);
    setProfileError(null);
    try {
      await saveProfile({ name: name.trim(), language });
      setProfileStatus('Your account details have been saved.');
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Could not save your details.');
    } finally {
      setSavingProfile(false);
    }
  };

  const onChangePassword = async (event: FormEvent) => {
    event.preventDefault();
    setSavingPassword(true);
    setPasswordStatus(null);
    setPasswordError(null);
    try {
      const result = await api.changePassword(currentPassword, newPassword);
      setPasswordStatus(result.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Could not change your password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const onClearConversations = async () => {
    setClearing(true);
    setClearStatus(null);
    try {
      const result = await api.deleteAllConversations();
      setClearStatus(`${result.deleted} conversation${result.deleted === 1 ? '' : 's'} deleted.`);
      setConfirmClear(false);
    } catch (error) {
      setClearStatus(error instanceof Error ? error.message : 'Could not delete your conversations.');
    } finally {
      setClearing(false);
    }
  };

  const onDeleteAccount = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteAccount(deletePassword);
      await logout();
      navigate('/', { replace: true });
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Could not delete your account.');
      setDeleting(false);
    }
  };

  return (
    <div className="page page--settings">
      <header className="page__topbar">
        <Logo size={32} />
        <div className="page__topbar-actions">
          <Link to="/chat" className="btn btn--ghost btn--sm">
            <ArrowRightIcon size={16} />
            <span>{t('nav.backToChat')}</span>
          </Link>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => {
              void logout().then(() => navigate('/'));
            }}
          >
            <LogoutIcon size={16} />
            <span>{t('nav.signOut')}</span>
          </button>
        </div>
      </header>

      <main className="settings">
        <div className="settings__intro">
          <h1>{t('settings.title')}</h1>
          <p>Manage your account, language, appearance and privacy.</p>
        </div>

        <section className="card">
          <div className="card__head">
            <h2>{t('settings.account')}</h2>
            <p>Your name appears on your conversations. Your email is never shown publicly.</p>
          </div>
          <form className="card__body" onSubmit={onSaveProfile}>
            <label className="field">
              <span className="field__label">Full name</span>
              <input
                className="input"
                value={name}
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
                autoComplete="name"
                required
              />
            </label>
            <label className="field">
              <span className="field__label">Email address</span>
              <input className="input" value={user.email} readOnly disabled />
              <span className="field__hint">
                {config?.storage.mode === 'supabase'
                  ? 'Your email is managed by Supabase Auth.'
                  : 'Email changes are available once Supabase is connected.'}
              </span>
            </label>
            <label className="field">
              <span className="field__label">Answer language</span>
              <select
                className="input"
                value={language}
                onChange={(event) => setLanguage(event.target.value as LanguageCode)}
              >
                {LANGUAGE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span className="field__hint">
                Abumusa AI replies in this language, or in the language you write in when set to
                automatic.
              </span>
            </label>

            {profileStatus ? (
              <p className="status status--ok">
                <CheckIcon size={16} /> {profileStatus}
              </p>
            ) : null}
            {profileError ? (
              <p className="status status--error">
                <AlertIcon size={16} /> {profileError}
              </p>
            ) : null}

            <div className="card__actions">
              <button type="submit" className="btn btn--primary" disabled={savingProfile}>
                {savingProfile ? <Spinner size={16} /> : null}
                Save changes
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card__head">
            <h2>{t('settings.preferences')}</h2>
            <p>Choose how Abumusa AI looks and which language the interface uses.</p>
          </div>
          <div className="card__body">
            <div className="field">
              <span className="field__label">Theme</span>
              <div className="theme-grid">
                {THEMES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`theme-option${theme === option.value ? ' theme-option--active' : ''}`}
                    onClick={() => setTheme(option.value)}
                    aria-pressed={theme === option.value}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.description}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="field__label">Interface language</span>
              <div className="lang-grid">
                {uiLanguages.map((option) => (
                  <button
                    key={option.code}
                    type="button"
                    className={`lang-option${uiLanguage === option.code ? ' lang-option--active' : ''}`}
                    onClick={() => setUiLanguage(option.code)}
                    aria-pressed={uiLanguage === option.code}
                  >
                    <strong>{option.native}</strong>
                    <span>{option.label}</span>
                  </button>
                ))}
              </div>
              <span className="field__hint">
                Arabic switches the interface to right-to-left. More languages are prepared in the
                translation layer.
              </span>
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <h2>Password</h2>
            <p>Use at least 8 characters. Changing your password signs out other devices.</p>
          </div>
          <form className="card__body" onSubmit={onChangePassword}>
            <label className="field">
              <span className="field__label">Current password</span>
              <input
                className="input"
                type="password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <label className="field">
              <span className="field__label">New password</span>
              <input
                className="input"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>

            {passwordStatus ? (
              <p className="status status--ok">
                <CheckIcon size={16} /> {passwordStatus}
              </p>
            ) : null}
            {passwordError ? (
              <p className="status status--error">
                <AlertIcon size={16} /> {passwordError}
              </p>
            ) : null}

            <div className="card__actions">
              <button type="submit" className="btn btn--primary" disabled={savingPassword}>
                {savingPassword ? <Spinner size={16} /> : null}
                Update password
              </button>
            </div>
          </form>
        </section>

        <section className="card">
          <div className="card__head">
            <h2>{t('settings.privacy')}</h2>
            <p>You control your conversations. Nothing is shared with other users.</p>
          </div>
          <div className="card__body">
            <div className="info-row">
              <ShieldIcon size={18} />
              <div>
                <strong>Conversation storage</strong>
                <p>
                  {config?.storage.mode === 'supabase'
                    ? 'Stored in Supabase with row-level security, so only your account can read your messages.'
                    : 'Stored on this server in local mode. Connect Supabase for per-user row-level security in the database.'}
                </p>
              </div>
            </div>
            <div className="info-row">
              <AlertIcon size={18} />
              <div>
                <strong>AI provider</strong>
                <p>
                  {config?.ai.configured
                    ? `Messages are sent to ${config.ai.provider} (${config.ai.model}) to generate answers. The API key stays on the server.`
                    : 'No AI provider is connected. Add the provider key on the server to enable answers.'}
                </p>
              </div>
            </div>

            {clearStatus ? <p className="status status--ok">{clearStatus}</p> : null}

            <div className="card__actions">
              <button type="button" className="btn btn--outline" onClick={() => setConfirmClear(true)}>
                <TrashIcon size={16} />
                Delete all conversations
              </button>
            </div>
          </div>
        </section>

        <section className="card card--danger">
          <div className="card__head">
            <h2>{t('settings.danger')}</h2>
            <p>Deleting your account removes your profile, conversations and messages permanently.</p>
          </div>
          <div className="card__body">
            <div className="card__actions">
              <button type="button" className="btn btn--danger" onClick={() => setConfirmDelete(true)}>
                <TrashIcon size={16} />
                Delete my account
              </button>
            </div>
          </div>
        </section>

        <p className="settings__foot">
          Abumusa AI · Knowledge, Intelligence and Beneficial Innovation. Islamic content is
          presented with references where available; always verify with qualified scholars.
        </p>
      </main>

      <ConfirmDialog
        open={confirmClear}
        title="Delete all conversations?"
        description="Every conversation and message in your account will be permanently removed."
        confirmLabel="Delete everything"
        busy={clearing}
        destructive
        onConfirm={() => void onClearConversations()}
        onCancel={() => setConfirmClear(false)}
      />

      <ConfirmDialog
        open={confirmDelete}
        title="Delete your account?"
        description="This permanently removes your profile, conversations and messages. This cannot be undone."
        confirmLabel={deleting ? 'Deleting…' : 'Delete account permanently'}
        busy={deleting}
        destructive
        onConfirm={() => void onDeleteAccount()}
        onCancel={() => {
          setConfirmDelete(false);
          setDeletePassword('');
          setDeleteError(null);
        }}
      >
        <label className="field">
          <span className="field__label">Confirm your password</span>
          <input
            className="input"
            type="password"
            value={deletePassword}
            onChange={(event) => setDeletePassword(event.target.value)}
            autoComplete="current-password"
            placeholder="Your password"
          />
        </label>
        {deleteError ? <p className="status status--error">{deleteError}</p> : null}
      </ConfirmDialog>
    </div>
  );
}

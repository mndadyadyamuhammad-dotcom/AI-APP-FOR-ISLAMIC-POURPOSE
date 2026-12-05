import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { AdminOverview, AiProviderOption, FreeTierReport } from '../lib/types';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { AlertIcon, Spinner } from '../components/Loader';
import { ShieldCheckIcon } from '../components/WorkspaceIcons';

interface TestResult {
  ok: boolean;
  model?: string;
  latencyMs?: number;
  sample?: string;
  code?: string;
  message?: string;
  retryable?: boolean;
}

export default function AdminPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<TestResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [report, setReport] = useState<FreeTierReport | null>(null);
  const [providers, setProviders] = useState<AiProviderOption[]>([]);
  const [activeProvider, setActiveProvider] = useState('');
  const [savingProvider, setSavingProvider] = useState(false);
  const [providerNotice, setProviderNotice] = useState<string | null>(null);

  const load = async () => {
    try {
      const data = await api.adminOverview();
      setOverview(data);
      const catalog = await api.adminAiProviders();
      setProviders(catalog.providers);
      setActiveProvider(catalog.active || '');
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : 'The admin overview could not load.';
      setError(message);
      if (message.toLowerCase().includes('owner') || message.toLowerCase().includes('forbidden')) setForbidden(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    try {
      const result = await api.adminTest();
      setTest(result as TestResult);
    } catch (testError) {
      setTest({
        ok: false,
        message: testError instanceof Error ? testError.message : 'The provider test could not run.',
      });
    } finally {
      setTesting(false);
    }
  };

  const checkFreeTier = async () => {
    setChecking(true);
    setReport(null);
    try {
      const result = await api.adminAiDiagnostics();
      setReport(result);
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : 'The free-tier check could not run.');
    } finally {
      setChecking(false);
    }
  };

  const saveProvider = async () => {
    setSavingProvider(true);
    setProviderNotice(null);
    try {
      const result = await api.adminSetProvider(activeProvider);
      setProviders(result.providers);
      setActiveProvider(result.active || '');
      const chosen = result.providers.find((option) => option.id === result.active);
      setProviderNotice(
        result.active
          ? `Saved. ${chosen?.label || result.active} now answers chats.`
          : 'Saved. The app will use the first provider that has a configured key.',
      );
    } catch (saveError) {
      setProviderNotice(saveError instanceof Error ? saveError.message : 'The provider could not be changed.');
    } finally {
      setSavingProvider(false);
    }
  };

  const clearLogs = async () => {
    if (!window.confirm('Clear the recorded error log?')) return;
    try {
      await api.adminClearLogs();
      setOverview((current) => (current ? { ...current, logs: [] } : current));
    } catch (clearError) {
      setError(clearError instanceof Error ? clearError.message : 'The log could not be cleared.');
    }
  };

  return (
    <WorkspaceLayout>
      <div className="page">
        <header className="page__head">
          <div>
            <h1>Administration</h1>
            <p>Provider configuration, usage and error logs. API keys are never sent to the browser.</p>
          </div>
          <div className="page__actions">
            <button type="button" className="button" onClick={() => void checkFreeTier()} disabled={checking}>
              {checking ? <Spinner size={16} /> : null}
              {checking ? 'Checking free-tier eligibility…' : 'Check free-tier eligibility'}
            </button>
            <button type="button" className="button button--primary" onClick={() => void runTest()} disabled={testing}>
              {testing ? <Spinner size={16} /> : <ShieldCheckIcon size={16} />}
              {testing ? 'Testing provider…' : 'Test AI provider'}
            </button>
          </div>
        </header>

        {report ? (
          <section className={`banner ${report.verdict === 'free_tier_ok' ? 'banner--info' : 'banner--error'}`} role="status">
            <div>
              <strong>
                {report.verdict === 'free_tier_ok'
                  ? `Free-tier eligible — real answer received from ${report.workingModel}`
                  : `Verdict: ${report.verdict.replace(/_/g, ' ')}`}
              </strong>
              <p>{report.summary}</p>
              {report.detail ? <p className="muted">Provider said: {report.detail}</p> : null}

              {report.models.length > 0 ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Model</th>
                        <th>HTTP</th>
                        <th>Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.models.map((entry) => (
                        <tr key={entry.model}>
                          <td>{entry.model}</td>
                          <td>{entry.status}</td>
                          <td>{entry.ok ? `OK — “${entry.sample}”` : entry.detail || 'No text returned'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {report.remedy.length > 0 ? (
                <>
                  <strong>Free (no billing) fix</strong>
                  <ol>
                    {report.remedy.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ol>
                </>
              ) : null}

              {report.verificationNotes?.length ? (
                <>
                  <strong>About account verification</strong>
                  <ul>
                    {report.verificationNotes.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
          </section>
        ) : null}

        {forbidden ? (
          <div className="banner banner--warn" role="status">
            <AlertIcon size={18} />
            <div>
              <strong>Owner access only</strong>
              <p>
                This area is limited to the application owner. Set <code>OWNER_EMAILS</code> in the environment to include your
                account, or sign in with the first registered account.
              </p>
            </div>
          </div>
        ) : null}

        {error && !forbidden ? (
          <div className="banner banner--error" role="alert">
            <AlertIcon size={18} />
            <p>{error}</p>
          </div>
        ) : null}

        {test ? (
          <div className={`banner ${test.ok ? 'banner--info' : 'banner--error'}`} role="status">
            <div>
              <strong>{test.ok ? `Provider responded (${test.model})` : `Provider test failed: ${test.code || 'error'}`}</strong>
              <p>
                {test.ok
                  ? `${test.latencyMs} ms · “${test.sample}”`
                  : `${test.message || 'No detail returned.'}${test.retryable ? ' This is usually temporary.' : ''}`}
              </p>
            </div>
          </div>
        ) : null}

        {overview ? (
          <section className="card">
            <div className="card__head">
              <h2>Active AI provider</h2>
            </div>
            <p className="muted">
              Choose which configured provider answers chats. Gemini stays available as an option — switching never deletes a key.
              Providers without a key are disabled until that key is added. The key-free option needs no setup but is rate limited.
            </p>
            <label className="field">
              <span>Provider</span>
              <select value={activeProvider} onChange={(event) => setActiveProvider(event.target.value)}>
                <option value="">Automatic (first configured key)</option>
                {providers.map((option) => (
                  <option key={option.id} value={option.id} disabled={!option.configured}>
                    {option.label}
                    {option.configured ? ` — ${option.model}` : ` — add ${option.keyEnvs.join(' or ')}`}
                  </option>
                ))}
              </select>
            </label>
            {providers.find((option) => option.id === activeProvider)?.note ? (
              <p className="muted" role="note">
                {providers.find((option) => option.id === activeProvider)?.note}
              </p>
            ) : null}
            <div className="page__actions">
              <button
                type="button"
                className="button button--primary"
                onClick={() => void saveProvider()}
                disabled={savingProvider}
              >
                {savingProvider ? <Spinner size={16} /> : null}
                {savingProvider ? 'Saving…' : 'Save provider'}
              </button>
            </div>
            {providerNotice ? (
              <p className="muted" role="status">
                {providerNotice}
              </p>
            ) : null}
          </section>
        ) : null}

        {loading ? (
          <div className="page__loading">
            <Spinner />
            <span>Loading administration data…</span>
          </div>
        ) : overview ? (
          <div className="stack">
            <div className="grid grid--3">
              <article className="card stat">
                <span className="stat__label">AI provider</span>
                <strong className="stat__value">{overview.ai.configured ? overview.ai.provider : 'Not configured'}</strong>
                <small>{overview.ai.model || '—'}</small>
              </article>
              <article className="card stat">
                <span className="stat__label">Total tokens</span>
                <strong className="stat__value">{overview.usage.totalTokens.toLocaleString()}</strong>
                <small>
                  {overview.usage.promptTokens.toLocaleString()} in · {overview.usage.outputTokens.toLocaleString()} out
                </small>
              </article>
              <article className="card stat">
                <span className="stat__label">Storage</span>
                <strong className="stat__value">{overview.storage.mode}</strong>
                <small>{overview.storage.warning || 'Healthy'}</small>
              </article>
              <article className="card stat">
                <span className="stat__label">Users</span>
                <strong className="stat__value">{overview.counts.users}</strong>
                <small>Registered accounts</small>
              </article>
              <article className="card stat">
                <span className="stat__label">Conversations</span>
                <strong className="stat__value">{overview.counts.conversations}</strong>
                <small>{overview.counts.messages} messages</small>
              </article>
              <article className="card stat">
                <span className="stat__label">Limits</span>
                <strong className="stat__value">{Math.round(overview.limits.maxUploadBytes / (1024 * 1024))} MB</strong>
                <small>Upload limit · {Math.round(overview.limits.aiTimeoutMs / 1000)} s AI timeout</small>
              </article>
            </div>

            <section className="card">
              <h2>Users</h2>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Conversations</th>
                      <th>Messages</th>
                      <th>Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.users.map((user) => (
                      <tr key={user.id}>
                        <td>{user.name}</td>
                        <td>{user.email}</td>
                        <td>{user.conversations}</td>
                        <td>{user.messages}</td>
                        <td>{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card">
              <div className="card__head">
                <h2>Error log</h2>
                {overview.logs.length > 0 ? (
                  <button type="button" className="chip-button" onClick={() => void clearLogs()}>
                    Clear log
                  </button>
                ) : null}
              </div>
              {overview.logs.length === 0 ? (
                <p className="muted">No recorded failures. Provider errors appear here with their code.</p>
              ) : (
                <ul className="list list--compact">
                  {overview.logs.map((log) => (
                    <li key={log.id} className="list__item">
                      <span>
                        <strong>
                          {log.code} · {log.level}
                        </strong>
                        <small>
                          {new Date(log.createdAt).toLocaleString()} — {log.message}
                        </small>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : null}
      </div>
    </WorkspaceLayout>
  );
}

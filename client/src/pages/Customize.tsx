import { useEffect, useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import { api } from '../lib/api';
import type { PresetOption, Prefs } from '../lib/types';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { AlertIcon, Spinner } from '../components/Loader';
import { CheckIcon } from '../components/Icons';

interface Options {
  styles: PresetOption[];
  lengths: PresetOption[];
  explanations: PresetOption[];
  modes: PresetOption[];
}

const LANGUAGES: Array<{ value: Prefs['language']; label: string }> = [
  { value: 'auto', label: 'Auto-detect' },
  { value: 'en', label: 'English' },
  { value: 'ha', label: 'Hausa' },
  { value: 'ar', label: 'العربية (Arabic)' },
  { value: 'fr', label: 'Français' },
  { value: 'sw', label: 'Kiswahili' },
  { value: 'ur', label: 'اردو (Urdu)' },
  { value: 'id', label: 'Bahasa Indonesia' },
  { value: 'tr', label: 'Türkçe' },
];

export default function CustomizePage() {
  const { prefs, setPrefs, aiStatus } = useWorkspace();
  const [options, setOptions] = useState<Options | null>(null);
  const [draft, setDraft] = useState<Prefs | null>(prefs);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .prefs()
      .then((response) => {
        setOptions(response.options);
        setDraft(response.prefs);
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : 'Preferences could not load.'));
  }, []);

  useEffect(() => {
    if (prefs) setDraft(prefs);
  }, [prefs]);

  const update = <K extends keyof Prefs>(key: K, value: Prefs[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setSaved(false);
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const response = await api.savePrefs(draft);
      setPrefs(response.prefs);
      setDraft(response.prefs);
      setSaved(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Preferences could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const presetGroup = (
    title: string,
    hint: string,
    key: 'style' | 'length' | 'explanation' | 'mode',
    list: PresetOption[],
  ) => (
    <fieldset className="field">
      <legend>{title}</legend>
      <p className="field__hint">{hint}</p>
      <div className="option-grid">
        {list.map((option) => {
          const active = draft?.[key] === option.id;
          return (
            <button
              key={option.id}
              type="button"
              className={`option-card${active ? ' option-card--active' : ''}`}
              onClick={() => update(key, option.id as never)}
              aria-pressed={active}
            >
              <strong>{option.label}</strong>
              {option.description ? <span>{option.description}</span> : null}
            </button>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <WorkspaceLayout>
      <div className="page">
        <header className="page__head">
          <div>
            <h1>Customize AI</h1>
            <p>
              These settings change how the model actually answers: they are compiled into the server-side system prompt for
              every new message.
            </p>
          </div>
          <button type="button" className="button button--primary" onClick={() => void save()} disabled={saving || !draft}>
            {saving ? <Spinner size={16} /> : saved ? <CheckIcon size={16} /> : null}
            {saved ? 'Saved' : 'Save changes'}
          </button>
        </header>

        {error ? (
          <div className="banner banner--error" role="alert">
            <AlertIcon size={18} />
            <p>{error}</p>
          </div>
        ) : null}

        {!draft || !options ? (
          <div className="page__loading">
            <Spinner />
            <span>Loading your preferences…</span>
          </div>
        ) : (
          <div className="stack">
            <section className="card">
              <h2>Assistant identity</h2>
              <div className="grid grid--2">
                <label className="field">
                  <span>Assistant name</span>
                  <input
                    value={draft.assistantName}
                    maxLength={40}
                    onChange={(event) => update('assistantName', event.target.value)}
                  />
                  <small>Used in the interface and in how the assistant introduces itself.</small>
                </label>
                <label className="field">
                  <span>Preferred language</span>
                  <select
                    value={draft.language}
                    onChange={(event) => update('language', event.target.value as Prefs['language'])}
                  >
                    {LANGUAGES.map((language) => (
                      <option key={language.value} value={language.value}>
                        {language.label}
                      </option>
                    ))}
                  </select>
                  <small>Auto-detect replies in the language the user writes in.</small>
                </label>
              </div>
            </section>

            <section className="card">
              <h2>Answer style</h2>
              {presetGroup('Response style', 'Choose the tone and structure of answers.', 'style', options.styles)}
              {presetGroup('Response length', 'How much detail the assistant gives by default.', 'length', options.lengths)}
              {presetGroup('Explanation level', 'Depth of explanation for learners and experts.', 'explanation', options.explanations)}
              {presetGroup('Assistant mode', 'Specialise the assistant for your main use.', 'mode', options.modes)}
            </section>

            <section className="card">
              <h2>Instructions and memory</h2>
              <label className="field">
                <span>Custom instructions</span>
                <textarea
                  rows={5}
                  maxLength={4000}
                  value={draft.customInstructions}
                  onChange={(event) => update('customInstructions', event.target.value)}
                  placeholder="For example: I am a secondary school teacher in Kano. Explain in Hausa when I write in Hausa, and always give a short summary first."
                />
                <small>Sent to the model with every request. Do not include secrets.</small>
              </label>
              <div className="grid grid--2">
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={draft.memoryEnabled}
                    onChange={(event) => update('memoryEnabled', event.target.checked)}
                  />
                  <span>
                    <strong>Use saved memory</strong>
                    <small>Include your saved notes in new conversations. You can view and delete them in Memory.</small>
                  </span>
                </label>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={draft.speakReplies}
                    onChange={(event) => update('speakReplies', event.target.checked)}
                  />
                  <span>
                    <strong>Speak replies aloud</strong>
                    <small>Read answers with the browser voice after they finish generating.</small>
                  </span>
                </label>
              </div>
            </section>

            <section className="card">
              <h2>Default model</h2>
              <label className="field">
                <span>Model</span>
                <select
                  value={draft.defaultModel || ''}
                  onChange={(event) => update('defaultModel', event.target.value || null)}
                >
                  <option value="">Server default ({aiStatus?.model || 'automatic'})</option>
                  {(aiStatus?.models ?? []).map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
                <small>
                  {aiStatus?.configured
                    ? `Provider: ${aiStatus.provider}. Available models come from the server configuration.`
                    : 'The server has no AI key configured yet, so model changes cannot be used until it is added.'}
                </small>
              </label>
            </section>
          </div>
        )}
      </div>
    </WorkspaceLayout>
  );
}

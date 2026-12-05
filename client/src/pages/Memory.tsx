import { useEffect, useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import { api } from '../lib/api';
import type { MemoryItem, Project } from '../lib/types';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { AlertIcon, Spinner } from '../components/Loader';
import { PlusIcon, TrashIcon } from '../components/WorkspaceIcons';
import { CheckIcon } from '../components/Icons';

export default function MemoryPage() {
  const { prefs, setPrefs } = useWorkspace();
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [text, setText] = useState('');
  const [projectId, setProjectId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const [memoryResponse, projectResponse] = await Promise.all([api.memories(), api.projects()]);
      setMemories(memoryResponse.memories);
      setProjects(projectResponse.projects);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Memory could not load.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const add = async () => {
    if (!text.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const response = await api.createMemory(text.trim(), projectId || null);
      setMemories((current) => [response.memory, ...current]);
      setText('');
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'The note could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async (id: string) => {
    if (!editingText.trim()) return;
    try {
      const response = await api.updateMemory(id, editingText.trim());
      setMemories((current) => current.map((item) => (item.id === id ? response.memory : item)));
      setEditingId(null);
      setEditingText('');
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'The note could not be updated.');
    }
  };

  const remove = async (id: string) => {
    try {
      await api.deleteMemory(id);
      setMemories((current) => current.filter((item) => item.id !== id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'The note could not be deleted.');
    }
  };

  const clearAll = async () => {
    if (!window.confirm('Delete every saved memory note? This cannot be undone.')) return;
    try {
      await api.clearMemories();
      setMemories([]);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Memory could not be cleared.');
    }
  };

  const toggleMemory = async () => {
    if (!prefs) return;
    try {
      const response = await api.savePrefs({ memoryEnabled: !prefs.memoryEnabled });
      setPrefs(response.prefs);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'The memory setting could not be changed.');
    }
  };

  return (
    <WorkspaceLayout>
      <div className="page">
        <header className="page__head">
          <div>
            <h1>Memory</h1>
            <p>
              Notes you save here are added to the assistant’s context when memory is enabled. They are private to your account
              and never shared with other users.
            </p>
          </div>
          {prefs ? (
            <button
              type="button"
              className={`button ${prefs.memoryEnabled ? 'button--primary' : 'button--ghost'}`}
              onClick={() => void toggleMemory()}
            >
              {prefs.memoryEnabled ? <CheckIcon size={16} /> : null}
              {prefs.memoryEnabled ? 'Memory enabled' : 'Memory disabled'}
            </button>
          ) : null}
        </header>

        {error ? (
          <div className="banner banner--error" role="alert">
            <AlertIcon size={18} />
            <p>{error}</p>
          </div>
        ) : null}

        <section className="card">
          <h2>Add a note</h2>
          <label className="field">
            <span>What should the assistant remember?</span>
            <textarea
              rows={3}
              maxLength={1000}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="For example: I am preparing for WAEC and prefer answers with past-question practice."
            />
          </label>
          <label className="field">
            <span>Scope</span>
            <select value={projectId} onChange={(event) => setProjectId(event.target.value)}>
              <option value="">All conversations</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  Project: {project.name}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="button button--primary" onClick={() => void add()} disabled={saving || !text.trim()}>
            {saving ? <Spinner size={16} /> : <PlusIcon size={16} />}
            Save note
          </button>
        </section>

        <section className="card">
          <div className="card__head">
            <h2>Saved notes</h2>
            {memories.length > 0 ? (
              <button type="button" className="chip-button" onClick={() => void clearAll()}>
                <TrashIcon size={14} />
                <span>Clear all</span>
              </button>
            ) : null}
          </div>

          {loading ? (
            <div className="page__loading">
              <Spinner />
            </div>
          ) : memories.length === 0 ? (
            <p className="muted">No saved notes yet.</p>
          ) : (
            <ul className="list">
              {memories.map((memory) => (
                <li key={memory.id} className="list__item list__item--stack">
                  {editingId === memory.id ? (
                    <>
                      <textarea
                        rows={2}
                        value={editingText}
                        maxLength={1000}
                        onChange={(event) => setEditingText(event.target.value)}
                      />
                      <span className="list__actions">
                        <button type="button" className="chip-button" onClick={() => void saveEdit(memory.id)}>
                          Save
                        </button>
                        <button type="button" className="chip-button" onClick={() => setEditingId(null)}>
                          Cancel
                        </button>
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        <strong>{memory.text}</strong>
                        <small>
                          {memory.projectId
                            ? `Project: ${projects.find((project) => project.id === memory.projectId)?.name || 'unknown'}`
                            : 'All conversations'}{' '}
                          · {new Date(memory.createdAt).toLocaleDateString()}
                        </small>
                      </span>
                      <span className="list__actions">
                        <button
                          type="button"
                          className="chip-button"
                          onClick={() => {
                            setEditingId(memory.id);
                            setEditingText(memory.text);
                          }}
                        >
                          Edit
                        </button>
                        <button type="button" className="icon-button" onClick={() => void remove(memory.id)} aria-label="Delete note">
                          <TrashIcon size={15} />
                        </button>
                      </span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </WorkspaceLayout>
  );
}

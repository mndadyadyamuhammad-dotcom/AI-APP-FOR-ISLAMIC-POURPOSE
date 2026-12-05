import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import type { Conversation, Project } from '../lib/types';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { AlertIcon, Spinner } from '../components/Loader';
import { PlusIcon, TrashIcon, FolderIcon } from '../components/WorkspaceIcons';

export default function ProjectsPage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selected, setSelected] = useState<Project | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    try {
      const response = await api.projects();
      setProjects(response.projects);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Projects could not load.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openProject = async (project: Project) => {
    setSelected(project);
    setError(null);
    try {
      const response = await api.project(project.id);
      setSelected(response.project);
      setConversations(response.conversations);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'This project could not be opened.');
    }
  };

  const create = async () => {
    if (!name.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const response = await api.createProject({ name: name.trim(), instructions: instructions.trim() });
      setProjects((current) => [response.project, ...current]);
      setName('');
      setInstructions('');
      await openProject(response.project);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'The project could not be created.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (project: Project) => {
    if (!window.confirm(`Delete the project “${project.name}”? Its conversations stay in your history.`)) return;
    try {
      await api.deleteProject(project.id);
      setProjects((current) => current.filter((item) => item.id !== project.id));
      if (selected?.id === project.id) {
        setSelected(null);
        setConversations([]);
      }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'The project could not be deleted.');
    }
  };

  const attachFile = async (files: File[]) => {
    if (!selected || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of files.slice(0, 5)) {
        const { upload } = await api.uploadFile(file);
        const response = await api.addProjectFile(selected.id, upload.id);
        setSelected(response.project);
        setProjects((current) => current.map((item) => (item.id === response.project.id ? response.project : item)));
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'The file could not be added.');
    } finally {
      setUploading(false);
    }
  };

  const startChat = async (project: Project) => {
    try {
      const response = await api.createConversation({ projectId: project.id, title: `${project.name} chat` });
      navigate(`/chat/${response.conversation.id}`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'A project chat could not be started.');
    }
  };

  return (
    <WorkspaceLayout>
      <div className="page">
        <header className="page__head">
          <div>
            <h1>Projects</h1>
            <p>Long-term workspaces with their own instructions, files and conversations.</p>
          </div>
        </header>

        {error ? (
          <div className="banner banner--error" role="alert">
            <AlertIcon size={18} />
            <p>{error}</p>
          </div>
        ) : null}

        <div className="split">
          <section className="card">
            <h2>Your projects</h2>
            {loading ? (
              <div className="page__loading">
                <Spinner />
              </div>
            ) : projects.length === 0 ? (
              <p className="muted">No projects yet. Create one to keep research, coding or study work together.</p>
            ) : (
              <ul className="list">
                {projects.map((project) => (
                  <li key={project.id} className={`list__item${selected?.id === project.id ? ' list__item--active' : ''}`}>
                    <button type="button" className="list__main" onClick={() => void openProject(project)}>
                      <FolderIcon size={16} />
                      <span>
                        <strong>{project.name}</strong>
                        <small>{project.files.length} file(s)</small>
                      </span>
                    </button>
                    <button type="button" className="icon-button" onClick={() => void remove(project)} aria-label="Delete project">
                      <TrashIcon size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="stack stack--tight">
              <h3>New project</h3>
              <label className="field">
                <span>Name</span>
                <input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} placeholder="Qur'an memorisation plan" />
              </label>
              <label className="field">
                <span>Project instructions</span>
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={instructions}
                  onChange={(event) => setInstructions(event.target.value)}
                  placeholder="Context the assistant should always follow inside this project."
                />
              </label>
              <button type="button" className="button button--primary" onClick={() => void create()} disabled={saving || !name.trim()}>
                {saving ? <Spinner size={16} /> : <PlusIcon size={16} />}
                Create project
              </button>
            </div>
          </section>

          <section className="card">
            {!selected ? (
              <p className="muted">Select a project to see its files and conversations.</p>
            ) : (
              <>
                <div className="card__head">
                  <div>
                    <h2>{selected.name}</h2>
                    {selected.instructions ? <p className="muted">{selected.instructions}</p> : null}
                  </div>
                  <button type="button" className="chip-button" onClick={() => void startChat(selected)}>
                    <PlusIcon size={14} />
                    <span>New project chat</span>
                  </button>
                </div>

                <h3>Files</h3>
                {selected.files.length === 0 ? (
                  <p className="muted">No files yet. Text and code files become project context for the assistant.</p>
                ) : (
                  <ul className="list list--compact">
                    {selected.files.map((file) => (
                      <li key={file.id} className="list__item">
                        <span>
                          <strong>{file.name}</strong>
                          <small>{file.size ? `${Math.round(file.size / 1024)} KB` : file.mime || ''}</small>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <label className="button button--ghost">
                  {uploading ? <Spinner size={16} /> : null}
                  Add file
                  <input
                    type="file"
                    className="sr-only"
                    multiple
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      if (files.length) void attachFile(files);
                      event.target.value = '';
                    }}
                  />
                </label>

                <h3>Conversations</h3>
                {conversations.length === 0 ? (
                  <p className="muted">No conversations in this project yet.</p>
                ) : (
                  <ul className="list list--compact">
                    {conversations.map((conversation) => (
                      <li key={conversation.id} className="list__item">
                        <button type="button" className="list__main" onClick={() => navigate(`/chat/${conversation.id}`)}>
                          <span>
                            <strong>{conversation.title}</strong>
                            <small>{new Date(conversation.updatedAt).toLocaleString()}</small>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </WorkspaceLayout>
  );
}

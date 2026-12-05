import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api } from '../lib/api';
import type { AiStatus, Conversation, Folder, Prefs, Project } from '../lib/types';

interface WorkspaceContextValue {
  conversations: Conversation[];
  archived: Conversation[];
  folders: Folder[];
  projects: Project[];
  prefs: Prefs | null;
  aiStatus: AiStatus | null;
  loading: boolean;
  error: string | null;
  refreshConversations: () => Promise<void>;
  refreshAll: () => Promise<void>;
  setPrefs: (prefs: Prefs) => void;
  upsertConversation: (conversation: Conversation) => void;
  patchConversation: (id: string, patch: Partial<Conversation>) => void;
  removeConversation: (id: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function sortConversations(items: Conversation[]) {
  return [...items].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return String(b.updatedAt).localeCompare(String(a.updatedAt));
  });
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [archived, setArchived] = useState<Conversation[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [prefs, setPrefsState] = useState<Prefs | null>(null);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshConversations = useCallback(async () => {
    const [active, archivedList] = await Promise.all([
      api.conversations({ archived: false }),
      api.conversations({ archived: true }),
    ]);
    setConversations(sortConversations(active.conversations));
    setArchived(sortConversations(archivedList.conversations));
  }, []);

  const refreshAll = useCallback(async () => {
    setError(null);
    try {
      const [config, prefsResponse, folderResponse, projectResponse] = await Promise.all([
        api.config().catch(() => null),
        api.prefs().catch(() => null),
        api.folders().catch(() => ({ folders: [] })),
        api.projects().catch(() => ({ projects: [] })),
        refreshConversations(),
      ]);
      if (config) setAiStatus(config.ai);
      if (prefsResponse) setPrefsState(prefsResponse.prefs);
      setFolders(folderResponse.folders);
      setProjects(projectResponse.projects);
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'The workspace could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [refreshConversations]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      conversations,
      archived,
      folders,
      projects,
      prefs,
      aiStatus,
      loading,
      error,
      refreshConversations,
      refreshAll,
      setPrefs: setPrefsState,
      upsertConversation: (conversation) =>
        setConversations((current) =>
          sortConversations([conversation, ...current.filter((item) => item.id !== conversation.id)]),
        ),
      patchConversation: (id, patch) =>
        setConversations((current) =>
          sortConversations(current.map((item) => (item.id === id ? { ...item, ...patch } : item))),
        ),
      removeConversation: (id) => {
        setConversations((current) => current.filter((item) => item.id !== id));
        setArchived((current) => current.filter((item) => item.id !== id));
      },
    }),
    [conversations, archived, folders, projects, prefs, aiStatus, loading, error, refreshConversations, refreshAll],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used inside WorkspaceProvider.');
  return context;
}

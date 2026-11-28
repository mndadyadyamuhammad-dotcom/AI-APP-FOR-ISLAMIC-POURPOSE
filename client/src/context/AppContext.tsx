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
import type { AppConfig, LanguageCode, ThemeMode, UiLanguage, User } from '../lib/types';
import { directionFor, translate, type TranslationKey } from '../lib/i18n';

const THEME_KEY = 'abumusa.theme';
const UI_LANGUAGE_KEY = 'abumusa.uiLanguage';

function readStoredTheme(): ThemeMode | null {
  const value = localStorage.getItem(THEME_KEY);
  return value === 'light' || value === 'dark' || value === 'system' ? value : null;
}

function readStoredUiLanguage(): UiLanguage {
  const value = localStorage.getItem(UI_LANGUAGE_KEY);
  return value === 'ha' || value === 'ar' || value === 'en' ? value : 'en';
}

function applyTheme(theme: ThemeMode) {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDark ? '#081426' : '#0a2c66');
}

interface AppContextValue {
  user: User | null;
  config: AppConfig | null;
  configError: string | null;
  loading: boolean;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  uiLanguage: UiLanguage;
  setUiLanguage: (language: UiLanguage) => void;
  t: (key: TranslationKey) => string;
  dir: 'ltr' | 'rtl';
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  saveProfile: (patch: { name?: string; language?: LanguageCode; theme?: ThemeMode }) => Promise<void>;
  reloadConfig: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setThemeState] = useState<ThemeMode>(() => readStoredTheme() ?? 'system');
  const [uiLanguage, setUiLanguageState] = useState<UiLanguage>(readStoredUiLanguage);

  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => applyTheme('system');
    query.addEventListener('change', handler);
    return () => query.removeEventListener('change', handler);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = uiLanguage;
    document.documentElement.dir = directionFor(uiLanguage);
  }, [uiLanguage]);

  const reloadConfig = useCallback(async () => {
    try {
      const next = await api.config();
      setConfig(next);
      setConfigError(null);
    } catch (error) {
      setConfigError(
        error instanceof Error ? error.message : 'Could not load the application configuration.',
      );
    }
  }, []);

  const refresh = useCallback(async () => {
    const [, profile] = await Promise.all([reloadConfig(), api.me().catch(() => null)]);
    setUser(profile?.user ?? null);
  }, [reloadConfig]);

  useEffect(() => {
    let active = true;
    (async () => {
      await refresh();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refresh]);

  // Adopt the saved account theme on first sign-in when this browser has no
  // local preference yet.
  useEffect(() => {
    if (user && readStoredTheme() === null) {
      setThemeState(user.theme);
    }
  }, [user]);

  const setTheme = useCallback(
    (next: ThemeMode) => {
      setThemeState(next);
      localStorage.setItem(THEME_KEY, next);
      if (user) {
        api.updateProfile({ theme: next }).catch(() => undefined);
      }
    },
    [user],
  );

  const setUiLanguage = useCallback((next: UiLanguage) => {
    setUiLanguageState(next);
    localStorage.setItem(UI_LANGUAGE_KEY, next);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user: signedIn } = await api.login(email, password);
    setUser(signedIn);
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const { user: created } = await api.register(name, email, password);
    setUser(created);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const saveProfile = useCallback(
    async (patch: { name?: string; language?: LanguageCode; theme?: ThemeMode }) => {
      const { user: updated } = await api.updateProfile(patch);
      setUser(updated);
      if (patch.theme) setTheme(patch.theme);
    },
    [setTheme],
  );

  const t = useCallback((key: TranslationKey) => translate(uiLanguage, key), [uiLanguage]);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      config,
      configError,
      loading,
      theme,
      setTheme,
      uiLanguage,
      setUiLanguage,
      t,
      dir: directionFor(uiLanguage),
      login,
      register,
      logout,
      refresh,
      saveProfile,
      reloadConfig,
    }),
    [
      user,
      config,
      configError,
      loading,
      theme,
      setTheme,
      uiLanguage,
      setUiLanguage,
      t,
      login,
      register,
      logout,
      refresh,
      saveProfile,
      reloadConfig,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider.');
  return context;
}

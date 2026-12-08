import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { findDemoUser, type UserRole } from '../data/users';

/**
 * Dummy auth for the prototype: any email/password signs in as the Home Office admin, except the demo accounts
 * in data/users (Scott), which need their own password and carry their own role. A random token is
 * stored in the browser — localStorage when "Keep me signed in" is ticked
 * (survives closing the tab), sessionStorage otherwise (cleared with the tab).
 * Refreshing the page reads the token back, so a signed-in user stays signed in;
 * logging out deletes it and every protected route sends you to /login.
 */

const STORAGE_KEY = 'fas.auth';
const SESSION_DAYS = 7;

type Session = {
  token: string;
  email: string;
  expiresAt: number;
  /** Access level; sessions stored before roles existed are admins. */
  role?: UserRole;
  name?: string;
  title?: string;
  /** Franchise accounts: the one franchise they can see. */
  franchiseId?: string;
};

type AuthValue = {
  session: Session | null;
  isAuthenticated: boolean;
  /** Null when a demo account's password is wrong. */
  login: (email: string, password: string, remember: boolean) => Session | null;
  logout: () => void;
};

const AuthContext = createContext<AuthValue | null>(null);

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

function readSession(): Session | null {
  for (const store of [() => localStorage, () => sessionStorage]) {
    const raw = safe(() => store().getItem(STORAGE_KEY), null);
    if (!raw) continue;
    const parsed = safe(() => JSON.parse(raw) as Session, null);
    if (parsed?.token && parsed.expiresAt > Date.now()) return parsed;
    safe(() => store().removeItem(STORAGE_KEY), undefined); // expired or corrupt
  }
  return null;
}

function clearSession() {
  safe(() => localStorage.removeItem(STORAGE_KEY), undefined);
  safe(() => sessionStorage.removeItem(STORAGE_KEY), undefined);
}

function makeToken() {
  const bytes = safe(() => crypto.getRandomValues(new Uint8Array(24)), null);
  const rand = bytes
    ? Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `demo.${rand}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readSession);

  const login = useCallback((email: string, password: string, remember: boolean) => {
    const demo = findDemoUser(email);
    if (demo && demo.password !== password) return null;
    const next: Session = {
      token: makeToken(),
      email: demo?.email ?? (email.trim() || 'guest@filtergo.local'),
      expiresAt: Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000,
      role: demo?.role ?? 'admin',
      ...(demo && { name: demo.name, title: demo.title }),
      ...(demo?.franchiseId && { franchiseId: demo.franchiseId }),
    };
    clearSession();
    safe(() => (remember ? localStorage : sessionStorage).setItem(STORAGE_KEY, JSON.stringify(next)), undefined);
    setSession(next);
    return next;
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setSession(null);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ session, isAuthenticated: !!session, login, logout }),
    [session, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

/** The signed-in user's access level (admin when signed out or on an older session). */
export function useRole(): UserRole {
  return useAuth().session?.role ?? 'admin';
}

/** Franchise accounts: every franchise the owner has (empty for Home Office users). */
export function useOwnedFranchises(): string[] {
  const { session } = useAuth();
  if (session?.role !== 'franchise') return [];
  const demo = findDemoUser(session.email);
  return demo?.franchiseIds ?? (session.franchiseId ? [session.franchiseId] : []);
}

/** Franchise accounts: the franchise they're limited to (undefined for Home Office users). */
export function useFranchiseScope(): string | undefined {
  const { session } = useAuth();
  return session?.role === 'franchise' ? session.franchiseId : undefined;
}

/** Wrap protected pages: without a valid token, go to /login and come back afterwards. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { isAuthenticated, session } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  // Franchise accounts only have their FAS report; every other page sends them there.
  if (session?.role === 'franchise' && location.pathname !== '/invoices') return <Navigate to="/invoices" replace />;
  return <>{children}</>;
}

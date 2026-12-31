import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { turnOffPush } from '../core/services/companionPush';
import { authenticatedFetch, authSession, HttpError, parseAuthResponse, resourceSession } from '../core/auth/authSession';
import { toast } from 'sonner';
import { selectionStorage } from '../core/auth/selectionStorage';
import type { AccountProfile, AuthCredentials, AuthUser, RegistrationCredentials, RegistrationResult, TokenPair } from '../types/authTypes';
import { useSapiensStore } from '../core/state/sapiensStore';
import { backendFetch, isTemporaryBackendFailure, recoverPageWhenAvailable } from '../core/api/backendAvailability';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  notice: string;
  login: (credentials: AuthCredentials) => Promise<AuthUser>;
  register: (credentials: RegistrationCredentials) => Promise<RegistrationResult>;
  logout: () => Promise<void>;
  saveProfile: (profile: AccountProfile) => Promise<AuthUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function syncBrowserTimezone(user: AuthUser) {
  if (user.profile?.timezone || user.browser_timezone === undefined) return;
  try {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timezone || timezone === user.browser_timezone) return;
    await authenticatedFetch(authSession.url('me/'), {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ browser_timezone: timezone }), signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // Optional device context must not block sign-in. Retry on the next account load.
  }
}

async function loadMe() {
  const user = await parseAuthResponse<AuthUser>(await authenticatedFetch(authSession.url('me/'), { signal: AbortSignal.timeout(30_000) }));
  resourceSession.customer = user.role === 'customer';
  return user;
}

async function exchange(path: 'login/' | 'register/', credentials: AuthCredentials | RegistrationCredentials) {
  authSession.clear();
  useSapiensStore.getState().reset();
  const response = await backendFetch(authSession.url(path), {
    loginUsername: path === 'login/' ? credentials.username : undefined,
    method: 'POST',
    credentials: 'omit',
    signal: AbortSignal.timeout(30_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  });
  const tokens = await parseAuthResponse<TokenPair>(response);
  authSession.save(tokens);
  try { return await loadMe(); }
  catch (error) { if (!isTemporaryBackendFailure(error)) authSession.clear(); throw error; }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [notice, setNotice] = useState('');
  const restored = useRef(false);

  useEffect(() => {
    if (status === 'authenticated' && user) void syncBrowserTimezone(user);
  }, [status, user]);

  const clearSession = useCallback(() => {
    authSession.clear();
    useSapiensStore.getState().reset();
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (!authSession.tokens) { setStatus('unauthenticated'); return; }
    loadMe().then(value => { selectionStorage.setOwner(value.user_id); setUser(value); setStatus('authenticated'); }).catch(error => {
      if (isTemporaryBackendFailure(error) && authSession.tokens) {
        setStatus('loading');
        setNotice('Waiting to verify your session when the connection returns.');
        recoverPageWhenAvailable();
        return;
      }
      clearSession();
      setNotice('Your session could not be restored. Please sign in again.');
    });
  }, [clearSession]);

  useEffect(() => {
    const unavailable = () => {
      useSapiensStore.getState().reset();
      toast.error('Sapiens unavailable', { description: 'It may have been reassigned or deleted. Choose from your accessible Sapiens.' });
    };
    window.addEventListener(resourceSession.unavailableEvent, unavailable);
    return () => window.removeEventListener(resourceSession.unavailableEvent, unavailable);
  }, []);

  useEffect(() => {
    const expired = () => { clearSession(); setNotice('Your session has expired. Please sign in again.'); };
    window.addEventListener(authSession.expiredEvent, expired);
    return () => window.removeEventListener(authSession.expiredEvent, expired);
  }, [clearSession]);

  useEffect(() => {
    const syncSession = async (event: StorageEvent) => {
      if (event.key !== authSession.storageKey) return;
      if (!event.newValue) {
        useSapiensStore.getState().reset();
        setUser(null);
        setStatus('unauthenticated');
        setNotice('You were signed out in another tab.');
        return;
      }
      setStatus('loading');
      try {
        const nextUser = await loadMe();
        if (nextUser.user_id !== user?.user_id || nextUser.role !== user?.role) useSapiensStore.getState().reset();
        selectionStorage.setOwner(nextUser.user_id);
        setUser(nextUser);
        setNotice('');
        setStatus('authenticated');
      } catch (error) {
        if (isTemporaryBackendFailure(error) && authSession.tokens) {
          useSapiensStore.getState().reset();
          setUser(null);
          setStatus('loading');
          setNotice('Waiting to verify the changed session when the connection returns.');
          recoverPageWhenAvailable();
          return;
        }
        clearSession();
        setNotice('The session changed in another tab. Please sign in again.');
      }
    };
    window.addEventListener('storage', syncSession);
    return () => window.removeEventListener('storage', syncSession);
  }, [clearSession, user?.user_id, user?.role]);

  const complete = useCallback(async (request: Promise<AuthUser>) => {
    setNotice('');
    try {
      const value = await request;
      selectionStorage.setOwner(value.user_id);
      setUser(value); setStatus('authenticated');
      return value;
    } catch (error) {
      if (isTemporaryBackendFailure(error) && authSession.tokens) {
        setUser(null);
        setStatus('loading');
        setNotice('Waiting to verify your session when the connection returns.');
        recoverPageWhenAvailable();
      } else {
        setStatus('unauthenticated');
      }
      if (error instanceof TypeError) throw new Error('Unable to reach the server. Check your connection and try again.');
      throw error;
    }
  }, []);

  const login = useCallback((credentials: AuthCredentials) => complete(exchange('login/', credentials)), [complete]);
  const register = useCallback(async ({ profile, ...credentials }: RegistrationCredentials): Promise<RegistrationResult> => {
    let profileSaveError: string | undefined;
    const registered = await complete((async () => {
      const account = await exchange('register/', credentials);
      if (!profile || !Object.keys(profile).length) return account;
      try {
        return await parseAuthResponse<AuthUser>(await authenticatedFetch(authSession.url('me/'), {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(profile), signal: AbortSignal.timeout(30_000),
        }));
      } catch (error) {
        // Account creation succeeded. Never ask the user to register again.
        profileSaveError = authErrorMessage(error);
        return account;
      }
    })());
    return { ...registered, profileSaveError };
  }, [complete]);
  const logout = useCallback(async () => {
    await turnOffPush().catch(() => {});
    const refresh = authSession.tokens?.refresh;
    clearSession();
    setNotice('You have been signed out.');
    try {
      if (refresh) await backendFetch(authSession.url('logout/'), { method: 'POST', credentials: 'omit', signal: AbortSignal.timeout(30_000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh }) });
    } catch { setNotice('Signed out on this device. The server could not be reached to revoke the session.'); }
  }, [clearSession]);

  const saveProfile = useCallback(async (profile: AccountProfile) => {
    const saved = await parseAuthResponse<AuthUser>(await authenticatedFetch(authSession.url('me/'), {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile), signal: AbortSignal.timeout(30_000),
    }));
    setUser(current => current?.user_id === saved.user_id ? saved : current);
    return saved;
  }, []);

  const value = useMemo(() => ({ status, user, notice, login, register, logout, saveProfile }), [status, user, notice, login, register, logout, saveProfile]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

export function authErrorMessage(error: unknown) {
  if (error instanceof HttpError) {
    if (error.status === 401) return 'The username or password is incorrect.';
    if (error.status === 403) return 'Your account does not have access to this area.';
    return error.message;
  }
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

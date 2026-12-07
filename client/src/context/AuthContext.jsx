/**
 * Глобальний стан автентифікації: поточний користувач, вхід, вихід.
 * Під час запуску застосунку збережений токен перевіряється запитом /users/me.
 * @module context/AuthContext
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/index.js';
import { AUTH_EXPIRED_EVENT, tokenStorage } from '../api/http.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!tokenStorage.get()) {
      setReady(true);
      return;
    }
    api.users
      .me()
      .then((profile) => setUser(profile.user))
      .catch(() => tokenStorage.clear())
      .finally(() => setReady(true));
  }, []);

  // Сервер відхилив токен (сесію завершено або акаунт заблоковано)
  useEffect(() => {
    const handleExpired = () => setUser(null);
    window.addEventListener(AUTH_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, handleExpired);
  }, []);

  const login = useCallback(async (credentials) => {
    const result = await api.auth.login(credentials);
    tokenStorage.set(result.token);
    setUser(result.user);
    return result.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      /* токен міг уже стати недійсним – локальний вихід виконується в будь-якому разі */
    }
    tokenStorage.clear();
    setUser(null);
  }, []);

  /** Оновлює токен після зміни пароля (сервер анулює попередні сесії). */
  const replaceToken = useCallback((token) => tokenStorage.set(token), []);

  const updateUser = useCallback((patch) => setUser((prev) => (prev ? { ...prev, ...patch } : prev)), []);

  const value = useMemo(
    () => ({
      user,
      ready,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === 'admin',
      login,
      logout,
      replaceToken,
      updateUser,
    }),
    [user, ready, login, logout, replaceToken, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** Доступ до стану автентифікації з будь-якого компонента. */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth має використовуватися всередині AuthProvider');
  return context;
}

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/auth.api.js';
import { TOKEN_STORAGE_KEY } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!storedToken) {
      setLoading(false);
      setUser(null);
      return null;
    }
    try {
      const res = await authApi.getMe();
      setUser(res.data.user);
      return res.data.user;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    const handleUnauthorized = () => clearSession();
    window.addEventListener('tableease:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('tableease:unauthorized', handleUnauthorized);
  }, [clearSession]);

  const login = async (credentials) => {
    const res = await authApi.login(credentials);
    const { user: loggedInUser, token: newToken } = res.data;
    localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(loggedInUser);
    return loggedInUser;
  };

  const register = async (payload) => {
    const res = await authApi.register(payload);
    const { user: registeredUser, token: newToken } = res.data;
    localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setToken(newToken);
    setUser(registeredUser);
    return registeredUser;
  };

  const logout = async () => {
    try {
      if (localStorage.getItem(TOKEN_STORAGE_KEY)) {
        await authApi.logout();
      }
    } catch {
      // Ignore network/401 errors during logout cleanup
    } finally {
      clearSession();
    }
  };

  const updateProfile = async (payload) => {
    const res = await authApi.updateMe(payload);
    setUser(res.data.user);
    return res.data.user;
  };

  const updateTokenAndUser = ({ user: updatedUser, token: updatedToken }) => {
    if (updatedToken) {
      localStorage.setItem(TOKEN_STORAGE_KEY, updatedToken);
      setToken(updatedToken);
    }
    if (updatedUser) {
      setUser(updatedUser);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshProfile,
        updateProfile,
        updateTokenAndUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

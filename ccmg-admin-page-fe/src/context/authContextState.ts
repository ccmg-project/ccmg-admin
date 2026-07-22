import { createContext, useContext } from 'react';

export type AdminUser = {
  id?: string | number;
  username: string;
  displayName: string;
  email?: string;
  name?: string;
  roles: string[];
  [key: string]: unknown;
};

export type AuthContextValue = {
  user: AdminUser | null;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<AdminUser>;
  logout: () => Promise<void>;
  checkAuth: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);
export const AuthLoadingContext = createContext<boolean>(true);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const useAuthLoading = () => useContext(AuthLoadingContext);

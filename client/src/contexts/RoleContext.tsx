import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SessionUser, UserRole } from "@shared/auth";
import {
  clearCachedAuthState,
  fetchCurrentSession,
  loginWithPassword,
  logoutSession,
} from "@/lib/api";

interface RoleContextType {
  user: SessionUser | null;
  loading: boolean;
  isAuthenticated: boolean;
  canView: boolean;
  canInput: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canManageUsers: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

function canInputByRole(role: UserRole | undefined): boolean {
  return role === "admin" || role === "editor";
}

function canEditByRole(role: UserRole | undefined): boolean {
  return role === "admin";
}

export function RoleProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const payload = await fetchCurrentSession();
      setUser(payload.user);
    } catch {
      clearCachedAuthState();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = useCallback(async (username: string, password: string) => {
    const payload = await loginWithPassword(username, password);
    setUser(payload.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutSession();
    } finally {
      clearCachedAuthState();
      setUser(null);
    }
  }, []);

  const value = useMemo<RoleContextType>(() => {
    const role = user?.role;
    return {
      user,
      loading,
      isAuthenticated: !!user,
      canView: !!user,
      canInput: canInputByRole(role),
      canEdit: canEditByRole(role),
      canDelete: canEditByRole(role),
      canManageUsers: canEditByRole(role),
      login,
      logout,
      refreshSession,
    };
  }, [user, loading, login, logout, refreshSession]);

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error("useRole must be used within RoleProvider");
  }
  return ctx;
}

export { type UserRole };

export const ROLE_LABELS: Record<UserRole, { vi: string; zh: string }> = {
  admin: { vi: "Admin (Toan quyen)", zh: "Admin (quan xian)" },
  editor: { vi: "Bien tap vien", zh: "Bian ji" },
  viewer: { vi: "Nguoi xem", zh: "Cha kan zhe" },
};

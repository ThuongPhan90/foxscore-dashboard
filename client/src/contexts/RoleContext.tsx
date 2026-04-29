/**
 * FoxScore UA Dashboard — Role-Based Access Control
 * 
 * Roles:
 * - Admin: Full control (view, edit, delete, manage users)
 * - Editor: Can input data, cannot edit/delete existing data
 * - Viewer: View only, can change time period for comparison
 */

import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';

export type UserRole = 'admin' | 'editor' | 'viewer';

export interface RoleUser {
  name: string;
  role: UserRole;
}

interface RoleContextType {
  user: RoleUser;
  setUser: (user: RoleUser) => void;
  canView: boolean;       // All roles
  canInput: boolean;      // Admin + Editor
  canEdit: boolean;       // Admin only
  canDelete: boolean;     // Admin only
  canManageUsers: boolean; // Admin only
  logout: () => void;
}

const ROLE_STORAGE_KEY = 'foxscore-ua-role';

const defaultUser: RoleUser = { name: 'Guest', role: 'viewer' };

function loadUser(): RoleUser {
  try {
    const stored = localStorage.getItem(ROLE_STORAGE_KEY);
    if (stored) return JSON.parse(stored);
  } catch {}
  return defaultUser;
}

const RoleContext = createContext<RoleContextType | undefined>(undefined);

export function RoleProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<RoleUser>(loadUser);

  const setUser = useCallback((u: RoleUser) => {
    setUserState(u);
    localStorage.setItem(ROLE_STORAGE_KEY, JSON.stringify(u));
  }, []);

  const logout = useCallback(() => {
    setUserState(defaultUser);
    localStorage.removeItem(ROLE_STORAGE_KEY);
  }, []);

  const value: RoleContextType = {
    user,
    setUser,
    canView: true,
    canInput: user.role === 'admin' || user.role === 'editor',
    canEdit: user.role === 'admin',
    canDelete: user.role === 'admin',
    canManageUsers: user.role === 'admin',
    logout,
  };

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error('useRole must be used within RoleProvider');
  return ctx;
}

// Role labels for UI
export const ROLE_LABELS: Record<UserRole, { vi: string; zh: string }> = {
  admin: { vi: 'Admin (Toàn quyền)', zh: 'Admin（全权限）' },
  editor: { vi: 'Biên tập viên (Nhập liệu)', zh: '编辑（录入数据）' },
  viewer: { vi: 'Người xem (Chỉ xem)', zh: '查看者（仅查看）' },
};

export const USER_ROLES = ["admin", "editor", "viewer"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface SessionUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
}

export interface AuthSessionPayload {
  user: SessionUser;
  csrfToken: string;
}

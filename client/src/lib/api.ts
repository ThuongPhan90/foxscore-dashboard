import type { SessionUser, UserRole } from "@shared/auth";
import type { AppData } from "./data";
import { CSRF_HEADER_NAME } from "@shared/const";

export interface ApiErrorPayload {
  message?: string;
  field?: string;
  reason?: string;
}

export interface DataUpdatedEventPayload {
  action: "save" | "reset";
  updatedAt: string;
  actor: {
    id: string;
    username: string;
    role: UserRole;
  };
}

export class ApiError extends Error {
  status: number;
  payload: ApiErrorPayload | null;

  constructor(status: number, message: string, payload: ApiErrorPayload | null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }
}

let csrfToken: string | null = null;

function setCsrfToken(nextToken: string | null | undefined): void {
  csrfToken = nextToken || null;
}

async function request<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {},
): Promise<T> {
  const method = options.method || "GET";
  const headers = new Headers(options.headers || {});
  const hasBody = options.body !== undefined;

  if (hasBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (method !== "GET" && method !== "HEAD" && csrfToken) {
    headers.set(CSRF_HEADER_NAME, csrfToken);
  }

  const response = await fetch(url, {
    method,
    headers,
    credentials: "include",
    body: hasBody ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let payload: Record<string, unknown> | null = null;
  if (text) {
    try {
      payload = JSON.parse(text) as Record<string, unknown>;
    } catch {
      payload = { message: text };
    }
  }

  if (payload && typeof payload.csrfToken === "string") {
    setCsrfToken(payload.csrfToken);
  }

  if (!response.ok) {
    const message =
      (payload && typeof payload.message === "string" && payload.message) ||
      `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message, payload as ApiErrorPayload | null);
  }

  return (payload || ({} as Record<string, unknown>)) as T;
}

export async function fetchCurrentSession(): Promise<{
  user: SessionUser;
  csrfToken: string;
}> {
  return request("/api/auth/me");
}

export async function loginWithPassword(
  username: string,
  password: string,
): Promise<{ user: SessionUser; csrfToken: string }> {
  return request("/api/auth/login", {
    method: "POST",
    body: { username, password },
  });
}

export async function logoutSession(): Promise<void> {
  await request("/api/auth/logout", { method: "POST" });
  setCsrfToken(null);
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ user: SessionUser; csrfToken: string; message: string }> {
  return request("/api/auth/change-password", {
    method: "POST",
    body: { currentPassword, newPassword },
  });
}

export async function fetchDashboardData(): Promise<AppData> {
  const payload = await request<{ data: AppData }>("/api/data");
  return payload.data;
}

export async function saveDashboardData(data: AppData): Promise<AppData> {
  const payload = await request<{ ok: boolean; data: AppData }>("/api/data", {
    method: "PUT",
    body: data,
  });
  return payload.data;
}

export async function resetDashboardData(): Promise<AppData> {
  const payload = await request<{ ok: boolean; data: AppData }>("/api/data/reset", {
    method: "POST",
  });
  return payload.data;
}

export async function listUsers(): Promise<SessionUser[]> {
  const payload = await request<{ users: SessionUser[] }>("/api/users");
  return payload.users;
}

export async function createUserAccount(input: {
  username: string;
  name: string;
  role: UserRole;
  password: string;
}): Promise<SessionUser> {
  const payload = await request<{ user: SessionUser }>("/api/users", {
    method: "POST",
    body: input,
  });
  return payload.user;
}

export async function updateAccountRole(
  userId: string,
  role: UserRole,
): Promise<SessionUser> {
  const payload = await request<{ user: SessionUser }>(`/api/users/${userId}/role`, {
    method: "PATCH",
    body: { role },
  });
  return payload.user;
}

export async function resetAccountPassword(
  userId: string,
  password: string,
): Promise<void> {
  await request(`/api/users/${userId}/reset-password`, {
    method: "POST",
    body: { password },
  });
}

export function subscribeDataUpdates(
  onUpdate: (payload: DataUpdatedEventPayload) => void,
): () => void {
  const source = new EventSource("/api/data/stream", { withCredentials: true });

  const handleDataUpdated = (event: MessageEvent) => {
    try {
      const payload = JSON.parse(event.data) as DataUpdatedEventPayload;
      onUpdate(payload);
    } catch {
      // ignore malformed events
    }
  };

  source.addEventListener("data-updated", handleDataUpdated as EventListener);

  return () => {
    source.removeEventListener(
      "data-updated",
      handleDataUpdated as EventListener,
    );
    source.close();
  };
}

export function clearCachedAuthState(): void {
  setCsrfToken(null);
}

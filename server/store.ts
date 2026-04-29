import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DEFAULT_DATA } from "../client/src/lib/data";
import type { UserRole } from "../shared/auth";
import type { AppData } from "./schemas";

export interface StoredUser {
  id: string;
  username: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

interface UsersFileShape {
  users: StoredUser[];
}

const DATA_DIR = path.resolve(process.cwd(), "server", "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const APP_DATA_FILE = path.join(DATA_DIR, "app-data.json");

function cloneDefaultData(): AppData {
  return JSON.parse(JSON.stringify(DEFAULT_DATA)) as AppData;
}

async function ensureFile(filePath: string, content: string): Promise<void> {
  try {
    await fs.access(filePath);
  } catch {
    await fs.writeFile(filePath, content, "utf8");
  }
}

export async function ensureStorage(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await ensureFile(USERS_FILE, JSON.stringify({ users: [] }, null, 2));
  await ensureFile(APP_DATA_FILE, JSON.stringify(cloneDefaultData(), null, 2));
}

async function readUsersFile(): Promise<UsersFileShape> {
  const raw = await fs.readFile(USERS_FILE, "utf8");
  const parsed = JSON.parse(raw) as Partial<UsersFileShape>;
  return { users: Array.isArray(parsed.users) ? parsed.users : [] };
}

async function writeUsersFile(payload: UsersFileShape): Promise<void> {
  await fs.writeFile(USERS_FILE, JSON.stringify(payload, null, 2), "utf8");
}

export async function getAllUsers(): Promise<StoredUser[]> {
  const data = await readUsersFile();
  return data.users;
}

export async function findUserByUsername(
  username: string,
): Promise<StoredUser | null> {
  const normalized = username.trim().toLowerCase();
  const users = await getAllUsers();
  return users.find(u => u.username.toLowerCase() === normalized) ?? null;
}

export async function findUserById(userId: string): Promise<StoredUser | null> {
  const users = await getAllUsers();
  return users.find(u => u.id === userId) ?? null;
}

export async function createUser(input: {
  username: string;
  name: string;
  role: UserRole;
  passwordHash: string;
}): Promise<StoredUser> {
  const payload = await readUsersFile();
  const now = new Date().toISOString();
  const user: StoredUser = {
    id: randomUUID(),
    username: input.username.trim(),
    name: input.name.trim(),
    role: input.role,
    passwordHash: input.passwordHash,
    createdAt: now,
    updatedAt: now,
  };
  payload.users.push(user);
  await writeUsersFile(payload);
  return user;
}

export async function updateUserRole(
  userId: string,
  role: UserRole,
): Promise<StoredUser | null> {
  const payload = await readUsersFile();
  const target = payload.users.find(user => user.id === userId);
  if (!target) {
    return null;
  }
  target.role = role;
  target.updatedAt = new Date().toISOString();
  await writeUsersFile(payload);
  return target;
}

export async function updateUserPasswordHash(
  userId: string,
  passwordHash: string,
): Promise<StoredUser | null> {
  const payload = await readUsersFile();
  const target = payload.users.find(user => user.id === userId);
  if (!target) {
    return null;
  }
  target.passwordHash = passwordHash;
  target.updatedAt = new Date().toISOString();
  await writeUsersFile(payload);
  return target;
}

export async function getAppData(): Promise<AppData> {
  const raw = await fs.readFile(APP_DATA_FILE, "utf8");
  return JSON.parse(raw) as AppData;
}

export async function saveAppData(data: AppData): Promise<void> {
  await fs.writeFile(APP_DATA_FILE, JSON.stringify(data, null, 2), "utf8");
}

export async function resetAppData(): Promise<AppData> {
  const fresh = cloneDefaultData();
  await saveAppData(fresh);
  return fresh;
}

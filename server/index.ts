import express from "express";
import { createServer } from "http";
import fs from "node:fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { CSRF_HEADER_NAME, COOKIE_NAME } from "../shared/const";
import type { UserRole } from "../shared/auth";
import {
  ensureStorage,
  getAllUsers,
  findUserById,
  findUserByUsername,
  createUser,
  updateUserRole,
  updateUserPasswordHash,
  getAppData,
  saveAppData,
  resetAppData,
  type StoredUser,
} from "./store";
import {
  appDataSchema,
  changePasswordSchema,
  createUserSchema,
  loginSchema,
  updateRoleSchema,
} from "./schemas";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  createSession,
  getSessionFromToken,
  hashPassword,
  invalidateSession,
  invalidateSessionsForUser,
  parseCookies,
  registerLoginFailure,
  rotateSessionTtl,
  serializeClearedSessionCookie,
  serializeSessionCookie,
  verifyPassword,
} from "./security";

declare global {
  namespace Express {
    interface Request {
      authUser?: StoredUser;
      sessionCsrfToken?: string;
      sessionToken?: string;
    }
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dummyHashPromise = hashPassword("not-the-right-password");
const dataStreamClients = new Set<{
  res: Response;
  heartbeat: NodeJS.Timeout;
}>();

function writeSseEvent(
  res: Response,
  eventName: string,
  payload: Record<string, unknown>,
): void {
  res.write(`event: ${eventName}\n`);
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function closeDataStreamClient(client: {
  res: Response;
  heartbeat: NodeJS.Timeout;
}): void {
  clearInterval(client.heartbeat);
  dataStreamClients.delete(client);
}

function broadcastDataUpdate(action: "save" | "reset", actor: StoredUser): void {
  const payload = {
    action,
    updatedAt: new Date().toISOString(),
    actor: {
      id: actor.id,
      username: actor.username,
      role: actor.role,
    },
  };

  dataStreamClients.forEach(client => {
    try {
      writeSseEvent(client.res, "data-updated", payload);
    } catch {
      closeDataStreamClient(client);
    }
  });
}

async function listenWithFallback(
  server: ReturnType<typeof createServer>,
  preferredPort: number,
): Promise<number> {
  const maxAttempts = 30;

  return new Promise<number>((resolve, reject) => {
    const tryListen = (port: number, attempt: number) => {
      const onError = (error: NodeJS.ErrnoException) => {
        server.off("listening", onListening);
        if (error.code === "EADDRINUSE" && attempt < maxAttempts - 1) {
          tryListen(port + 1, attempt + 1);
          return;
        }
        reject(error);
      };

      const onListening = () => {
        server.off("error", onError);
        resolve(port);
      };

      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(port);
    };

    tryListen(preferredPort, 0);
  });
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function toPublicUser(user: StoredUser) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
  };
}

function sendValidationError(res: Response, error: z.ZodError): void {
  const issue = error.issues[0];
  res.status(400).json({
    message: "Invalid request payload.",
    field: issue?.path.join("."),
    reason: issue?.message,
  });
}

async function bootstrapUsersIfNeeded(): Promise<void> {
  const users = await getAllUsers();
  if (users.length > 0) {
    return;
  }

  const adminPassword =
    process.env.BOOTSTRAP_ADMIN_PASSWORD || "ChangeMe.Admin#2026";
  const editorPassword =
    process.env.BOOTSTRAP_EDITOR_PASSWORD || "ChangeMe.Editor#2026";
  const viewerPassword =
    process.env.BOOTSTRAP_VIEWER_PASSWORD || "ChangeMe.Viewer#2026";

  if (
    process.env.NODE_ENV === "production" &&
    (!process.env.BOOTSTRAP_ADMIN_PASSWORD ||
      !process.env.BOOTSTRAP_EDITOR_PASSWORD ||
      !process.env.BOOTSTRAP_VIEWER_PASSWORD)
  ) {
    throw new Error(
      "In production you must set BOOTSTRAP_ADMIN_PASSWORD, BOOTSTRAP_EDITOR_PASSWORD, and BOOTSTRAP_VIEWER_PASSWORD.",
    );
  }

  const seedUsers: Array<{
    username: string;
    name: string;
    role: UserRole;
    password: string;
  }> = [
    {
      username: process.env.BOOTSTRAP_ADMIN_USERNAME || "admin",
      name: "Administrator",
      role: "admin",
      password: adminPassword,
    },
    {
      username: process.env.BOOTSTRAP_EDITOR_USERNAME || "editor",
      name: "Editor",
      role: "editor",
      password: editorPassword,
    },
    {
      username: process.env.BOOTSTRAP_VIEWER_USERNAME || "viewer",
      name: "Viewer",
      role: "viewer",
      password: viewerPassword,
    },
  ];

  for (const seedUser of seedUsers) {
    await createUser({
      username: seedUser.username,
      name: seedUser.name,
      role: seedUser.role,
      passwordHash: await hashPassword(seedUser.password),
    });
  }

  if (!process.env.BOOTSTRAP_ADMIN_PASSWORD) {
    console.warn(
      "[SECURITY] Using default bootstrap passwords. Set BOOTSTRAP_*_PASSWORD env vars immediately.",
    );
  }
}

async function authRequired(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const cookies = parseCookies(req.headers.cookie);
  const sessionToken = cookies[COOKIE_NAME];
  const session = getSessionFromToken(sessionToken);

  if (!session || !sessionToken) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const user = await findUserById(session.userId);
  if (!user) {
    invalidateSession(sessionToken);
    res.setHeader("Set-Cookie", serializeClearedSessionCookie());
    res.status(401).json({ message: "Session is invalid." });
    return;
  }

  rotateSessionTtl(session.tokenHash);
  req.authUser = user;
  req.sessionCsrfToken = session.csrfToken;
  req.sessionToken = sessionToken;
  next();
}

function requireRoles(roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const role = req.authUser?.role;
    if (!role || !roles.includes(role)) {
      res.status(403).json({ message: "Insufficient permissions." });
      return;
    }
    next();
  };
}

function requireCsrf(req: Request, res: Response, next: NextFunction): void {
  const tokenFromHeader = req.header(CSRF_HEADER_NAME);
  if (!tokenFromHeader || tokenFromHeader !== req.sessionCsrfToken) {
    res.status(403).json({ message: "Invalid CSRF token." });
    return;
  }
  next();
}

async function startServer() {
  await ensureStorage();
  await bootstrapUsersIfNeeded();

  const app = express();
  const server = createServer(app);

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(express.json({ limit: "2mb" }));

  app.use((_, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    next();
  });

  app.post("/api/auth/login", async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      sendValidationError(res, parsed.error);
      return;
    }

    const { username, password } = parsed.data;
    const ipAddress = getClientIp(req);
    const rateLimit = checkLoginRateLimit(ipAddress, username);

    if (!rateLimit.allowed) {
      res.status(429).json({
        message: "Too many login attempts. Please try again later.",
        retryAfterSeconds: Math.ceil(rateLimit.retryAfterMs / 1000),
      });
      return;
    }

    const user = await findUserByUsername(username);
    const passwordMatches = user
      ? await verifyPassword(password, user.passwordHash)
      : await verifyPassword(password, await dummyHashPromise);

    if (!user || !passwordMatches) {
      registerLoginFailure(ipAddress, username);
      res.status(401).json({ message: "Invalid username or password." });
      return;
    }

    clearLoginFailures(ipAddress, username);
    const session = createSession(user.id);
    res.setHeader("Set-Cookie", serializeSessionCookie(session.token));
    res.json({ user: toPublicUser(user), csrfToken: session.csrfToken });
  });

  app.get("/api/auth/me", authRequired, async (req, res) => {
    res.json({
      user: toPublicUser(req.authUser as StoredUser),
      csrfToken: req.sessionCsrfToken,
    });
  });

  app.post("/api/auth/logout", authRequired, requireCsrf, async (req, res) => {
    invalidateSession(req.sessionToken);
    res.setHeader("Set-Cookie", serializeClearedSessionCookie());
    res.json({ ok: true });
  });

  app.post(
    "/api/auth/change-password",
    authRequired,
    requireCsrf,
    async (req, res) => {
      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(res, parsed.error);
        return;
      }

      const currentUser = req.authUser as StoredUser;
      const { currentPassword, newPassword } = parsed.data;

      const validCurrentPassword = await verifyPassword(
        currentPassword,
        currentUser.passwordHash,
      );

      if (!validCurrentPassword) {
        res.status(400).json({ message: "Current password is incorrect." });
        return;
      }

      const newHash = await hashPassword(newPassword);
      const updatedUser = await updateUserPasswordHash(currentUser.id, newHash);
      if (!updatedUser) {
        res.status(404).json({ message: "User not found." });
        return;
      }

      invalidateSessionsForUser(updatedUser.id);
      const newSession = createSession(updatedUser.id);
      res.setHeader("Set-Cookie", serializeSessionCookie(newSession.token));
      res.json({
        user: toPublicUser(updatedUser),
        csrfToken: newSession.csrfToken,
        message: "Password updated.",
      });
    },
  );

  app.get(
    "/api/users",
    authRequired,
    requireRoles(["admin"]),
    async (_req, res) => {
      const users = await getAllUsers();
      res.json({ users: users.map(toPublicUser) });
    },
  );

  app.post(
    "/api/users",
    authRequired,
    requireRoles(["admin"]),
    requireCsrf,
    async (req, res) => {
      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(res, parsed.error);
        return;
      }

      const existing = await findUserByUsername(parsed.data.username);
      if (existing) {
        res.status(409).json({ message: "Username already exists." });
        return;
      }

      const passwordHash = await hashPassword(parsed.data.password);
      const newUser = await createUser({
        username: parsed.data.username,
        name: parsed.data.name,
        role: parsed.data.role,
        passwordHash,
      });

      res.status(201).json({ user: toPublicUser(newUser) });
    },
  );

  app.patch(
    "/api/users/:id/role",
    authRequired,
    requireRoles(["admin"]),
    requireCsrf,
    async (req, res) => {
      const parsed = updateRoleSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(res, parsed.error);
        return;
      }

      const updated = await updateUserRole(req.params.id, parsed.data.role);
      if (!updated) {
        res.status(404).json({ message: "User not found." });
        return;
      }

      res.json({ user: toPublicUser(updated) });
    },
  );

  app.post(
    "/api/users/:id/reset-password",
    authRequired,
    requireRoles(["admin"]),
    requireCsrf,
    async (req, res) => {
      const parseResult = z
        .object({
          password: createUserSchema.shape.password,
        })
        .safeParse(req.body);

      if (!parseResult.success) {
        sendValidationError(res, parseResult.error);
        return;
      }

      const targetUser = await findUserById(req.params.id);
      if (!targetUser) {
        res.status(404).json({ message: "User not found." });
        return;
      }

      const passwordHash = await hashPassword(parseResult.data.password);
      const updated = await updateUserPasswordHash(targetUser.id, passwordHash);
      if (!updated) {
        res.status(404).json({ message: "User not found." });
        return;
      }

      invalidateSessionsForUser(targetUser.id);
      res.json({ message: "Password reset successful." });
    },
  );

  app.get("/api/data/stream", authRequired, async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const heartbeat = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        // connection will be cleaned by close handler
      }
    }, 25000);

    const client = { res, heartbeat };
    dataStreamClients.add(client);

    writeSseEvent(res, "connected", {
      connectedAt: new Date().toISOString(),
      userId: req.authUser?.id,
    });

    const cleanup = () => {
      closeDataStreamClient(client);
    };

    req.on("close", cleanup);
    req.on("error", cleanup);
  });

  app.get("/api/data", authRequired, async (_req, res) => {
    const data = await getAppData();
    res.json({ data });
  });

  app.put(
    "/api/data",
    authRequired,
    requireRoles(["admin", "editor"]),
    requireCsrf,
    async (req, res) => {
      const parsed = appDataSchema.safeParse(req.body);
      if (!parsed.success) {
        sendValidationError(res, parsed.error);
        return;
      }

      await saveAppData(parsed.data);
      broadcastDataUpdate("save", req.authUser as StoredUser);
      res.json({ ok: true, data: parsed.data });
    },
  );

  app.post(
    "/api/data/reset",
    authRequired,
    requireRoles(["admin"]),
    requireCsrf,
    async (req, res) => {
      const fresh = await resetAppData();
      broadcastDataUpdate("reset", req.authUser as StoredUser);
      res.json({ ok: true, data: fresh });
    },
  );

  app.use("/api", (_req, res) => {
    res.status(404).json({ message: "API endpoint not found." });
  });

  const preferredPort = Number(process.env.PORT || 3000);

  if (process.env.NODE_ENV === "production") {
    const staticPath = path.resolve(__dirname, "public");
    app.use(express.static(staticPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(staticPath, "index.html"));
    });
  } else {
    const projectRoot = process.cwd();
    const clientRoot = path.resolve(projectRoot, "client");
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      configFile: path.resolve(projectRoot, "vite.config.ts"),
      appType: "custom",
      server: {
        middlewareMode: true,
        hmr: {
          server,
        },
      },
    });
    app.use(vite.middlewares);
    app.get("*", async (req, res, next) => {
      try {
        const indexPath = path.resolve(clientRoot, "index.html");
        const template = await fs.readFile(indexPath, "utf8");
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(html);
      } catch (error) {
        vite.ssrFixStacktrace(error as Error);
        next(error);
      }
    });
  }

  const activePort = await listenWithFallback(server, preferredPort);
  if (activePort !== preferredPort) {
    console.warn(
      `Port ${preferredPort} is in use. Server started on http://localhost:${activePort}/`,
    );
  } else {
    console.log(`Server running on http://localhost:${activePort}/`);
  }
}

startServer().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

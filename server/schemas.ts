import { z } from "zod";
import { USER_ROLES } from "../shared/auth";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const platformSchema = z.enum(["Android", "iOS"]);
const metricNumber = z.coerce.number().finite().min(0);

const backendRowSchema = z.object({
  date: isoDateSchema,
  platform: platformSchema,
  dau: metricNumber,
  newUsers: metricNumber,
  ru0Unreg: metricNumber,
  ru0Reg: metricNumber,
  dailyRU: metricNumber,
  nreg: metricNumber,
});

const fbRowSchema = z.object({
  date: isoDateSchema,
  campaign: z.string().trim().min(1).max(200),
  platform: platformSchema,
  impressions: metricNumber,
  reach: metricNumber,
  cost: metricNumber,
  installs: metricNumber,
  clicks: metricNumber,
  engagement: metricNumber,
});

const ttRowSchema = z.object({
  date: isoDateSchema,
  campaign: z.string().trim().min(1).max(200),
  platform: platformSchema,
  impressions: metricNumber,
  cost: metricNumber,
  installs: metricNumber,
  clicks: metricNumber,
});

const asaRowSchema = z.object({
  date: isoDateSchema,
  campaign: z.string().trim().min(1).max(200),
  keywordGroup: z.string().trim().min(1).max(200),
  cost: metricNumber,
  impressions: metricNumber,
  taps: metricNumber,
  installs: metricNumber,
});

const ggRowSchema = z.object({
  date: isoDateSchema,
  campaign: z.string().trim().min(1).max(200),
  platform: platformSchema,
  impressions: metricNumber,
  cost: metricNumber,
  installs: metricNumber,
  clicks: metricNumber,
});

export const appDataSchema = z.object({
  backend: z.array(backendRowSchema),
  fb: z.array(fbRowSchema),
  tt: z.array(ttRowSchema),
  asa: z.array(asaRowSchema),
  gg: z.array(ggRowSchema),
});

export type AppData = z.infer<typeof appDataSchema>;

export const roleSchema = z.enum(USER_ROLES);

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/),
  password: z.string().min(8).max(128),
});

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[A-Za-z0-9._-]+$/),
  name: z.string().trim().min(2).max(80),
  role: roleSchema,
  password: z
    .string()
    .min(12)
    .max(128)
    .regex(/[a-z]/)
    .regex(/[A-Z]/)
    .regex(/[0-9]/)
    .regex(/[^A-Za-z0-9]/),
});

export const updateRoleSchema = z.object({
  role: roleSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: z
    .string()
    .min(12)
    .max(128)
    .regex(/[a-z]/)
    .regex(/[A-Z]/)
    .regex(/[0-9]/)
    .regex(/[^A-Za-z0-9]/),
});

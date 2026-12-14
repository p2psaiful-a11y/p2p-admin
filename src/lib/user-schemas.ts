import "server-only";
import { z } from "zod";
import { zOptStr, zOptId } from "./crud";
import { EXECUTIVE_CONFIGURABLE } from "./permissions";

export const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(100)
  .regex(/[A-Za-z]/, "Password must contain a letter")
  .regex(/\d/, "Password must contain a number");

export const userBase = z.object({
  name: z.string().trim().min(2, "Name is required").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  role: z.enum(["ADMIN", "MANAGER", "EXECUTIVE"]),
  phone: zOptStr(40),
  designation: zOptStr(120),
  concernId: zOptId,
  departmentId: zOptId,
  isActive: z.boolean().default(true),
  permissions: z.array(z.enum(EXECUTIVE_CONFIGURABLE as [string, ...string[]])).default([]),
  approvalLimit: z
    .union([z.coerce.number().min(0), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" || v === undefined || v === null ? null : v)),
});

export const userSelect = {
  id: true, name: true, email: true, role: true, phone: true, designation: true, isActive: true,
  permissions: true, approvalLimit: true, concernId: true, departmentId: true, lastLoginAt: true, createdAt: true,
} as const;


import "server-only";
/* eslint-disable @typescript-eslint/no-explicit-any */
import { z, type ZodObject, type ZodRawShape } from "zod";
import { prisma } from "./db";
import { route, parseBody, notFound } from "./api";
import { clientIp } from "./auth";
import { logActivity } from "./audit";
import type { Permission } from "./permissions";
import type { CurrentUser } from "./auth";
import { parseDhakaDate } from "./format";

/** zod helpers shared by API schemas */
export const zOptStr = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));
export const zReqStr = (label: string, max = 200) => z.string().trim().min(1, `${label} is required`).max(max);
export const zDate = (label: string) =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} must be a valid date`)
    .transform((s) => parseDhakaDate(s));
export const zOptDate = z
  .string()
  .optional()
  .nullable()
  .transform((s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? parseDhakaDate(s) : null));
export const zMoney = (label: string) => z.coerce.number({ message: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(1_000_000_000);
export const zOptId = z
  .string()
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));
export const zBool = z.union([z.boolean(), z.string()]).transform((v) => v === true || v === "true" || v === "on");

interface CrudOpts<S extends ZodRawShape> {
  model: string; // prisma delegate name
  entityType: string;
  label: (row: any) => string;
  schema: ZodObject<S>;
  viewPerm: Permission | null;
  managePerm: Permission;
  include?: any;
  orderBy?: any;
  beforeWrite?: (data: any, user: CurrentUser, existing?: any) => Promise<any> | any;
}

export function makeCrud<S extends ZodRawShape>(o: CrudOpts<S>) {
  const delegate = () => (prisma as any)[o.model];
  return {
    list: route(o.viewPerm, async () => delegate().findMany({ include: o.include, orderBy: o.orderBy ?? { createdAt: "desc" } })),
    create: route(o.managePerm, async (req, user) => {
      let data: any = await parseBody(req, o.schema);
      if (o.beforeWrite) data = await o.beforeWrite(data, user);
      const row = await delegate().create({ data });
      await logActivity({ userId: user.id, action: "CREATE", entityType: o.entityType, entityId: row.id, description: `Created ${o.entityType.toLowerCase()} ${o.label(row)}`, ip: await clientIp() });
      return row;
    }),
    update: route<{ id: string }>(o.managePerm, async (req, user, { id }) => {
      const existing = await delegate().findUnique({ where: { id } });
      if (!existing) throw notFound();
      let data: any = await parseBody(req, o.schema.partial());
      if (o.beforeWrite) data = await o.beforeWrite(data, user, existing);
      const row = await delegate().update({ where: { id }, data });
      const changed = Object.keys(data).filter((k) => String(existing[k] ?? "") !== String(data[k] ?? ""));
      await logActivity({
        userId: user.id,
        action: "UPDATE",
        entityType: o.entityType,
        entityId: id,
        description: `Updated ${o.entityType.toLowerCase()} ${o.label(row)}${changed.length ? ` (${changed.join(", ")})` : ""}`,
        metadata: { changed },
        ip: await clientIp(),
      });
      return row;
    }),
    remove: route<{ id: string }>(o.managePerm, async (_req, user, { id }) => {
      const existing = await delegate().findUnique({ where: { id } });
      if (!existing) throw notFound();
      await delegate().delete({ where: { id } });
      await logActivity({ userId: user.id, action: "DELETE", entityType: o.entityType, entityId: id, description: `Deleted ${o.entityType.toLowerCase()} ${o.label(existing)}`, metadata: JSON.parse(JSON.stringify(existing)), ip: await clientIp() });
      return { ok: true };
    }),
  };
}

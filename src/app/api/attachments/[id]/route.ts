import fs from "node:fs/promises";
import { route, notFound, forbidden } from "@/lib/api";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/auth";
import { filePath, deleteFile } from "@/lib/storage";
import { logActivity } from "@/lib/audit";
import { assertAttachmentAccess } from "@/lib/services/attachments";

export const GET = route<{ id: string }>(null, async (_req, user, { id }) => {
  const a = await prisma.attachment.findUnique({ where: { id } });
  if (!a) throw notFound();
  await assertAttachmentAccess(user, a.entityType, a.entityId, "read");
  const buf = await fs.readFile(filePath(a.storageKey)).catch(() => null);
  if (!buf) throw notFound("File is missing from storage");
  const inline = a.mimeType.startsWith("image/") || a.mimeType === "application/pdf";
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": a.mimeType,
      "Content-Length": String(buf.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${encodeURIComponent(a.fileName)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=0",
    },
  });
});

export const DELETE = route<{ id: string }>(null, async (_req, user, { id }) => {
  const a = await prisma.attachment.findUnique({ where: { id } });
  if (!a) throw notFound();
  if (a.uploadedById !== user.id && user.role !== "ADMIN") throw forbidden("Only the uploader or an Admin can remove this file");
  await assertAttachmentAccess(user, a.entityType, a.entityId, "write");
  await prisma.attachment.delete({ where: { id } });
  await deleteFile(a.storageKey);
  await logActivity({ userId: user.id, action: "DELETE", entityType: a.entityType, entityId: a.entityId, description: `Removed attachment “${a.fileName}”`, ip: await clientIp() });
  return { ok: true };
});

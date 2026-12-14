import { route, badRequest, forbidden } from "@/lib/api";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/auth";
import { saveFile, safeFileName, validateUpload } from "@/lib/storage";
import { logActivity } from "@/lib/audit";
import { assertAttachmentAccess } from "@/lib/services/attachments";
import { can } from "@/lib/permissions";

const KINDS = ["SUPPORTING", "QUOTATION", "INVOICE", "RECEIPT", "TICKET", "BILL"];

export const POST = route("attachment.upload", async (req, user) => {
  const form = await req.formData();
  const file = form.get("file");
  const entityType = String(form.get("entityType") ?? "");
  const entityId = String(form.get("entityId") ?? "");
  const kind = String(form.get("kind") ?? "SUPPORTING");
  if (!(file instanceof File)) throw badRequest("Choose a file to upload");
  if (!KINDS.includes(kind)) throw badRequest("Invalid document type");
  await assertAttachmentAccess(user, entityType, entityId, "write");
  if (kind !== "SUPPORTING" && entityType === "request" && !can(user, "request.process"))
    throw forbidden("Only processors can upload quotations, invoices and receipts");
  const buf = Buffer.from(await file.arrayBuffer());
  const name = safeFileName(file.name);
  const err = validateUpload(name, file.type, buf);
  if (err) throw badRequest(err);
  const storageKey = await saveFile(buf, name);
  const a = await prisma.attachment.create({
    data: { entityType, entityId, kind, fileName: name, storageKey, mimeType: file.type, size: buf.length, uploadedById: user.id },
  });
  await logActivity({ userId: user.id, action: "UPLOAD", entityType, entityId, description: `Uploaded ${kind.toLowerCase()} “${name}”`, ip: await clientIp() });
  return a;
});

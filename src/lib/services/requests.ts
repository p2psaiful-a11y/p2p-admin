import "server-only";
import { z } from "zod";
import type { Prisma, RequestStatus } from "@prisma/client";
import { prisma } from "../db";
import type { CurrentUser } from "../auth";
import { can } from "../permissions";
import { ApiError, badRequest, forbidden, notFound } from "../api";
import { nextTrackingId } from "../refs";
import { logActivity } from "../audit";
import { notifyRoles, notifyUsers } from "../notify";
import { categoryFields } from "../categories";
import { EDITABLE_BY_REQUESTER, STATUS_LABEL, TRANSITIONS } from "../status";
import { bdt, parseDhakaDate } from "../format";
import { createExpense } from "./ledger";

/** Which requests a user may see. */
export function requestScope(user: CurrentUser): Prisma.RequestWhereInput {
  if (can(user, "request.viewAll")) return {};
  const or: Prisma.RequestWhereInput[] = [{ requesterId: user.id }, { assignedToId: user.id }];
  if (can(user, "request.viewConcern") && user.concernId) or.push({ concernId: user.concernId });
  return { OR: or };
}

export async function getVisibleRequest(user: CurrentUser, id: string) {
  const r = await prisma.request.findFirst({ where: { AND: [{ id }, requestScope(user)] } });
  if (!r) throw notFound("Request not found or not accessible");
  return r;
}

const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
  .optional()
  .or(z.literal(""));

export const requestInput = z.object({
  concernId: z.string().min(1, "Select a concern"),
  categoryId: z.string().min(1, "Select a category"),
  departmentId: z.string().optional().or(z.literal("")),
  title: z.string().trim().min(3, "Title is too short").max(200),
  description: z.string().trim().min(5, "Please describe the requirement").max(5000),
  quantity: z.coerce.number().int().min(0).max(1_000_000).optional().nullable(),
  estimatedBudget: z.coerce.number().min(0).max(1_000_000_000),
  requiredDate: dateStr,
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]),
  details: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).default({}),
});

/** Keep only fields defined for the category; trim strings; check required fields. */
function cleanDetails(slug: string, raw: Record<string, unknown>, includeProcessing: boolean, enforceRequired: boolean) {
  const out: Record<string, string | number> = {};
  for (const f of categoryFields(slug)) {
    if (f.processing && !includeProcessing) continue;
    const v = raw[f.key];
    if (v === undefined || v === null || v === "") {
      if (enforceRequired && f.required && !f.processing) throw badRequest(`${f.label} is required`);
      continue;
    }
    if (f.type === "number") {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) throw badRequest(`${f.label} must be a valid number`);
      out[f.key] = n;
    } else {
      const s = String(v).trim().slice(0, 1000);
      if (f.type === "select" && f.options && !f.options.includes(s)) throw badRequest(`${f.label}: invalid option`);
      out[f.key] = s;
    }
  }
  return out;
}

async function loadCategory(id: string) {
  const c = await prisma.category.findUnique({ where: { id } });
  if (!c || !c.isActive) throw badRequest("Selected category is not available");
  return c;
}

async function assertConcern(user: CurrentUser, concernId: string) {
  const c = await prisma.concern.findUnique({ where: { id: concernId } });
  if (!c || !c.isActive) throw badRequest("Selected concern is not active");
  if (!can(user, "request.viewAll") && user.concernId && user.concernId !== concernId)
    throw forbidden("You can only submit requests for your own concern");
  return c;
}

export async function createRequest(user: CurrentUser, input: z.infer<typeof requestInput>, ip: string | null) {
  const cat = await loadCategory(input.categoryId);
  const concern = await assertConcern(user, input.concernId);
  const details = cleanDetails(cat.slug, input.details, false, true);

  return prisma.$transaction(async (tx) => {
    const trackingId = await nextTrackingId(tx);
    const r = await tx.request.create({
      data: {
        trackingId,
        title: input.title,
        description: input.description,
        concernId: concern.id,
        categoryId: cat.id,
        departmentId: input.departmentId || user.departmentId || null,
        requesterId: user.id,
        quantity: input.quantity ?? null,
        estimatedBudget: input.estimatedBudget,
        requiredDate: input.requiredDate ? parseDhakaDate(input.requiredDate) : null,
        priority: input.priority,
        details,
        status: "SUBMITTED",
      },
    });
    await tx.requestStatusHistory.create({
      data: { requestId: r.id, toStatus: "SUBMITTED", note: "Request submitted", changedById: user.id },
    });
    await logActivity(
      { userId: user.id, action: "CREATE", entityType: "Request", entityId: r.id, description: `Submitted ${trackingId} – ${r.title} (${concern.name}, ${bdt(input.estimatedBudget)})`, ip },
      tx,
    );
    await notifyRoles(
      ["ADMIN", "MANAGER"],
      {
        type: "REQUEST_SUBMITTED",
        title: `New request ${trackingId}`,
        message: `${user.name} (${concern.name}) submitted “${r.title}” under ${cat.name}.`,
        link: `/requests/${r.id}`,
      },
      user.id,
      tx,
    );
    return r;
  });
}

export async function updateRequest(user: CurrentUser, id: string, input: z.infer<typeof requestInput>, ip: string | null) {
  const existing = await getVisibleRequest(user, id);
  const isOwner = existing.requesterId === user.id;
  const isProcessor = can(user, "request.process");
  if (!isProcessor) {
    if (!isOwner) throw forbidden();
    if (!EDITABLE_BY_REQUESTER.includes(existing.status))
      throw forbidden("This request can no longer be edited because processing has started");
  }
  if (["COMPLETED", "CANCELLED", "REJECTED"].includes(existing.status)) throw badRequest("Closed requests cannot be edited");
  const cat = await loadCategory(input.categoryId);
  await assertConcern(user, input.concernId);
  const prevDetails = (existing.details ?? {}) as Record<string, string | number>;
  const details = { ...prevDetails, ...cleanDetails(cat.slug, input.details, isProcessor, true) };

  return prisma.$transaction(async (tx) => {
    const resubmit = existing.status === "MORE_INFO_REQUIRED" && isOwner;
    const r = await tx.request.update({
      where: { id },
      data: {
        title: input.title,
        description: input.description,
        concernId: input.concernId,
        categoryId: cat.id,
        departmentId: input.departmentId || null,
        quantity: input.quantity ?? null,
        estimatedBudget: input.estimatedBudget,
        requiredDate: input.requiredDate ? parseDhakaDate(input.requiredDate) : null,
        priority: input.priority,
        details,
        ...(resubmit ? { status: "SUBMITTED" as const } : {}),
      },
    });
    const changes: string[] = [];
    if (Number(existing.estimatedBudget) !== input.estimatedBudget) changes.push(`budget ${bdt(existing.estimatedBudget)} → ${bdt(input.estimatedBudget)}`);
    if (existing.title !== input.title) changes.push("title");
    if (existing.priority !== input.priority) changes.push(`priority ${existing.priority} → ${input.priority}`);
    await logActivity(
      { userId: user.id, action: "UPDATE", entityType: "Request", entityId: id, description: `Edited ${existing.trackingId}${changes.length ? ` (${changes.join(", ")})` : ""}`, ip },
      tx,
    );
    if (resubmit) {
      await tx.requestStatusHistory.create({
        data: { requestId: id, fromStatus: "MORE_INFO_REQUIRED", toStatus: "SUBMITTED", note: "Requester updated the request with more information", changedById: user.id },
      });
      await notifyRoles(["ADMIN", "MANAGER"], { type: "REQUEST_RESUBMITTED", title: `${existing.trackingId} updated`, message: `${user.name} added the requested information.`, link: `/requests/${id}` }, user.id, tx);
    }
    return r;
  });
}

export const transitionInput = z.object({
  to: z.enum(["SUBMITTED", "UNDER_REVIEW", "MORE_INFO_REQUIRED", "APPROVED", "REJECTED", "PROCESSING", "ON_HOLD", "COMPLETED", "CANCELLED"]),
  note: z.string().trim().max(2000).optional(),
  approvedAmount: z.coerce.number().min(0).optional().nullable(),
  // completion
  finalExpense: z.coerce.number().min(0).optional().nullable(),
  paymentMethod: z.string().max(50).optional().nullable(),
  paymentStatus: z.enum(["UNPAID", "PARTIAL", "PAID"]).optional(),
  vendorId: z.string().optional().nullable(),
});

const REVIEW_TARGETS: RequestStatus[] = ["UNDER_REVIEW", "APPROVED", "REJECTED", "MORE_INFO_REQUIRED", "ON_HOLD"];
const DECISION: Partial<Record<RequestStatus, "APPROVED" | "REJECTED" | "MORE_INFO" | "ON_HOLD">> = {
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  MORE_INFO_REQUIRED: "MORE_INFO",
  ON_HOLD: "ON_HOLD",
};

export async function transitionRequest(user: CurrentUser, id: string, input: z.infer<typeof transitionInput>, ip: string | null) {
  const r = await getVisibleRequest(user, id);
  const to = input.to;
  const isOwner = r.requesterId === user.id;

  // permission per target
  if (to === "CANCELLED") {
    const ownerMayCancel = isOwner && EDITABLE_BY_REQUESTER.includes(r.status);
    if (!ownerMayCancel && !can(user, "request.review")) throw forbidden();
  } else if (REVIEW_TARGETS.includes(to)) {
    if (!can(user, "request.review")) throw forbidden("Only Admin or Manager can review requests");
  } else if (to === "PROCESSING" || to === "COMPLETED") {
    if (!can(user, "request.process")) throw forbidden("Only Admin or Manager can process requests");
  } else {
    throw forbidden();
  }

  const allowed = TRANSITIONS[r.status];
  if (!(to === "CANCELLED" && isOwner && EDITABLE_BY_REQUESTER.includes(r.status)) && !allowed.includes(to))
    throw badRequest(`Cannot move a request from ${STATUS_LABEL[r.status]} to ${STATUS_LABEL[to]}`);

  if ((to === "REJECTED" || to === "MORE_INFO_REQUIRED") && !input.note)
    throw badRequest("Please add a note explaining the reason");

  let approvedAmount: number | null = null;
  if (to === "APPROVED") {
    approvedAmount = input.approvedAmount ?? Number(r.estimatedBudget);
    if (user.role === "MANAGER" && user.approvalLimit !== null && approvedAmount > Number(user.approvalLimit))
      throw new ApiError(403, `This amount is above your approval authority of ${bdt(user.approvalLimit)}. An Admin must approve it.`);
  }

  if (to === "COMPLETED") {
    const linked = await prisma.expense.count({ where: { requestId: id } });
    if (!linked && !(input.finalExpense && input.finalExpense > 0) && Number(r.estimatedBudget) > 0)
      throw badRequest("Enter the final expense (or record an expense) before completing this request");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const data: Prisma.RequestUpdateInput = { status: to };
    if (to === "APPROVED") {
      data.approvedBudget = approvedAmount;
      data.approvedBy = { connect: { id: user.id } };
      data.approvedAt = new Date();
    }
    if (to === "PROCESSING" && r.progress === 0) data.progress = 10;
    if (to === "COMPLETED") {
      data.completedAt = new Date();
      data.progress = 100;
      if (input.note) data.completionNotes = input.note;
      if (input.vendorId) data.vendor = { connect: { id: input.vendorId } };
    }
    const u = await tx.request.update({ where: { id }, data });

    if (to === "COMPLETED" && input.finalExpense && input.finalExpense > 0) {
      await createExpense(tx, user.id, {
        description: `${r.trackingId} – ${r.title}`,
        amount: input.finalExpense,
        expenseDate: new Date(),
        concernId: r.concernId,
        categoryId: r.categoryId,
        vendorId: input.vendorId || r.vendorId,
        requestId: r.id,
        paymentMethod: input.paymentMethod ?? null,
        paymentStatus: input.paymentStatus ?? "PAID",
      });
    }

    await tx.requestStatusHistory.create({
      data: { requestId: id, fromStatus: r.status, toStatus: to, note: input.note || null, changedById: user.id },
    });
    const decision = DECISION[to];
    if (decision) {
      await tx.approval.create({
        data: { requestId: id, decision, comment: input.note || null, approvedAmount, decidedById: user.id },
      });
    }
    await logActivity(
      {
        userId: user.id,
        action: decision ? decision : "STATUS_CHANGE",
        entityType: "Request",
        entityId: id,
        description: `${r.trackingId}: ${STATUS_LABEL[r.status]} → ${STATUS_LABEL[to]}${approvedAmount !== null ? ` (approved ${bdt(approvedAmount)})` : ""}${input.finalExpense ? ` (final expense ${bdt(input.finalExpense)})` : ""}`,
        metadata: { from: r.status, to, note: input.note ?? null },
        ip,
      },
      tx,
    );

    const msg: Partial<Record<RequestStatus, [string, string]>> = {
      APPROVED: ["REQUEST_APPROVED", `Your request ${r.trackingId} was approved${approvedAmount !== null ? ` for ${bdt(approvedAmount)}` : ""}.`],
      REJECTED: ["REQUEST_REJECTED", `Your request ${r.trackingId} was rejected: ${input.note}`],
      MORE_INFO_REQUIRED: ["MORE_INFO", `More information is needed for ${r.trackingId}: ${input.note}`],
      ON_HOLD: ["REQUEST_ON_HOLD", `${r.trackingId} has been put on hold.`],
      PROCESSING: ["REQUEST_PROCESSING", `${r.trackingId} is now being processed.`],
      COMPLETED: ["REQUEST_COMPLETED", `${r.trackingId} has been completed.`],
      CANCELLED: ["REQUEST_CANCELLED", `${r.trackingId} was cancelled.`],
      UNDER_REVIEW: ["REQUEST_UNDER_REVIEW", `${r.trackingId} is under review.`],
    };
    const m = msg[to];
    if (m) {
      await notifyUsers(
        [r.requesterId, r.assignedToId].filter((x): x is string => !!x && x !== user.id),
        { type: m[0], title: `${r.trackingId} · ${STATUS_LABEL[to]}`, message: m[1], link: `/requests/${id}` },
        tx,
      );
    }
    return u;
  });
  return updated;
}

export const processInput = z.object({
  assignedToId: z.string().optional().nullable(),
  vendorId: z.string().optional().nullable(),
  approvedBudget: z.coerce.number().min(0).optional().nullable(),
  progress: z.coerce.number().int().min(0).max(100).optional(),
  processingNotes: z.string().max(5000).optional().nullable(),
  details: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).optional(),
});

export async function processRequest(user: CurrentUser, id: string, input: z.infer<typeof processInput>, ip: string | null) {
  if (!can(user, "request.process")) throw forbidden();
  const r = await prisma.request.findUnique({ where: { id }, include: { category: true } });
  if (!r) throw notFound();
  if (["COMPLETED", "CANCELLED", "REJECTED"].includes(r.status)) throw badRequest("This request is closed");
  if (input.assignedToId) {
    const a = await prisma.user.findUnique({ where: { id: input.assignedToId } });
    if (!a || !a.isActive) throw badRequest("Assigned user not found");
  }
  const details = input.details
    ? { ...((r.details ?? {}) as Record<string, string | number>), ...cleanDetails(r.category.slug, input.details, true, false) }
    : undefined;

  return prisma.$transaction(async (tx) => {
    const u = await tx.request.update({
      where: { id },
      data: {
        assignedToId: input.assignedToId === undefined ? undefined : input.assignedToId || null,
        vendorId: input.vendorId === undefined ? undefined : input.vendorId || null,
        approvedBudget: input.approvedBudget === undefined ? undefined : input.approvedBudget,
        progress: input.progress,
        processingNotes: input.processingNotes === undefined ? undefined : input.processingNotes,
        details,
      },
    });
    const parts: string[] = [];
    if (input.assignedToId && input.assignedToId !== r.assignedToId) parts.push("assigned executive");
    if (input.vendorId !== undefined && input.vendorId !== r.vendorId) parts.push("vendor");
    if (input.progress !== undefined && input.progress !== r.progress) parts.push(`progress ${r.progress}% → ${input.progress}%`);
    if (input.approvedBudget !== undefined && Number(r.approvedBudget ?? -1) !== input.approvedBudget) parts.push(`approved budget ${bdt(input.approvedBudget)}`);
    await logActivity(
      { userId: user.id, action: "PROCESS_UPDATE", entityType: "Request", entityId: id, description: `Processing update on ${r.trackingId}${parts.length ? `: ${parts.join(", ")}` : ""}`, ip },
      tx,
    );
    if (input.assignedToId && input.assignedToId !== r.assignedToId && input.assignedToId !== user.id) {
      await notifyUsers([input.assignedToId], { type: "REQUEST_ASSIGNED", title: `Assigned: ${r.trackingId}`, message: `You have been assigned to “${r.title}”.`, link: `/requests/${id}` }, tx);
    }
    return u;
  });
}

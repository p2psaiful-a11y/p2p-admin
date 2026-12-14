import { notFound } from "next/navigation";
import Link from "next/link";
import type { RequestStatus } from "@prisma/client";
import { Activity, ClipboardList, Cog, FileText, Gavel, MessageSquare, Package, Paperclip, PenLine, Receipt, Check } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requestScope } from "@/lib/services/requests";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, KV, EmptyState } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";
import { StatusBadge, PriorityBadge, PayBadge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { PrintButton } from "@/components/ui/print-button";
import { RequestActions } from "@/components/requests/actions";
import { ProcessPanel } from "@/components/requests/process-panel";
import { Attachments } from "@/components/requests/attachments";
import { CommentBox } from "@/components/requests/comments";
import { AddRequestExpense, IssueStock } from "@/components/requests/request-tools";
import { CATEGORY_BY_SLUG } from "@/lib/categories";
import { EDITABLE_BY_REQUESTER, STATUS_LABEL, TRANSITIONS } from "@/lib/status";
import { bdt, daysBetween, fmtDate, fmtDateTime, initials } from "@/lib/format";
import { ROLE_LABEL } from "@/lib/permissions";
import { cn } from "@/lib/cn";

export const metadata = { title: "Request" };

const STEPS: { key: RequestStatus; label: string }[] = [
  { key: "SUBMITTED", label: "Submitted" },
  { key: "UNDER_REVIEW", label: "Review" },
  { key: "APPROVED", label: "Approved" },
  { key: "PROCESSING", label: "Processing" },
  { key: "COMPLETED", label: "Completed" },
];

export default async function RequestDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage();
  const r = await prisma.request.findFirst({
    where: { AND: [{ id }, requestScope(user)] },
    include: {
      concern: true,
      category: true,
      requester: { select: { name: true, email: true, phone: true, designation: true } },
      department: true,
      assignedTo: { select: { name: true } },
      approvedBy: { select: { name: true } },
      vendor: true,
      statusHistory: { orderBy: { createdAt: "asc" }, include: { changedBy: { select: { name: true, role: true } } } },
      approvals: { orderBy: { createdAt: "asc" }, include: { decidedBy: { select: { name: true } } } },
      comments: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true, role: true } } } },
      expenses: { orderBy: { expenseDate: "asc" }, include: { vendor: { select: { name: true } }, createdBy: { select: { name: true } } } },
      purchases: { include: { vendor: true, createdBy: { select: { name: true } } } },
      stockMovements: { include: { item: true, createdBy: { select: { name: true } } }, orderBy: { createdAt: "asc" } },
    },
  });
  if (!r) notFound();

  const processor = user.perms.has("request.process");
  const reviewer = user.perms.has("request.review");
  const isOwner = r.requesterId === user.id;
  const def = CATEGORY_BY_SLUG[r.category.slug];
  const details = (r.details ?? {}) as Record<string, string | number>;

  const [attachments, activity, vendors, staff, stock, vehicles] = await Promise.all([
    prisma.attachment.findMany({ where: { entityType: "request", entityId: id }, orderBy: { createdAt: "asc" }, include: { uploadedBy: { select: { name: true } } } }),
    prisma.activityLog.findMany({ where: { entityType: "Request", entityId: id }, orderBy: { createdAt: "asc" }, include: { user: { select: { name: true } } } }),
    processor ? prisma.vendor.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } }) : [],
    processor ? prisma.user.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, role: true } }) : [],
    processor && r.category.tracksInventory ? prisma.inventoryItem.findMany({ where: { isActive: true, categoryId: r.categoryId, quantityOnHand: { gt: 0 } }, orderBy: { name: "asc" } }) : [],
    prisma.vehicle.findMany({ select: { id: true, registrationNo: true, model: true } }),
  ]);
  const vehicleLabel = (vid: string) => {
    const v = vehicles.find((x) => x.id === vid);
    return v ? `${v.registrationNo} · ${v.model}` : vid;
  };

  // allowed transitions for this user
  let allowed: RequestStatus[] = [];
  if (reviewer || processor) {
    allowed = TRANSITIONS[r.status].filter((s) => {
      if (s === "PROCESSING" || s === "COMPLETED") return processor;
      return reviewer;
    });
  } else if (isOwner && EDITABLE_BY_REQUESTER.includes(r.status)) allowed = ["CANCELLED"];
  const closed = ["COMPLETED", "CANCELLED", "REJECTED"].includes(r.status);
  const canEdit = !closed && (processor || (isOwner && EDITABLE_BY_REQUESTER.includes(r.status)));
  const linked = r.expenses.reduce((s, e) => s + Number(e.amount), 0);
  const stepIdx = Math.max(...r.statusHistory.map((h) => STEPS.findIndex((s) => s.key === h.toStatus)), 0);
  const halted = ["REJECTED", "CANCELLED", "ON_HOLD", "MORE_INFO_REQUIRED"].includes(r.status);

  return (
    <>
      <PageHeader
        icon={ClipboardList}
        title={r.title}
        description={`${r.trackingId} · ${r.category.code}. ${r.category.name}`}
        back={{ href: "/requests", label: "All requests" }}
        actions={
          <>
            <PrintButton />
            {canEdit && (
              <LinkButton href={`/requests/${r.id}/edit`} variant={r.status === "MORE_INFO_REQUIRED" && isOwner ? "primary" : "secondary"}>
                <PenLine /> {r.status === "MORE_INFO_REQUIRED" && isOwner ? "Add information & resubmit" : "Edit"}
              </LinkButton>
            )}
          </>
        }
      />

      {r.status === "MORE_INFO_REQUIRED" && (
        <div className="mb-6 rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
          <p className="font-semibold">More information required</p>
          <p className="mt-1">{r.statusHistory.filter((h) => h.toStatus === "MORE_INFO_REQUIRED").at(-1)?.note}</p>
        </div>
      )}

      {/* progress stepper */}
      <Card className="mb-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <StatusBadge status={r.status} />
            <PriorityBadge priority={r.priority} />
            <span className="text-xs text-neutral-500">Submitted {fmtDateTime(r.createdAt)} · {daysBetween(r.createdAt)} days ago</span>
          </div>
          {r.progress > 0 && <span className="text-xs font-medium text-neutral-600">Progress {r.progress}%</span>}
        </div>
        <ol className="mt-5 grid grid-cols-5 gap-2">
          {STEPS.map((s, i) => {
            const done = i <= stepIdx && !(halted && i === stepIdx + 1);
            const current = i === stepIdx;
            return (
              <li key={s.key} className="min-w-0">
                <div className={cn("h-1.5 rounded-full", done ? "bg-neutral-950" : "bg-neutral-200", current && halted && "bg-amber-400", r.status === "REJECTED" && current && "bg-red-500")} />
                <p className={cn("mt-2 flex items-center gap-1 truncate text-[11px] font-medium sm:text-xs", done ? "text-neutral-900" : "text-neutral-400")}>
                  {done && !current && <Check className="size-3" />} {current && halted ? STATUS_LABEL[r.status] : s.label}
                </p>
              </li>
            );
          })}
        </ol>
        {r.progress > 0 && r.status === "PROCESSING" && (
          <div className="mt-4 h-1 overflow-hidden rounded-full bg-neutral-100">
            <div className="h-full bg-neutral-500" style={{ width: `${r.progress}%` }} />
          </div>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader icon={FileText} title="Requirement details" />
            <div className="space-y-5 p-5">
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-700">{r.description}</p>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-neutral-100 pt-5 sm:grid-cols-3">
                {r.quantity !== null && <KV label="Quantity">{r.quantity}</KV>}
                {def?.fields.map((f) =>
                  details[f.key] !== undefined && details[f.key] !== "" ? (
                    <KV key={f.key} label={f.label}>
                      {f.type === "vehicle" ? vehicleLabel(String(details[f.key])) : f.type === "datetime" ? fmtDateTime(String(details[f.key])) : f.type === "date" ? fmtDate(String(details[f.key])) : String(details[f.key])}
                    </KV>
                  ) : null,
                )}
              </dl>
              {r.processingNotes && (
                <div className="rounded-xl bg-neutral-50 p-4 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Processing notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-neutral-700">{r.processingNotes}</p>
                </div>
              )}
              {r.completionNotes && (
                <div className="rounded-xl bg-emerald-50 p-4 text-sm ring-1 ring-inset ring-emerald-100">
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Completion notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-emerald-900">{r.completionNotes}</p>
                </div>
              )}
            </div>
          </Card>

          {processor && !closed && ["APPROVED", "PROCESSING", "ON_HOLD"].includes(r.status) && (
            <Card className="no-print">
              <CardHeader icon={Cog} title="Processing" description="Assign, choose a vendor, update cost and progress" />
              <ProcessPanel
                id={r.id}
                users={staff.map((u) => ({ ...u, role: ROLE_LABEL[u.role] }))}
                vendors={vendors}
                vehicles={vehicles.map((v) => ({ id: v.id, label: `${v.registrationNo} · ${v.model}` }))}
                fields={def?.fields.filter((f) => f.processing) ?? []}
                initial={{ assignedToId: r.assignedToId, vendorId: r.vendorId, approvedBudget: r.approvedBudget === null ? null : Number(r.approvedBudget), progress: r.progress, processingNotes: r.processingNotes, details }}
              />
            </Card>
          )}

          {(processor || user.perms.has("expense.view") || r.expenses.length > 0) && (
            <Card>
              <CardHeader
                icon={Receipt}
                title="Expenses & purchases"
                description={`Estimated ${bdt(r.estimatedBudget)} · Approved ${r.approvedBudget !== null ? bdt(r.approvedBudget) : "—"} · Actual ${bdt(linked)}`}
                action={
                  <div className="no-print flex gap-2">
                    {processor && !["REJECTED", "CANCELLED"].includes(r.status) && user.perms.has("expense.manage") && (
                      <AddRequestExpense request={{ id: r.id, trackingId: r.trackingId, title: r.title, concernId: r.concernId, categoryId: r.categoryId, vendorId: r.vendorId }} vendors={vendors} />
                    )}
                    {stock.length > 0 && !closed && user.perms.has("inventory.manage") && <IssueStock requestId={r.id} concernId={r.concernId} items={stock.map((s) => ({ id: s.id, name: s.name, qty: s.quantityOnHand, unit: s.unit }))} />}
                  </div>
                }
              />
              {r.expenses.length === 0 && r.stockMovements.length === 0 ? (
                <EmptyState title="No expenses recorded yet" className="py-8" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-neutral-100">
                      {r.expenses.map((e) => (
                        <tr key={e.id}>
                          <td className="px-5 py-3">
                            <p className="font-medium">{e.description}</p>
                            <p className="text-xs text-neutral-500">
                              {e.refNo} · {fmtDate(e.expenseDate)} · {e.vendor?.name ?? "No vendor"} · {e.paymentMethod ?? "—"} · by {e.createdBy.name}
                            </p>
                          </td>
                          <td className="px-3 py-3"><PayBadge status={e.paymentStatus} /></td>
                          <td className="whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums">{bdt(e.amount)}</td>
                        </tr>
                      ))}
                      {r.stockMovements.map((m) => (
                        <tr key={m.id}>
                          <td className="px-5 py-3" colSpan={2}>
                            <p className="flex items-center gap-1.5 font-medium"><Package className="size-3.5" /> {m.type === "OUT" ? "Issued" : "Received"} {m.quantity} {m.item.unit} · {m.item.name}</p>
                            <p className="text-xs text-neutral-500">{fmtDateTime(m.createdAt)} · by {m.createdBy.name}</p>
                          </td>
                          <td className="px-5 py-3 text-right text-xs text-neutral-500">from stock</td>
                        </tr>
                      ))}
                    </tbody>
                    {r.expenses.length > 0 && (
                      <tfoot>
                        <tr className="border-t border-neutral-200 bg-neutral-50">
                          <td className="px-5 py-3 text-sm font-semibold" colSpan={2}>Total actual cost</td>
                          <td className="whitespace-nowrap px-5 py-3 text-right font-semibold tabular-nums">{bdt(linked)}</td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}
            </Card>
          )}

          <Card>
            <CardHeader icon={Paperclip} title="Documents" description="Supporting files, quotations, invoices and receipts" />
            <Attachments
              entityType="request"
              entityId={r.id}
              processor={processor}
              canUpload={user.perms.has("attachment.upload") && (processor || (isOwner && (EDITABLE_BY_REQUESTER.includes(r.status) || r.status === "UNDER_REVIEW")))}
              rows={attachments.map((a) => ({ id: a.id, fileName: a.fileName, kind: a.kind, size: a.size, mimeType: a.mimeType, createdAt: a.createdAt.toISOString(), uploadedBy: a.uploadedBy.name, canDelete: !closed && (a.uploadedById === user.id || user.role === "ADMIN") }))}
            />
          </Card>

          <Card>
            <CardHeader icon={MessageSquare} title="Discussion" description="Questions and replies between requester and administration" />
            {r.comments.length === 0 ? (
              <EmptyState title="No comments yet" className="py-8" />
            ) : (
              <ul className="space-y-4 p-5">
                {r.comments.map((c) => (
                  <li key={c.id} className="flex gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-neutral-950 text-[11px] font-semibold text-white">{initials(c.author.name)}</span>
                    <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-neutral-50 px-4 py-2.5">
                      <p className="text-xs">
                        <span className="font-semibold text-neutral-900">{c.author.name}</span> <span className="text-neutral-500">· {ROLE_LABEL[c.author.role]} · {fmtDateTime(c.createdAt)}</span>
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-neutral-700">{c.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {!["CANCELLED"].includes(r.status) && <CommentBox id={r.id} />}
          </Card>
        </div>

        <div className="space-y-6">
          {allowed.length > 0 && (
            <Card className="no-print">
              <CardHeader icon={Gavel} title="Actions" description={reviewer ? "Review and move this request forward" : undefined} />
              <div className="p-4">
                <RequestActions
                  id={r.id}
                  allowed={allowed}
                  estimated={Number(r.estimatedBudget)}
                  approvedBudget={r.approvedBudget === null ? null : Number(r.approvedBudget)}
                  linkedExpenses={linked}
                  vendors={vendors}
                  vendorId={r.vendorId}
                  approvalLimit={user.role === "MANAGER" && user.approvalLimit !== null ? Number(user.approvalLimit) : null}
                />
              </div>
            </Card>
          )}

          <Card>
            <CardHeader icon={ClipboardList} title="Summary" />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 p-5">
              <KV label="Tracking ID"><span className="font-mono">{r.trackingId}</span></KV>
              <KV label="Concern">{r.concern.name}</KV>
              <KV label="Category">
                <span className="inline-flex items-center gap-1.5"><Icon name={r.category.icon} className="size-3.5" /> {r.category.name}</span>
              </KV>
              <KV label="Department">{r.department?.name ?? "—"}</KV>
              <KV label="Requested by">{r.requester.name}</KV>
              <KV label="Request date">{fmtDate(r.createdAt)}</KV>
              <KV label="Required by">
                <span className={cn(r.requiredDate && !closed && r.requiredDate < new Date() && "text-red-600")}>{fmtDate(r.requiredDate)}</span>
              </KV>
              <KV label="Priority"><PriorityBadge priority={r.priority} /></KV>
              <KV label="Estimated budget">{bdt(r.estimatedBudget)}</KV>
              <KV label="Approved budget">{r.approvedBudget !== null ? bdt(r.approvedBudget) : "—"}</KV>
              <KV label="Actual cost">{r.actualCost !== null ? bdt(r.actualCost) : "—"}</KV>
              <KV label="Variance">
                {r.actualCost !== null && Number(r.actualCost) > 0 ? (
                  <span className={cn(Number(r.actualCost) > Number(r.approvedBudget ?? r.estimatedBudget) ? "text-red-600" : "text-emerald-700")}>
                    {bdt(Number(r.actualCost) - Number(r.approvedBudget ?? r.estimatedBudget))}
                  </span>
                ) : (
                  "—"
                )}
              </KV>
              <KV label="Approved by">{r.approvedBy ? `${r.approvedBy.name}${r.approvedAt ? ` · ${fmtDate(r.approvedAt)}` : ""}` : "—"}</KV>
              <KV label="Responsible">{r.assignedTo?.name ?? "—"}</KV>
              <KV label="Vendor">{r.vendor ? <Link className="underline-offset-2 hover:underline" href={`/vendors/${r.vendor.id}`}>{r.vendor.name}</Link> : "—"}</KV>
              <KV label="Completed">{fmtDate(r.completedAt)}</KV>
            </dl>
          </Card>

          <Card>
            <CardHeader icon={Activity} title="History & accountability" description="Every action, who did it and when" />
            <ol className="relative space-y-4 p-5 before:absolute before:bottom-6 before:left-[27px] before:top-6 before:w-px before:bg-neutral-200">
              {mergeTimeline(r.statusHistory, activity).map((t) => (
                <li key={t.id} className="relative flex gap-3 pl-0">
                  <span className={cn("relative z-10 mt-0.5 grid size-[15px] shrink-0 place-items-center rounded-full ring-4 ring-white", t.kind === "status" ? "bg-neutral-950" : "bg-neutral-300")} />
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-neutral-900">{t.title}</p>
                    {t.note && <p className="mt-0.5 text-xs text-neutral-600">“{t.note}”</p>}
                    <p className="mt-0.5 text-[11px] text-neutral-500">
                      {t.by} · {fmtDateTime(t.at)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}

function mergeTimeline(
  history: { id: string; toStatus: RequestStatus; fromStatus: RequestStatus | null; note: string | null; createdAt: Date; changedBy: { name: string } }[],
  activity: { id: string; action: string; description: string; createdAt: Date; user: { name: string } | null }[],
) {
  const items = [
    ...history.map((h) => ({ id: h.id, kind: "status" as const, title: h.fromStatus ? `Status: ${STATUS_LABEL[h.toStatus]}` : "Request submitted", note: h.fromStatus ? h.note : null, by: h.changedBy.name, at: h.createdAt })),
    ...activity
      .filter((a) => !["CREATE", "STATUS_CHANGE", "APPROVED", "REJECTED", "MORE_INFO", "ON_HOLD"].includes(a.action))
      .map((a) => ({ id: a.id, kind: "activity" as const, title: a.description, note: null, by: a.user?.name ?? "System", at: a.createdAt })),
  ];
  return items.sort((a, b) => a.at.getTime() - b.at.getTime());
}

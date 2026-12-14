import { redirect } from "next/navigation";
import { PenLine } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/misc";
import { RequestForm } from "@/components/requests/request-form";
import { requestFormOptions } from "@/lib/form-data";
import { requestScope } from "@/lib/services/requests";
import { EDITABLE_BY_REQUESTER } from "@/lib/status";
import { isoDate } from "@/lib/format";

export const metadata = { title: "Edit Request" };

export default async function EditRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePage();
  const r = await prisma.request.findFirst({ where: { AND: [{ id }, requestScope(user)] } });
  if (!r) redirect("/requests");
  const processor = user.perms.has("request.process");
  const closed = ["COMPLETED", "CANCELLED", "REJECTED"].includes(r.status);
  if (closed || (!processor && (r.requesterId !== user.id || !EDITABLE_BY_REQUESTER.includes(r.status)))) redirect(`/requests/${id}`);
  const opts = await requestFormOptions(user);
  if (!opts.concerns.some((c) => c.id === r.concernId)) {
    const c = await prisma.concern.findUnique({ where: { id: r.concernId }, select: { id: true, name: true } });
    if (c) opts.concerns.push(c);
  }
  return (
    <>
      <PageHeader icon={PenLine} title={`Edit ${r.trackingId}`} description={r.status === "MORE_INFO_REQUIRED" ? "Add the requested information — saving will resubmit the request for review." : "Update the request details"} back={{ href: `/requests/${id}`, label: "Back to request" }} />
      <RequestForm
        {...opts}
        includeProcessing={processor}
        initial={{
          id: r.id,
          trackingId: r.trackingId,
          concernId: r.concernId,
          categoryId: r.categoryId,
          departmentId: r.departmentId,
          title: r.title,
          description: r.description,
          quantity: r.quantity,
          estimatedBudget: Number(r.estimatedBudget),
          requiredDate: isoDate(r.requiredDate),
          priority: r.priority,
          details: (r.details ?? {}) as Record<string, string | number>,
        }}
      />
    </>
  );
}

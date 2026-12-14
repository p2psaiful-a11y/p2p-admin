"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, CircleCheckBig, Eye, HelpCircle, PauseCircle, PlayCircle, ThumbsUp, XCircle } from "lucide-react";
import type { RequestStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";
import { bdt } from "@/lib/format";

type Action = { to: RequestStatus; label: string; icon: React.ComponentType<{ className?: string }>; variant: "primary" | "secondary" | "danger" | "outline"; needNote?: boolean; confirm: string };

const ACTIONS: Record<string, Action> = {
  UNDER_REVIEW: { to: "UNDER_REVIEW", label: "Start review", icon: Eye, variant: "secondary", confirm: "Mark this request as under review?" },
  APPROVED: { to: "APPROVED", label: "Approve", icon: ThumbsUp, variant: "primary", confirm: "Approve this request" },
  REJECTED: { to: "REJECTED", label: "Reject", icon: XCircle, variant: "danger", needNote: true, confirm: "Reject this request" },
  MORE_INFO_REQUIRED: { to: "MORE_INFO_REQUIRED", label: "Request more info", icon: HelpCircle, variant: "secondary", needNote: true, confirm: "Ask the requester for more information" },
  ON_HOLD: { to: "ON_HOLD", label: "Put on hold", icon: PauseCircle, variant: "secondary", confirm: "Put this request on hold" },
  PROCESSING: { to: "PROCESSING", label: "Start processing", icon: PlayCircle, variant: "primary", confirm: "Start processing this request" },
  COMPLETED: { to: "COMPLETED", label: "Mark as completed", icon: CircleCheckBig, variant: "primary", confirm: "Complete this request" },
  CANCELLED: { to: "CANCELLED", label: "Cancel request", icon: Ban, variant: "outline", confirm: "Cancel this request" },
};

export function RequestActions({
  id,
  allowed,
  estimated,
  approvedBudget,
  linkedExpenses,
  vendors,
  vendorId,
  approvalLimit,
}: {
  id: string;
  allowed: RequestStatus[];
  estimated: number;
  approvedBudget: number | null;
  linkedExpenses: number;
  vendors: { id: string; name: string }[];
  vendorId: string | null;
  approvalLimit: number | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [act, setAct] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [amount, setAmount] = useState("");
  const [finalExp, setFinalExp] = useState("");
  const [method, setMethod] = useState("Bank Transfer");
  const [payStatus, setPayStatus] = useState("PAID");
  const [vendor, setVendor] = useState(vendorId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = (a: Action) => {
    setAct(a);
    setNote("");
    setAmount(String(approvedBudget ?? estimated));
    setFinalExp(linkedExpenses > 0 ? "" : String(approvedBudget ?? estimated));
    setError(null);
  };

  async function go() {
    if (!act) return;
    if (act.needNote && !note.trim()) {
      setError("Please add a note for the requester.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api(`/api/requests/${id}/transition`, {
        body: {
          to: act.to,
          note: note.trim() || undefined,
          approvedAmount: act.to === "APPROVED" ? Number(amount) : undefined,
          finalExpense: act.to === "COMPLETED" && finalExp ? Number(finalExp) : undefined,
          paymentMethod: act.to === "COMPLETED" ? method : undefined,
          paymentStatus: act.to === "COMPLETED" ? payStatus : undefined,
          vendorId: act.to === "COMPLETED" ? vendor || null : undefined,
        },
      });
      toast.success(`${act.label} — done`);
      setAct(null);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const order: RequestStatus[] = ["APPROVED", "PROCESSING", "COMPLETED", "UNDER_REVIEW", "MORE_INFO_REQUIRED", "ON_HOLD", "REJECTED", "CANCELLED"];
  const list = order.filter((s) => allowed.includes(s)).map((s) => ACTIONS[s]!);
  if (!list.length) return null;

  return (
    <>
      <div className="grid gap-2">
        {list.map((a) => (
          <Button key={a.to} variant={a.variant} onClick={() => open(a)} className="w-full justify-start">
            <a.icon /> {a.label}
          </Button>
        ))}
      </div>
      <Modal
        open={!!act}
        onClose={() => setAct(null)}
        title={act?.confirm ?? ""}
        icon={act?.icon}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAct(null)} disabled={busy}>
              Go back
            </Button>
            <Button variant={act?.variant === "danger" ? "danger" : "primary"} onClick={go} loading={busy}>
              {act && <act.icon />} {act?.label}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-inset ring-red-200">{error}</div>}
          {act?.to === "APPROVED" && (
            <Field label="Approved amount (৳)" hint={`Estimated: ${bdt(estimated)}${approvalLimit !== null ? ` · Your approval limit: ${bdt(approvalLimit)}` : ""}`}>
              <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
          )}
          {act?.to === "COMPLETED" && (
            <>
              <div className="rounded-xl bg-neutral-50 px-4 py-3 text-sm text-neutral-600 ring-1 ring-inset ring-neutral-200">
                <CheckCircle2 className="mr-1.5 inline size-4" />
                {linkedExpenses > 0 ? `${bdt(linkedExpenses)} is already recorded against this request. Add a final amount only if there is more to pay.` : "Enter the final expense. It will be posted to the expense records for this concern and category."}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Final expense (৳)">
                  <Input type="number" min={0} value={finalExp} onChange={(e) => setFinalExp(e.target.value)} placeholder="0" />
                </Field>
                <Field label="Payment method">
                  <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                    {["Bank Transfer", "Cheque", "Cash", "bKash", "Nagad", "Card", "Petty Cash"].map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Payment status">
                  <Select value={payStatus} onChange={(e) => setPayStatus(e.target.value)}>
                    <option value="PAID">Paid</option>
                    <option value="PARTIAL">Partially paid</option>
                    <option value="UNPAID">Unpaid</option>
                  </Select>
                </Field>
                <Field label="Vendor">
                  <Select value={vendor} onChange={(e) => setVendor(e.target.value)}>
                    <option value="">No vendor</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </Select>
                </Field>
              </div>
            </>
          )}
          <Field label={act?.to === "COMPLETED" ? "Completion notes" : act?.needNote ? "Reason / note for the requester" : "Note (optional)"} required={act?.needNote}>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={act?.to === "MORE_INFO_REQUIRED" ? "What information is needed?" : act?.to === "REJECTED" ? "Why is this request rejected?" : ""} />
          </Field>
          <p className="text-xs text-neutral-500">This action is recorded in the request history with your name and the time.</p>
        </div>
      </Modal>
    </>
  );
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";
import type { DynField } from "@/lib/categories";

export function ProcessPanel({
  id,
  users,
  vendors,
  vehicles,
  fields,
  initial,
}: {
  id: string;
  users: { id: string; name: string; role: string }[];
  vendors: { id: string; name: string }[];
  vehicles: { id: string; label: string }[];
  fields: DynField[];
  initial: { assignedToId: string | null; vendorId: string | null; approvedBudget: number | null; progress: number; processingNotes: string | null; details: Record<string, string | number> };
}) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState({
    assignedToId: initial.assignedToId ?? "",
    vendorId: initial.vendorId ?? "",
    approvedBudget: initial.approvedBudget?.toString() ?? "",
    progress: initial.progress,
    processingNotes: initial.processingNotes ?? "",
  });
  const [details, setDetails] = useState<Record<string, string | number>>(
    Object.fromEntries(fields.map((f) => [f.key, initial.details[f.key] ?? ""])),
  );
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await api(`/api/requests/${id}/process`, {
        body: {
          assignedToId: v.assignedToId || null,
          vendorId: v.vendorId || null,
          approvedBudget: v.approvedBudget === "" ? null : Number(v.approvedBudget),
          progress: v.progress,
          processingNotes: v.processingNotes || null,
          details,
        },
      });
      toast.success("Processing details saved");
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 p-5 sm:grid-cols-2">
      <Field label="Responsible person">
        <Select value={v.assignedToId} onChange={(e) => setV({ ...v, assignedToId: e.target.value })}>
          <option value="">Not assigned</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>{u.name} · {u.role}</option>
          ))}
        </Select>
      </Field>
      <Field label="Vendor / supplier">
        <Select value={v.vendorId} onChange={(e) => setV({ ...v, vendorId: e.target.value })}>
          <option value="">No vendor selected</option>
          {vendors.map((x) => (
            <option key={x.id} value={x.id}>{x.name}</option>
          ))}
        </Select>
      </Field>
      <Field label="Approved budget (৳)">
        <Input type="number" min={0} value={v.approvedBudget} onChange={(e) => setV({ ...v, approvedBudget: e.target.value })} />
      </Field>
      <Field label={`Progress · ${v.progress}%`}>
        <input type="range" min={0} max={100} step={5} value={v.progress} onChange={(e) => setV({ ...v, progress: Number(e.target.value) })} className="mt-3 w-full accent-neutral-900" />
      </Field>
      {fields.map((f) => (
        <Field key={f.key} label={f.label}>
          {f.type === "select" ? (
            <Select value={String(details[f.key] ?? "")} onChange={(e) => setDetails({ ...details, [f.key]: e.target.value })}>
              <option value="">Select…</option>
              {f.options!.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </Select>
          ) : f.type === "vehicle" ? (
            <Select value={String(details[f.key] ?? "")} onChange={(e) => setDetails({ ...details, [f.key]: e.target.value })}>
              <option value="">Select vehicle…</option>
              {vehicles.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </Select>
          ) : (
            <Input type={f.type === "date" ? "date" : f.type === "number" ? "number" : "text"} value={String(details[f.key] ?? "")} onChange={(e) => setDetails({ ...details, [f.key]: e.target.value })} />
          )}
        </Field>
      ))}
      <Field label="Processing notes" className="sm:col-span-2">
        <Textarea value={v.processingNotes} onChange={(e) => setV({ ...v, processingNotes: e.target.value })} placeholder="Quotations collected, purchase details, delivery schedule…" />
      </Field>
      <div className="sm:col-span-2">
        <Button onClick={save} loading={busy}>
          <Save /> Save processing details
        </Button>
      </div>
    </div>
  );
}

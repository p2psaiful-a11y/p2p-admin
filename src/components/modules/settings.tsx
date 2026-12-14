"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { Icon } from "@/components/ui/icon";
import { api } from "@/lib/client";
import { cn } from "@/lib/cn";

export function SettingsForm({ initial }: { initial: { companyName: string; pendingAlertDays: number; billDueAlertDays: number; pettyCashLowBalance: number } }) {
  const router = useRouter();
  const toast = useToast();
  const [v, setV] = useState({ ...initial });
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-4 p-5 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
          await api("/api/settings", { method: "PUT", body: v });
          toast.success("Settings saved");
          router.refresh();
        } catch (err) {
          toast.error((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label="Company name" className="sm:col-span-2" hint="Shown in the sidebar and on reports">
        <Input value={v.companyName} onChange={(e) => setV({ ...v, companyName: e.target.value })} />
      </Field>
      <Field label="Highlight requests pending longer than (days)">
        <Input type="number" min={1} value={v.pendingAlertDays} onChange={(e) => setV({ ...v, pendingAlertDays: Number(e.target.value) })} />
      </Field>
      <Field label="Alert bills due within (days)">
        <Input type="number" min={1} value={v.billDueAlertDays} onChange={(e) => setV({ ...v, billDueAlertDays: Number(e.target.value) })} />
      </Field>
      <Field label="Minimum petty cash balance (৳)" hint="Alert when the balance falls below this">
        <Input type="number" min={0} value={v.pettyCashLowBalance} onChange={(e) => setV({ ...v, pettyCashLowBalance: Number(e.target.value) })} />
      </Field>
      <div className="flex items-end">
        <Button type="submit" loading={busy}>
          <Save /> Save settings
        </Button>
      </div>
    </form>
  );
}

export function CategoryToggles({ rows }: { rows: { id: string; code: string; name: string; icon: string; isActive: boolean }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [names, setNames] = useState(Object.fromEntries(rows.map((r) => [r.id, r.name])));
  async function patch(id: string, body: Record<string, unknown>, msg: string) {
    try {
      await api(`/api/categories/${id}`, { method: "PATCH", body });
      toast.success(msg);
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  return (
    <ul className="divide-y divide-neutral-100">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center gap-3 px-5 py-2.5">
          <span className="w-6 text-xs font-semibold text-neutral-400">{r.code}</span>
          <Icon name={r.icon} className="size-4 text-neutral-600" />
          <Input
            value={names[r.id]}
            onChange={(e) => setNames({ ...names, [r.id]: e.target.value })}
            onBlur={() => names[r.id] !== r.name && names[r.id]!.trim().length > 1 && patch(r.id, { name: names[r.id] }, "Category renamed")}
            className="h-8 flex-1 border-transparent bg-transparent px-2 shadow-none hover:border-neutral-200"
            aria-label={`Name of category ${r.code}`}
          />
          <button
            type="button"
            role="switch"
            aria-checked={r.isActive}
            onClick={() => patch(r.id, { isActive: !r.isActive }, r.isActive ? "Category hidden from new requests" : "Category enabled")}
            className={cn("relative h-6 w-11 shrink-0 rounded-full transition", r.isActive ? "bg-neutral-950" : "bg-neutral-300")}
            title={r.isActive ? "Active" : "Inactive"}
          >
            <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", r.isActive ? "left-[22px]" : "left-0.5")} />
          </button>
        </li>
      ))}
    </ul>
  );
}

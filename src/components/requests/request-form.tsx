"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, FileUp, Paperclip, Send, Trash2, X } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { CATEGORY_BY_SLUG, type DynField } from "@/lib/categories";
import { api } from "@/lib/client";
import { cn } from "@/lib/cn";

interface Opt { id: string; name: string }
interface Cat { id: string; name: string; slug: string; code: string; icon: string; description: string | null; tracksInventory: boolean }

export interface RequestFormProps {
  concerns: Opt[];
  categories: Cat[];
  departments: Opt[];
  vehicles: { id: string; label: string }[];
  user: { name: string; concernId: string | null; departmentId: string | null; canPickConcern: boolean };
  initial?: {
    id: string;
    concernId: string;
    categoryId: string;
    departmentId: string | null;
    title: string;
    description: string;
    quantity: number | null;
    estimatedBudget: number;
    requiredDate: string;
    priority: string;
    details: Record<string, string | number>;
    trackingId: string;
  };
  presetCategory?: string;
  includeProcessing?: boolean;
}

const PRIORITIES = [
  { v: "LOW", l: "Low", d: "Whenever possible" },
  { v: "NORMAL", l: "Normal", d: "Standard timeline" },
  { v: "HIGH", l: "High", d: "Needed soon" },
  { v: "URGENT", l: "Urgent", d: "Immediate action" },
];

const ALLOWED = ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv";

export function RequestForm({ concerns, categories, departments, vehicles, user, initial, presetCategory, includeProcessing }: RequestFormProps) {
  const router = useRouter();
  const toast = useToast();
  const preset = categories.find((c) => c.slug === presetCategory || c.id === presetCategory);
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? preset?.id ?? "");
  const [v, setV] = useState({
    concernId: initial?.concernId ?? user.concernId ?? (concerns.length === 1 ? concerns[0]!.id : ""),
    departmentId: initial?.departmentId ?? user.departmentId ?? "",
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    quantity: initial?.quantity?.toString() ?? "",
    estimatedBudget: initial?.estimatedBudget?.toString() ?? "",
    requiredDate: initial?.requiredDate ?? "",
    priority: initial?.priority ?? "NORMAL",
  });
  const [details, setDetails] = useState<Record<string, string | number>>(initial?.details ?? {});
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const cat = categories.find((c) => c.id === categoryId);
  const def = cat ? CATEGORY_BY_SLUG[cat.slug] : undefined;
  const dyn = useMemo(() => (def?.fields ?? []).filter((f) => includeProcessing || !f.processing), [def, includeProcessing]);
  const set = (k: keyof typeof v, val: string) => setV((x) => ({ ...x, [k]: val }));

  function validate() {
    const e: Record<string, string> = {};
    if (!v.concernId) e.concernId = "Select a concern";
    if (v.title.trim().length < 3) e.title = "Enter a short title (at least 3 characters)";
    if (v.description.trim().length < 5) e.description = "Describe what you need";
    if (v.estimatedBudget === "" || Number(v.estimatedBudget) < 0) e.estimatedBudget = "Enter the estimated budget (0 if none)";
    for (const f of dyn) if (f.required && !f.processing && (details[f.key] === undefined || details[f.key] === "")) e[`d.${f.key}`] = `${f.label} is required`;
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setFormError(null);
    if (!cat) return;
    if (!validate()) {
      setFormError("Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    try {
      const body = { ...v, categoryId, quantity: v.quantity === "" ? null : Number(v.quantity), estimatedBudget: Number(v.estimatedBudget), details };
      const res = initial
        ? await api<{ id: string; trackingId?: string }>(`/api/requests/${initial.id}`, { method: "PATCH", body })
        : await api<{ id: string; trackingId?: string }>("/api/requests", { body });
      let failed = 0;
      for (const f of files) {
        const fd = new FormData();
        fd.append("file", f);
        fd.append("entityType", "request");
        fd.append("entityId", res.id);
        fd.append("kind", "SUPPORTING");
        try {
          await api("/api/attachments", { body: fd });
        } catch (err) {
          failed++;
          toast.error(`${f.name}: ${(err as Error).message}`);
        }
      }
      toast.success(initial ? "Request updated" : `Request ${res.trackingId} submitted`);
      if (failed) toast.error(`${failed} file(s) could not be uploaded`);
      router.push(`/requests/${res.id}`);
      router.refresh();
    } catch (err) {
      setFormError((err as Error).message);
      setBusy(false);
    }
  }

  if (!cat) {
    return (
      <Card>
        <CardHeader title="Step 1 · Choose a category" description="What kind of administrative support do you need?" />
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryId(c.id)}
              className="group flex items-start gap-3 rounded-2xl border border-neutral-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-neutral-900 hover:shadow-md"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-neutral-100 text-neutral-800 transition group-hover:bg-neutral-950 group-hover:text-white">
                <Icon name={c.icon} className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-[11px] font-semibold text-neutral-400">{c.code}</span>
                <span className="block text-sm font-semibold leading-tight text-neutral-900">{c.name}</span>
                <span className="mt-1 line-clamp-2 block text-xs text-neutral-500">{c.description}</span>
              </span>
            </button>
          ))}
        </div>
      </Card>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-3" noValidate>
      <div className="space-y-6 lg:col-span-2">
        {formError && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-inset ring-red-200">{formError}</div>}
        <Card>
          <div className="flex items-center gap-3 border-b border-neutral-100 px-5 py-4">
            <span className="grid size-10 place-items-center rounded-xl bg-neutral-950 text-white">
              <Icon name={cat.icon} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-neutral-400">Category {cat.code}</p>
              <p className="text-sm font-semibold">{cat.name}</p>
            </div>
            {!initial && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setCategoryId("")}>
                Change
              </Button>
            )}
          </div>
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Requirement title" required error={errors.title} className="sm:col-span-2">
              <Input value={v.title} onChange={(e) => set("title", e.target.value)} placeholder={`e.g. ${def?.slug === "transport" ? "Vehicle for factory visit" : def?.slug === "stationery" ? "Monthly stationery for HR" : "Short summary of what you need"}`} maxLength={200} />
            </Field>
            <Field label="Detailed description" required error={errors.description} className="sm:col-span-2">
              <Textarea value={v.description} onChange={(e) => set("description", e.target.value)} placeholder="Explain what is needed, why, and any specifications." maxLength={5000} />
            </Field>
            {dyn.map((f) => (
              <DynamicInput key={f.key} f={f} value={details[f.key]} error={errors[`d.${f.key}`]} vehicles={vehicles} onChange={(val) => setDetails((d) => ({ ...d, [f.key]: val }))} />
            ))}
            {(cat.tracksInventory || ["printing", "events", "courier"].includes(cat.slug)) && (
              <Field label="Quantity" hint="Number of units needed">
                <Input type="number" min={0} value={v.quantity} onChange={(e) => set("quantity", e.target.value)} />
              </Field>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader icon={Paperclip} title="Supporting documents" description="Quotations, photos, approvals (PDF, images, Word, Excel · max 10 MB each)" />
          <div className="p-5">
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-neutral-200 px-6 py-8 text-center transition hover:border-neutral-400 hover:bg-neutral-50">
              <FileUp className="size-6 text-neutral-400" />
              <span className="mt-2 text-sm font-medium text-neutral-800">Click to attach files</span>
              <span className="text-xs text-neutral-500">You can select several files</span>
              <input
                type="file"
                multiple
                accept={ALLOWED}
                className="sr-only"
                onChange={(e) => {
                  const list = Array.from(e.target.files ?? []);
                  const ok = list.filter((f) => {
                    if (f.size > 10 * 1024 * 1024) {
                      toast.error(`${f.name} is larger than 10 MB`);
                      return false;
                    }
                    return true;
                  });
                  setFiles((x) => [...x, ...ok]);
                  e.target.value = "";
                }}
              />
            </label>
            {files.length > 0 && (
              <ul className="mt-3 divide-y divide-neutral-100 rounded-xl border border-neutral-200">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <Paperclip className="size-4 text-neutral-400" />
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                    <span className="text-xs text-neutral-400">{(f.size / 1024).toFixed(0)} KB</span>
                    <button type="button" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} className="text-neutral-400 hover:text-red-600" aria-label="Remove file">
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader title="Request details" />
          <div className="space-y-4 p-5">
            <Field label="Requested by">
              <Input value={user.name} disabled />
            </Field>
            <Field label="Concern" required error={errors.concernId}>
              <Select value={v.concernId} onChange={(e) => set("concernId", e.target.value)} disabled={!user.canPickConcern && !!user.concernId}>
                <option value="">Select concern…</option>
                {concerns.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Department">
              <Select value={v.departmentId} onChange={(e) => set("departmentId", e.target.value)}>
                <option value="">Select department…</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Estimated budget (৳)" required error={errors.estimatedBudget}>
              <Input type="number" min={0} step="any" inputMode="decimal" value={v.estimatedBudget} onChange={(e) => set("estimatedBudget", e.target.value)} placeholder="0" />
            </Field>
            <Field label="Required by">
              <Input type="date" value={v.requiredDate} onChange={(e) => set("requiredDate", e.target.value)} />
            </Field>
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-neutral-700">Priority</p>
              <div className="grid grid-cols-2 gap-2">
                {PRIORITIES.map((p) => (
                  <button
                    type="button"
                    key={p.v}
                    onClick={() => set("priority", p.v)}
                    className={cn(
                      "rounded-xl border px-3 py-2 text-left transition",
                      v.priority === p.v ? (p.v === "URGENT" ? "border-red-600 bg-red-600 text-white" : "border-neutral-950 bg-neutral-950 text-white") : "border-neutral-200 hover:border-neutral-400",
                    )}
                  >
                    <span className="flex items-center gap-1 text-sm font-semibold">
                      {v.priority === p.v && <Check className="size-3.5" />} {p.l}
                    </span>
                    <span className={cn("block text-[11px]", v.priority === p.v ? "text-white/70" : "text-neutral-500")}>{p.d}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-2 border-t border-neutral-100 p-5">
            <Button type="submit" size="lg" loading={busy}>
              <Send /> {initial ? "Save changes" : "Submit request"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => router.back()} disabled={busy}>
              <X /> Cancel
            </Button>
          </div>
        </Card>
      </div>
    </form>
  );
}

function DynamicInput({ f, value, onChange, error, vehicles }: { f: DynField; value: string | number | undefined; onChange: (v: string) => void; error?: string; vehicles: { id: string; label: string }[] }) {
  const val = value === undefined || value === null ? "" : String(value);
  const full = f.type === "textarea";
  return (
    <Field label={f.label} required={f.required && !f.processing} error={error} className={full ? "sm:col-span-2" : undefined} hint={f.processing ? "Filled in by the administration team" : undefined}>
      {f.type === "select" ? (
        <Select value={val} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select…</option>
          {f.options!.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </Select>
      ) : f.type === "vehicle" ? (
        <Select value={val} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select vehicle…</option>
          {vehicles.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </Select>
      ) : f.type === "textarea" ? (
        <Textarea value={val} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} />
      ) : (
        <Input type={f.type === "datetime" ? "datetime-local" : f.type === "number" ? "number" : f.type === "date" ? "date" : "text"} min={f.type === "number" ? 0 : undefined} value={val} onChange={(e) => onChange(e.target.value)} placeholder={f.placeholder} />
      )}
    </Field>
  );
}

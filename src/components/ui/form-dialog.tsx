"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "./modal";
import { Button } from "./button";
import { Field, Input, Select, Textarea } from "./field";
import { useToast } from "./toast";
import { api, cn } from "@/lib/client";

export type FormFieldType = "text" | "email" | "password" | "number" | "date" | "month" | "select" | "textarea" | "checkbox" | "checkgroup";

export interface FormField {
  name: string;
  label: string;
  type?: FormFieldType;
  required?: boolean;
  options?: { value: string; label: string }[];
  placeholder?: string;
  hint?: string;
  full?: boolean;
  step?: string;
  showIf?: (v: Record<string, unknown>) => boolean;
}

export function FormDialog({
  open,
  onClose,
  title,
  description,
  icon,
  fields,
  initial,
  endpoint,
  method = "POST",
  submitLabel = "Save",
  successMessage = "Saved successfully",
  transform,
  onDone,
  size = "lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  fields: FormField[];
  initial?: Record<string, unknown>;
  endpoint: string;
  method?: "POST" | "PATCH" | "PUT";
  submitLabel?: string;
  successMessage?: string;
  transform?: (v: Record<string, unknown>) => Record<string, unknown>;
  onDone?: (result: unknown) => void;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const router = useRouter();
  const toast = useToast();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      const init: Record<string, unknown> = {};
      for (const f of fields) init[f.name] = initial?.[f.name] ?? (f.type === "checkbox" ? false : f.type === "checkgroup" ? [] : "");
      setValues(init);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (k: string, v: unknown) => setValues((x) => ({ ...x, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    for (const f of fields) {
      if (f.showIf && !f.showIf(values)) continue;
      if (f.required && (values[f.name] === "" || values[f.name] === undefined || values[f.name] === null)) {
        setError(`${f.label} is required`);
        return;
      }
    }
    setBusy(true);
    try {
      const body = transform ? transform(values) : values;
      const res = await api(endpoint, { method, body });
      toast.success(successMessage);
      onClose();
      onDone?.(res);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      icon={icon}
      size={size}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="form-dialog" loading={busy}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id="form-dialog" onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
        {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-inset ring-red-200 sm:col-span-2">{error}</div>}
        {fields.map((f) => {
          if (f.showIf && !f.showIf(values)) return null;
          const v = values[f.name];
          const full = f.full || f.type === "textarea" || f.type === "checkgroup";
          if (f.type === "checkbox")
            return (
              <label key={f.name} className={cn("flex items-center gap-2.5 rounded-xl border border-neutral-200 px-3.5 py-2.5 text-sm", full && "sm:col-span-2")}>
                <input type="checkbox" checked={!!v} onChange={(e) => set(f.name, e.target.checked)} className="size-4 accent-neutral-900" />
                <span className="font-medium text-neutral-800">{f.label}</span>
              </label>
            );
          if (f.type === "checkgroup") {
            const arr = (v as string[]) ?? [];
            return (
              <div key={f.name} className="sm:col-span-2">
                <p className="mb-1.5 text-[13px] font-medium text-neutral-700">{f.label}</p>
                {f.hint && <p className="mb-2 text-xs text-neutral-500">{f.hint}</p>}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {f.options?.map((o) => (
                    <label key={o.value} className="flex items-center gap-2.5 rounded-xl border border-neutral-200 px-3 py-2 text-sm hover:bg-neutral-50">
                      <input
                        type="checkbox"
                        className="size-4 accent-neutral-900"
                        checked={arr.includes(o.value)}
                        onChange={(e) => set(f.name, e.target.checked ? [...arr, o.value] : arr.filter((x) => x !== o.value))}
                      />
                      {o.label}
                    </label>
                  ))}
                </div>
              </div>
            );
          }
          return (
            <Field key={f.name} label={f.label} required={f.required} hint={f.hint} className={cn(full && "sm:col-span-2")}>
              {f.type === "select" ? (
                <Select value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)}>
                  <option value="">{f.placeholder ?? "Select…"}</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </Select>
              ) : f.type === "textarea" ? (
                <Textarea value={String(v ?? "")} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder} />
              ) : (
                <Input
                  type={f.type ?? "text"}
                  value={String(v ?? "")}
                  step={f.step ?? (f.type === "number" ? "any" : undefined)}
                  min={f.type === "number" ? 0 : undefined}
                  onChange={(e) => set(f.name, e.target.value)}
                  placeholder={f.placeholder}
                  autoComplete={f.type === "password" ? "new-password" : undefined}
                />
              )}
            </Field>
          );
        })}
      </form>
    </Modal>
  );
}

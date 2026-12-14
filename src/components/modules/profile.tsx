"use client";
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";

export function PasswordForm() {
  const toast = useToast();
  const [v, setV] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      id="password"
      className="grid gap-4 p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr(null);
        if (v.next !== v.confirm) return setErr("New passwords do not match");
        setBusy(true);
        try {
          await api("/api/profile/password", { body: { current: v.current, next: v.next } });
          toast.success("Password changed");
          setV({ current: "", next: "", confirm: "" });
        } catch (e2) {
          setErr((e2 as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {err && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-inset ring-red-200">{err}</div>}
      <Field label="Current password"><Input type="password" autoComplete="current-password" value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} /></Field>
      <Field label="New password" hint="At least 8 characters with a letter and a number"><Input type="password" autoComplete="new-password" value={v.next} onChange={(e) => setV({ ...v, next: e.target.value })} /></Field>
      <Field label="Confirm new password"><Input type="password" autoComplete="new-password" value={v.confirm} onChange={(e) => setV({ ...v, confirm: e.target.value })} /></Field>
      <div><Button type="submit" loading={busy}><KeyRound /> Change password</Button></div>
    </form>
  );
}

"use client";
import { useState } from "react";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { api } from "@/lib/client";

const DEMO = [
  { role: "Admin", email: "admin@p2p.local" },
  { role: "Manager", email: "manager@p2p.local" },
  { role: "Executive", email: "executive@p2p.local" },
];

export function LoginForm({ demo }: { demo: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api("/api/auth/login", { body: { email, password } });
      window.location.href = "/";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <form onSubmit={submit} className="mt-8 space-y-4">
        {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-inset ring-red-200">{error}</div>}
        <Field label="Email address">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="you@company.com" required autoFocus />
        </Field>
        <Field label="Password">
          <div className="relative">
            <Input type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" placeholder="••••••••" required className="pr-10" />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={busy}>
          <LogIn /> Sign in
        </Button>
      </form>
      {demo && (
        <div className="mt-8 rounded-2xl border border-dashed border-neutral-300 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Demo environment</p>
          <p className="mt-1 text-xs text-neutral-500">
            Password for all demo accounts: <code className="rounded bg-neutral-100 px-1 font-semibold text-neutral-800">Demo@1234</code>
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {DEMO.map((d) => (
              <button
                key={d.email}
                type="button"
                onClick={() => {
                  setEmail(d.email);
                  setPassword("Demo@1234");
                }}
                className="rounded-xl bg-neutral-100 px-2 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-950 hover:text-white"
              >
                {d.role}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

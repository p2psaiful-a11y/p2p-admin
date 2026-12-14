import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";
import { BarChart3, ShieldCheck, Workflow } from "lucide-react";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  const demo = process.env.DEMO_MODE === "true";
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-neutral-950 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px]" />
        <div className="relative flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-white text-sm font-black tracking-tighter text-neutral-950">P2P</div>
          <div>
            <p className="text-lg font-semibold">P2P Admin</p>
            <p className="text-xs text-neutral-400">P2P Administration</p>
          </div>
        </div>
        <div className="relative mt-auto max-w-lg">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">Every administrative requirement, across every concern, in one place.</h1>
          <p className="mt-4 text-neutral-400">Submit, approve, process and track requests, expenses, vendors, vehicles and stock with full accountability.</p>
          <div className="mt-10 grid grid-cols-3 gap-4">
            {[
              { icon: Workflow, t: "Request workflow", d: "Submit → review → process → complete" },
              { icon: BarChart3, t: "Live analytics", d: "Concern & category-wise spend" },
              { icon: ShieldCheck, t: "Accountability", d: "Every action is logged" },
            ].map((f) => (
              <div key={f.t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <f.icon className="size-5 text-white" />
                <p className="mt-3 text-sm font-medium">{f.t}</p>
                <p className="mt-1 text-xs text-neutral-500">{f.d}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center bg-white p-6 sm:p-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="grid size-10 place-items-center rounded-xl bg-neutral-950 text-xs font-black text-white">P2P</div>
            <p className="text-lg font-semibold">P2P Admin</p>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Welcome back</h2>
          <p className="mt-1 text-sm text-neutral-500">Sign in to your account to continue.</p>
          <LoginForm demo={demo} />
        </div>
      </div>
    </div>
  );
}

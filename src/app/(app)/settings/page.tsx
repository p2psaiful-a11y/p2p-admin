import Link from "next/link";
import { Settings, SlidersHorizontal, LayoutGrid, ShieldCheck, Database, Users } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { SettingsForm, CategoryToggles } from "@/components/modules/settings";
import { getSettings } from "@/lib/settings";
import { PERMISSIONS, EXECUTIVE_CONFIGURABLE } from "@/lib/permissions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requirePage("settings.manage");
  const [s, cats] = await Promise.all([getSettings(), prisma.category.findMany({ orderBy: { sortOrder: "asc" } })]);
  return (
    <>
      <PageHeader icon={Settings} title="Settings" description="System configuration — Admin only" />
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <CardHeader icon={SlidersHorizontal} title="General" description="Timezone: Asia/Dhaka · Currency: BDT (৳) · Language: English" />
            <SettingsForm initial={{ companyName: s.companyName, pendingAlertDays: s.pendingAlertDays, billDueAlertDays: s.billDueAlertDays, pettyCashLowBalance: s.pettyCashLowBalance }} />
          </Card>
          <Card>
            <CardHeader icon={ShieldCheck} title="Role permissions" description="Enforced on the server for every page and API call" />
            <div className="space-y-4 p-5 text-sm">
              <div>
                <p className="font-semibold">Admin</p>
                <p className="text-neutral-600">Full access including users, concerns, settings and the activity log.</p>
              </div>
              <div>
                <p className="font-semibold">Manager</p>
                <p className="text-neutral-600">Everything except user administration, concerns and system settings. An approval limit can be set per manager.</p>
              </div>
              <div>
                <p className="font-semibold">Executive</p>
                <p className="text-neutral-600">Submit requests, see own requests, upload documents. Admin can grant extra permissions per user:</p>
                <ul className="mt-2 grid gap-1 text-neutral-600 sm:grid-cols-2">
                  {EXECUTIVE_CONFIGURABLE.map((p) => (
                    <li key={p}>• {PERMISSIONS[p]}</li>
                  ))}
                </ul>
                <Link href="/users" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-2 hover:underline"><Users className="size-4" /> Manage user permissions</Link>
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader icon={Database} title="Data & backup" />
            <div className="space-y-2 p-5 text-sm text-neutral-600">
              <p>All data is stored in PostgreSQL; uploaded files are stored in the <code className="rounded bg-neutral-100 px-1">UPLOAD_DIR</code> folder.</p>
              <p>Run <code className="rounded bg-neutral-100 px-1">npm run backup</code> on the server to create a full database + files backup, and <code className="rounded bg-neutral-100 px-1">npm run restore</code> to restore. See README → Backup & restore.</p>
            </div>
          </Card>
        </div>
        <Card className="h-fit">
          <CardHeader icon={LayoutGrid} title="Administration categories" description="Rename or switch off categories. Inactive ones are hidden from new requests." />
          <CategoryToggles rows={cats.map((c) => ({ id: c.id, code: c.code, name: c.name, icon: c.icon, isActive: c.isActive }))} />
        </Card>
      </div>
    </>
  );
}

import { KeyRound, ShieldCheck, UserRound } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, KV } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { PasswordForm } from "@/components/modules/profile";
import { PERMISSIONS, ROLE_LABEL } from "@/lib/permissions";
import { bdt } from "@/lib/format";

export const metadata = { title: "My profile" };

export default async function ProfilePage() {
  const user = await requirePage();
  return (
    <>
      <PageHeader icon={UserRound} title="My profile" description="Your account details and permissions" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card>
            <CardHeader icon={UserRound} title="Account" />
            <dl className="grid grid-cols-2 gap-4 p-5">
              <KV label="Name">{user.name}</KV>
              <KV label="Email">{user.email}</KV>
              <KV label="Role">{ROLE_LABEL[user.role]}</KV>
              <KV label="Designation">{user.designation ?? "—"}</KV>
              <KV label="Concern">{user.concern?.name ?? "All concerns"}</KV>
              <KV label="Department">{user.department?.name ?? "—"}</KV>
              {user.role === "MANAGER" && <KV label="Approval limit">{user.approvalLimit !== null ? bdt(user.approvalLimit) : "No limit"}</KV>}
            </dl>
          </Card>
          <Card>
            <CardHeader icon={KeyRound} title="Change password" />
            <PasswordForm />
          </Card>
        </div>
        <Card className="h-fit">
          <CardHeader icon={ShieldCheck} title="What you can do" />
          <div className="flex flex-wrap gap-2 p-5">
            {[...user.perms].map((p) => (
              <Badge key={p}>{PERMISSIONS[p]}</Badge>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

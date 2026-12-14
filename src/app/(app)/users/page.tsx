import { Building2, FolderTree, Users } from "lucide-react";
import { redirect } from "next/navigation";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader, Tabs } from "@/components/ui/misc";
import { AddConcernButton, AddDeptButton, AddUserButton, ConcernsTable, DeptTable, UsersTable } from "@/components/modules/users";
import { EXECUTIVE_CONFIGURABLE, PERMISSIONS } from "@/lib/permissions";

export const metadata = { title: "Users & Concerns" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string }> }) {
  const sp = await searchParams;
  const user = await requirePage();
  const canUsers = user.perms.has("users.manage");
  const canConcerns = user.perms.has("concerns.manage");
  if (!canUsers && !canConcerns) redirect("/?denied=1");
  const tab = sp.tab === "concerns" || !canUsers ? "concerns" : "users";
  const [concerns, depts] = await Promise.all([
    prisma.concern.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { users: true, requests: true } } } }),
    prisma.department.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { users: true } } } }),
  ]);
  const concernOpts = concerns.map((c) => ({ id: c.id, name: c.name }));
  const deptOpts = depts.map((d) => ({ id: d.id, name: d.name }));
  const perms = EXECUTIVE_CONFIGURABLE.map((p) => ({ value: p, label: PERMISSIONS[p] }));

  let body: React.ReactNode;
  let actions: React.ReactNode;
  if (tab === "users") {
    const users = await prisma.user.findMany({ orderBy: [{ role: "asc" }, { name: "asc" }], include: { concern: true, department: true } });
    actions = <AddUserButton concerns={concernOpts} depts={deptOpts} perms={perms} />;
    body = (
      <Card>
        <UsersTable
          initialQuery={sp.q}
          concerns={concernOpts}
          depts={deptOpts}
          perms={perms}
          rows={users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone, designation: u.designation, isActive: u.isActive, permissions: u.permissions, approvalLimit: u.approvalLimit === null ? null : Number(u.approvalLimit), concernId: u.concernId, concern: u.concern?.name ?? null, departmentId: u.departmentId, department: u.department?.name ?? null, lastLoginAt: u.lastLoginAt?.toISOString() ?? null, isSelf: u.id === user.id }))}
        />
      </Card>
    );
  } else {
    const spend = await prisma.expense.groupBy({ by: ["concernId"], _sum: { amount: true } });
    actions = canConcerns ? <AddConcernButton /> : null;
    body = (
      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader icon={Building2} title="Concerns" description="Business units that submit requirements. Names are editable; deactivate instead of deleting." />
          <ConcernsTable rows={concerns.map((c) => ({ id: c.id, name: c.name, code: c.code, description: c.description, address: c.address, isActive: c.isActive, users: c._count.users, requests: c._count.requests, spend: Number(spend.find((s) => s.concernId === c.id)?._sum.amount ?? 0) }))} />
        </Card>
        <Card>
          <CardHeader icon={FolderTree} title="Departments" action={canConcerns ? <AddDeptButton /> : undefined} />
          <DeptTable rows={depts.map((d) => ({ id: d.id, name: d.name, isActive: d.isActive, users: d._count.users }))} />
        </Card>
      </div>
    );
  }
  return (
    <>
      <PageHeader icon={Users} title="Users & Concerns" description="Manage accounts, roles, permissions, concerns and departments" actions={actions} />
      <Tabs
        active={tab}
        tabs={[
          ...(canUsers ? [{ key: "users", label: "Users", icon: Users, href: "/users" }] : []),
          { key: "concerns", label: "Concerns & departments", icon: Building2, href: "/users?tab=concerns" },
        ]}
      />
      {body}
    </>
  );
}

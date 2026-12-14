"use client";
import { Receipt, ArrowDownCircle, ArrowUpCircle, Lightbulb, Smartphone, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { FormButton } from "@/components/ui/form-button";
import { FormDialog } from "@/components/ui/form-dialog";
import { DataTable } from "@/components/ui/data-table";
import { Badge, PayBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RowActions } from "./row-actions";
import { PAYMENT_METHODS, PAY_STATUS, opts, type Opt } from "./common";
import { bdt, fmtDate, isoDate } from "@/lib/format";
import { cn } from "@/lib/cn";

export function AddExpenseButton({ concerns, categories, vendors, defaultOpen }: { concerns: Opt[]; categories: Opt[]; vendors: Opt[]; defaultOpen?: boolean }) {
  return (
    <FormButton
      defaultOpen={defaultOpen}
      title="Record an expense"
      description="Administrative expense not linked to a module record"
      icon={Receipt}
      endpoint="/api/expenses"
      successMessage="Expense recorded"
      initial={{ expenseDate: isoDate(new Date()), paymentStatus: "PAID", paymentMethod: "Bank Transfer" }}
      fields={[
        { name: "description", label: "Description", required: true, full: true },
        { name: "amount", label: "Amount (৳)", type: "number", required: true },
        { name: "expenseDate", label: "Expense date", type: "date", required: true },
        { name: "concernId", label: "Concern", type: "select", required: true, options: opts(concerns) },
        { name: "categoryId", label: "Category", type: "select", required: true, options: opts(categories) },
        { name: "vendorId", label: "Vendor", type: "select", options: opts(vendors), placeholder: "No vendor" },
        { name: "paymentMethod", label: "Payment method", type: "select", options: PAYMENT_METHODS },
        { name: "paymentStatus", label: "Payment status", type: "select", required: true, options: PAY_STATUS },
      ]}
    >
      <Receipt /> Add expense
    </FormButton>
  );
}

export function ExpenseRowActions({ id, description, paymentStatus, paymentMethod, vendorId, vendors, deletable }: { id: string; description: string; paymentStatus: string; paymentMethod: string | null; vendorId: string | null; vendors: Opt[]; deletable: boolean }) {
  return (
    <RowActions
      edit={{
        title: "Update expense",
        icon: Receipt,
        endpoint: `/api/expenses/${id}`,
        initial: { description, paymentStatus, paymentMethod: paymentMethod ?? "", vendorId: vendorId ?? "" },
        fields: [
          { name: "description", label: "Description", required: true, full: true },
          { name: "paymentStatus", label: "Payment status", type: "select", required: true, options: PAY_STATUS },
          { name: "paymentMethod", label: "Payment method", type: "select", options: PAYMENT_METHODS.filter((m) => m.value !== "Petty Cash") },
          { name: "vendorId", label: "Vendor", type: "select", options: opts(vendors), placeholder: "No vendor" },
        ],
      }}
      del={deletable ? { endpoint: `/api/expenses/${id}`, label: "expense" } : undefined}
    />
  );
}

// ── Petty cash ──
export interface PettyRow { id: string; date: string; type: string; description: string; concern: string; amount: number; balance: number; by: string; tracking: string | null }

export function PettyCashTools({ concerns, categories }: { concerns: Opt[]; categories: Opt[] }) {
  return (
    <>
      <FormButton
        variant="secondary"
        title="Receive petty cash fund"
        icon={ArrowDownCircle}
        endpoint="/api/petty-cash"
        successMessage="Fund added to petty cash"
        initial={{ txnDate: isoDate(new Date()), description: "Petty cash fund from Accounts" }}
        transform={(v) => ({ ...v, type: "FUND_IN" })}
        fields={[
          { name: "amount", label: "Amount (৳)", type: "number", required: true },
          { name: "txnDate", label: "Date", type: "date", required: true },
          { name: "description", label: "Description", required: true, full: true },
        ]}
      >
        <ArrowDownCircle /> Add fund
      </FormButton>
      <FormButton
        title="Petty cash expense"
        icon={ArrowUpCircle}
        endpoint="/api/petty-cash"
        successMessage="Petty cash expense recorded"
        initial={{ txnDate: isoDate(new Date()) }}
        transform={(v) => ({ ...v, type: "EXPENSE" })}
        fields={[
          { name: "description", label: "Expense description", required: true, full: true },
          { name: "amount", label: "Amount (৳)", type: "number", required: true },
          { name: "txnDate", label: "Expense date", type: "date", required: true },
          { name: "concernId", label: "Concern", type: "select", required: true, options: opts(concerns) },
          { name: "categoryId", label: "Category", type: "select", options: opts(categories), placeholder: "Petty Cash Management" },
        ]}
      >
        <ArrowUpCircle /> Record spending
      </FormButton>
    </>
  );
}

export function PettyCashTable({ rows }: { rows: PettyRow[] }) {
  return (
    <DataTable
      rows={rows}
      pageSize={15}
      searchText={(r) => `${r.description} ${r.concern} ${r.by} ${r.tracking ?? ""}`}
      filters={[{ key: "type", label: "Type", options: [{ value: "FUND_IN", label: "Fund in" }, { value: "EXPENSE", label: "Expense" }, { value: "REFUND", label: "Refund" }], match: (r, v) => r.type === v }]}
      empty={{ title: "No petty cash transactions yet", message: "Add a fund to start the ledger." }}
      columns={[
        { key: "date", label: "Date", sortValue: (r) => r.date, render: (r) => fmtDate(r.date) },
        { key: "description", label: "Description", render: (r) => <span className="font-medium text-neutral-900">{r.description}{r.tracking && <span className="ml-1 font-mono text-xs text-neutral-400">{r.tracking}</span>}</span> },
        { key: "concern", label: "Concern", hideOnMobile: true },
        { key: "in", label: "Cash in", align: "right", sortValue: (r) => (r.type !== "EXPENSE" ? r.amount : 0), render: (r) => (r.type !== "EXPENSE" ? <span className="font-medium text-emerald-700">+{bdt(r.amount)}</span> : "") },
        { key: "out", label: "Cash out", align: "right", sortValue: (r) => (r.type === "EXPENSE" ? r.amount : 0), render: (r) => (r.type === "EXPENSE" ? <span className="font-medium">−{bdt(r.amount)}</span> : "") },
        { key: "balance", label: "Balance", align: "right", render: (r) => <span className="font-semibold">{bdt(r.balance)}</span> },
        { key: "by", label: "Entered by", hideOnMobile: true },
      ]}
    />
  );
}

// ── Utilities ──
export interface BillRow { id: string; utilityType: string; concern: string; concernId: string; provider: string; accountNo: string | null; billMonth: string; amount: number; dueDate: string; paidDate: string | null; status: string; overdue: boolean; dueSoon: boolean }
const UTIL = ["ELECTRICITY", "GAS", "WATER", "INTERNET", "TELEPHONE", "OTHER"].map((u) => ({ value: u, label: u.charAt(0) + u.slice(1).toLowerCase() }));

export function AddBillButton({ concerns, vendors }: { concerns: Opt[]; vendors: Opt[] }) {
  return (
    <FormButton
      title="Add utility bill"
      icon={Lightbulb}
      endpoint="/api/utility-bills"
      successMessage="Bill saved"
      initial={{ status: "UNPAID", billMonth: isoDate(new Date()).slice(0, 7) }}
      fields={[
        { name: "utilityType", label: "Utility", type: "select", required: true, options: UTIL },
        { name: "concernId", label: "Concern", type: "select", required: true, options: opts(concerns) },
        { name: "billMonth", label: "Bill month", type: "month", required: true },
        { name: "amount", label: "Bill amount (৳)", type: "number", required: true },
        { name: "dueDate", label: "Due date", type: "date", required: true },
        { name: "vendorId", label: "Provider", type: "select", options: opts(vendors), placeholder: "Select provider" },
        { name: "accountNo", label: "Account / meter no." },
        { name: "status", label: "Payment status", type: "select", required: true, options: [{ value: "UNPAID", label: "Unpaid" }, { value: "PAID", label: "Paid" }] },
        { name: "paidDate", label: "Payment date", type: "date", showIf: (v) => v.status === "PAID" },
        { name: "paymentMethod", label: "Payment method", type: "select", options: PAYMENT_METHODS, showIf: (v) => v.status === "PAID" },
        { name: "notes", label: "Notes", type: "textarea" },
      ]}
    >
      <Lightbulb /> Add bill
    </FormButton>
  );
}

function PayBill({ id, amount }: { id: string; amount: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        <CheckCircle2 /> Pay
      </Button>
      <FormDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Pay bill · ${bdt(amount)}`}
        icon={CheckCircle2}
        size="md"
        endpoint={`/api/utility-bills/${id}`}
        method="PATCH"
        successMessage="Bill marked as paid and expense recorded"
        submitLabel="Mark as paid"
        initial={{ paidDate: isoDate(new Date()), paymentMethod: "Bank Transfer" }}
        transform={(v) => ({ ...v, action: "pay" })}
        fields={[
          { name: "paidDate", label: "Payment date", type: "date", required: true },
          { name: "paymentMethod", label: "Payment method", type: "select", options: PAYMENT_METHODS },
        ]}
      />
    </>
  );
}

export function BillsTable({ rows, canManage }: { rows: BillRow[]; canManage: boolean }) {
  return (
    <DataTable
      rows={rows}
      pageSize={15}
      searchText={(r) => `${r.concern} ${r.provider} ${r.accountNo ?? ""} ${r.utilityType}`}
      filters={[
        { key: "status", label: "Status", options: [{ value: "UNPAID", label: "Unpaid" }, { value: "PAID", label: "Paid" }, { value: "OVERDUE", label: "Overdue" }], match: (r, v) => (v === "OVERDUE" ? r.overdue : r.status === v) },
        { key: "type", label: "Utility", options: UTIL, match: (r, v) => r.utilityType === v },
        { key: "concern", label: "Concern", options: [...new Map(rows.map((r) => [r.concernId, r.concern])).entries()].map(([value, label]) => ({ value, label })), match: (r, v) => r.concernId === v },
      ]}
      rowClassName={(r) => (r.overdue ? "bg-red-50/40" : undefined)}
      empty={{ title: "No utility bills yet" }}
      columns={[
        { key: "billMonth", label: "Month", sortValue: (r) => r.billMonth, render: (r) => new Date(r.billMonth).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "Asia/Dhaka" }) },
        { key: "utilityType", label: "Utility", render: (r) => <span className="font-medium text-neutral-900">{r.utilityType.charAt(0) + r.utilityType.slice(1).toLowerCase()}</span> },
        { key: "concern", label: "Concern" },
        { key: "provider", label: "Provider", hideOnMobile: true },
        { key: "amount", label: "Amount", align: "right", render: (r) => <span className="font-medium">{bdt(r.amount)}</span> },
        { key: "dueDate", label: "Due", sortValue: (r) => r.dueDate, render: (r) => <span className={cn(r.overdue && "font-semibold text-red-600", r.dueSoon && "font-semibold text-amber-700")}>{fmtDate(r.dueDate)}</span> },
        { key: "status", label: "Status", render: (r) => (r.overdue ? <Badge className="bg-red-600 text-white ring-red-600">Overdue</Badge> : <PayBadge status={r.status} />) },
        {
          key: "actions",
          label: "",
          align: "right",
          render: (r) =>
            canManage ? (
              <div className="flex items-center justify-end gap-1">
                {r.status !== "PAID" && <PayBill id={r.id} amount={r.amount} />}
                <RowActions del={{ endpoint: `/api/utility-bills/${r.id}`, label: "bill", message: "The bill and its expense entry will be deleted." }} />
              </div>
            ) : r.paidDate ? (
              <span className="text-xs text-neutral-500">Paid {fmtDate(r.paidDate)}</span>
            ) : null,
        },
      ]}
    />
  );
}

// ── SIM ──
export interface SimRow { id: string; mobileNumber: string; operator: string; userId: string | null; user: string | null; concernId: string | null; concern: string | null; monthlyLimit: number; monthlyBill: number; assignedDate: string | null; status: string; notes: string | null }
const OPERATORS = ["Grameenphone", "Robi", "Banglalink", "Teletalk", "Airtel"].map((o) => ({ value: o, label: o }));
const SIM_STATUS = ["ACTIVE", "SUSPENDED", "RETURNED", "LOST"].map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase() }));

function simFields(users: Opt[], concerns: Opt[]) {
  return [
    { name: "mobileNumber", label: "Mobile number", required: true, placeholder: "01XXXXXXXXX" },
    { name: "operator", label: "Operator", type: "select" as const, required: true, options: OPERATORS },
    { name: "userId", label: "Assigned employee", type: "select" as const, options: opts(users), placeholder: "Not assigned (pool SIM)" },
    { name: "concernId", label: "Concern", type: "select" as const, options: opts(concerns) },
    { name: "monthlyLimit", label: "Monthly limit (৳)", type: "number" as const },
    { name: "monthlyBill", label: "Current monthly bill (৳)", type: "number" as const },
    { name: "assignedDate", label: "Assignment date", type: "date" as const },
    { name: "status", label: "Status", type: "select" as const, required: true, options: SIM_STATUS },
    { name: "notes", label: "Notes", type: "textarea" as const },
  ];
}

export function AddSimButton({ users, concerns }: { users: Opt[]; concerns: Opt[] }) {
  return (
    <FormButton title="Add SIM" icon={Smartphone} endpoint="/api/sims" successMessage="SIM saved" initial={{ status: "ACTIVE", assignedDate: isoDate(new Date()) }} fields={simFields(users, concerns)}>
      <Smartphone /> Add SIM
    </FormButton>
  );
}

export function SimTable({ rows, users, concerns, canManage }: { rows: SimRow[]; users: Opt[]; concerns: Opt[]; canManage: boolean }) {
  return (
    <DataTable
      rows={rows}
      pageSize={15}
      searchText={(r) => `${r.mobileNumber} ${r.user ?? ""} ${r.operator} ${r.concern ?? ""}`}
      filters={[
        { key: "status", label: "Status", options: SIM_STATUS, match: (r, v) => r.status === v },
        { key: "operator", label: "Operator", options: OPERATORS, match: (r, v) => r.operator === v },
      ]}
      empty={{ title: "No SIM cards registered" }}
      columns={[
        { key: "mobileNumber", label: "Number", render: (r) => <span className="font-mono font-medium text-neutral-900">{r.mobileNumber}</span> },
        { key: "operator", label: "Operator" },
        { key: "user", label: "Employee", render: (r) => r.user ?? <span className="text-neutral-400">Pool SIM</span> },
        { key: "concern", label: "Concern", hideOnMobile: true, render: (r) => r.concern ?? "—" },
        { key: "monthlyLimit", label: "Limit", align: "right", render: (r) => bdt(r.monthlyLimit, { decimals: false }) },
        { key: "monthlyBill", label: "Monthly bill", align: "right", render: (r) => <span className={cn(r.monthlyLimit > 0 && r.monthlyBill > r.monthlyLimit && "font-semibold text-red-600")}>{bdt(r.monthlyBill, { decimals: false })}</span> },
        { key: "assignedDate", label: "Assigned", hideOnMobile: true, render: (r) => fmtDate(r.assignedDate) },
        { key: "status", label: "Status", render: (r) => <Badge className={r.status === "ACTIVE" ? "bg-neutral-900 text-white ring-neutral-900" : r.status === "LOST" ? "bg-red-50 text-red-700 ring-red-200" : undefined}>{r.status.charAt(0) + r.status.slice(1).toLowerCase()}</Badge> },
        {
          key: "actions",
          label: "",
          render: (r) =>
            canManage ? (
              <RowActions
                edit={{ title: "Edit SIM", icon: Smartphone, endpoint: `/api/sims/${r.id}`, fields: simFields(users, concerns), initial: { ...r, userId: r.userId ?? "", concernId: r.concernId ?? "", assignedDate: r.assignedDate ? isoDate(r.assignedDate) : "", notes: r.notes ?? "" } }}
                del={{ endpoint: `/api/sims/${r.id}`, label: `SIM ${r.mobileNumber}` }}
              />
            ) : null,
        },
      ]}
    />
  );
}


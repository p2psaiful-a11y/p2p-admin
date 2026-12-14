"use client";
import { PackageMinus, Receipt } from "lucide-react";
import { FormButton } from "@/components/ui/form-button";
import { isoDate } from "@/lib/format";

const METHODS = ["Bank Transfer", "Cheque", "Cash", "bKash", "Nagad", "Card", "Petty Cash"].map((m) => ({ value: m, label: m }));

export function AddRequestExpense({ request, vendors }: { request: { id: string; trackingId: string; title: string; concernId: string; categoryId: string; vendorId: string | null }; vendors: { id: string; name: string }[] }) {
  return (
    <FormButton
      size="sm"
      variant="secondary"
      title="Record expense"
      description={`Linked to ${request.trackingId}`}
      icon={Receipt}
      endpoint="/api/expenses"
      successMessage="Expense recorded"
      initial={{ description: `${request.trackingId} – ${request.title}`, expenseDate: isoDate(new Date()), vendorId: request.vendorId ?? "", paymentStatus: "PAID", paymentMethod: "Bank Transfer" }}
      transform={(v) => ({ ...v, requestId: request.id, concernId: request.concernId, categoryId: request.categoryId })}
      fields={[
        { name: "description", label: "Description", required: true, full: true },
        { name: "amount", label: "Amount (৳)", type: "number", required: true },
        { name: "expenseDate", label: "Expense date", type: "date", required: true },
        { name: "vendorId", label: "Vendor", type: "select", options: vendors.map((v) => ({ value: v.id, label: v.name })), placeholder: "No vendor" },
        { name: "paymentMethod", label: "Payment method", type: "select", options: METHODS },
        { name: "paymentStatus", label: "Payment status", type: "select", required: true, options: [{ value: "PAID", label: "Paid" }, { value: "PARTIAL", label: "Partially paid" }, { value: "UNPAID", label: "Unpaid" }] },
      ]}
    >
      <Receipt /> Add expense
    </FormButton>
  );
}

export function IssueStock({ requestId, concernId, items }: { requestId: string; concernId: string; items: { id: string; name: string; qty: number; unit: string }[] }) {
  return (
    <FormButton
      size="sm"
      variant="secondary"
      title="Issue items from stock"
      icon={PackageMinus}
      endpoint="/api/inventory/movements"
      successMessage="Stock issued"
      transform={(v) => ({ ...v, type: "OUT", requestId, concernId })}
      fields={[
        { name: "itemId", label: "Item", type: "select", required: true, full: true, options: items.map((i) => ({ value: i.id, label: `${i.name} — ${i.qty} ${i.unit} available` })) },
        { name: "quantity", label: "Quantity", type: "number", required: true },
        { name: "note", label: "Note", placeholder: "Handed over to…" },
      ]}
    >
      <PackageMinus /> Issue from stock
    </FormButton>
  );
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownUp, PackagePlus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { FormButton } from "@/components/ui/form-button";
import { DataTable } from "@/components/ui/data-table";
import { Badge, PayBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { RowActions } from "./row-actions";
import { PAYMENT_METHODS, PAY_STATUS, opts, type Opt } from "./common";
import { api } from "@/lib/client";
import { bdt, fmtDate, fmtDateTime, isoDate } from "@/lib/format";
import { cn } from "@/lib/cn";

export interface ItemRow { id: string; name: string; sku: string; categoryId: string; category: string; unit: string; qty: number; reorderLevel: number; unitCost: number; isActive: boolean }

const itemFields = (cats: Opt[]) => [
  { name: "name", label: "Item name", required: true, full: true },
  { name: "sku", label: "Item code", required: true, placeholder: "e.g. ST-010" },
  { name: "categoryId", label: "Category", type: "select" as const, required: true, options: opts(cats) },
  { name: "unit", label: "Unit", required: true, placeholder: "pcs, box, ream…" },
  { name: "reorderLevel", label: "Low-stock level", type: "number" as const, required: true, hint: "Alert when stock falls to this level" },
  { name: "unitCost", label: "Unit cost (৳)", type: "number" as const, required: true },
  { name: "isActive", label: "Active item", type: "checkbox" as const },
];

export function AddItemButton({ categories }: { categories: Opt[] }) {
  return (
    <FormButton variant="secondary" title="Add stock item" icon={PackagePlus} endpoint="/api/inventory/items" successMessage="Item added" initial={{ unit: "pcs", reorderLevel: "5", unitCost: "0", isActive: true }} fields={itemFields(categories)}>
      <PackagePlus /> Add item
    </FormButton>
  );
}

export function StockMoveButton({ items, concerns }: { items: ItemRow[]; concerns: Opt[] }) {
  return (
    <FormButton
      variant="secondary"
      title="Stock movement"
      description="Issue items to a concern, receive stock, or correct a count"
      icon={ArrowDownUp}
      endpoint="/api/inventory/movements"
      successMessage="Stock updated"
      initial={{ type: "OUT" }}
      transform={(v) => ({ ...v, quantity: Number(v.quantity) })}
      fields={[
        { name: "type", label: "Movement", type: "select", required: true, options: [{ value: "OUT", label: "Issue (stock out)" }, { value: "IN", label: "Receive (stock in, no purchase)" }, { value: "ADJUST", label: "Adjust (+/− correction)" }] },
        { name: "itemId", label: "Item", type: "select", required: true, options: items.filter((i) => i.isActive).map((i) => ({ value: i.id, label: `${i.name} (${i.qty} ${i.unit})` })) },
        { name: "quantity", label: "Quantity", type: "number", required: true, hint: "For adjustments use a negative number to reduce" },
        { name: "concernId", label: "Concern", type: "select", options: opts(concerns), hint: "Required when issuing" },
        { name: "note", label: "Note", type: "textarea" },
      ]}
    >
      <ArrowDownUp /> Stock in / out
    </FormButton>
  );
}

export function ItemsTable({ rows, categories, canManage, initialQuery }: { rows: ItemRow[]; categories: Opt[]; canManage: boolean; initialQuery?: string }) {
  return (
    <DataTable
      rows={rows}
      initialQuery={initialQuery}
      pageSize={15}
      searchText={(r) => `${r.name} ${r.sku} ${r.category}`}
      filters={[
        { key: "cat", label: "Category", options: categories.map((c) => ({ value: c.id, label: c.name })), match: (r, v) => r.categoryId === v },
        { key: "stock", label: "Stock", options: [{ value: "low", label: "Low stock" }, { value: "out", label: "Out of stock" }, { value: "ok", label: "In stock" }], match: (r, v) => (v === "low" ? r.qty <= r.reorderLevel : v === "out" ? r.qty === 0 : r.qty > r.reorderLevel) },
      ]}
      rowClassName={(r) => (r.qty <= r.reorderLevel && r.isActive ? "bg-amber-50/40" : undefined)}
      empty={{ title: "No stock items yet" }}
      columns={[
        { key: "name", label: "Item", render: (r) => <span><span className="block font-medium text-neutral-900">{r.name}</span><span className="text-xs text-neutral-500">{r.sku}</span></span> },
        { key: "category", label: "Category", hideOnMobile: true },
        {
          key: "qty",
          label: "Available",
          align: "right",
          render: (r) => (
            <span className="inline-flex items-center gap-2">
              {r.qty <= r.reorderLevel && <Badge className={r.qty === 0 ? "bg-red-600 text-white ring-red-600" : "bg-amber-100 text-amber-800 ring-amber-200"}>{r.qty === 0 ? "Out" : "Low"}</Badge>}
              <span className="font-semibold">{r.qty}</span> <span className="text-xs text-neutral-500">{r.unit}</span>
            </span>
          ),
        },
        { key: "reorderLevel", label: "Low level", align: "right", hideOnMobile: true },
        { key: "unitCost", label: "Unit cost", align: "right", render: (r) => bdt(r.unitCost) },
        { key: "value", label: "Stock value", align: "right", sortValue: (r) => r.qty * r.unitCost, render: (r) => bdt(r.qty * r.unitCost, { decimals: false }) },
        {
          key: "actions",
          label: "",
          render: (r) =>
            canManage ? (
              <RowActions edit={{ title: "Edit item", icon: PackagePlus, endpoint: `/api/inventory/items/${r.id}`, fields: itemFields(categories), initial: { ...r, reorderLevel: String(r.reorderLevel), unitCost: String(r.unitCost) } }} del={{ endpoint: `/api/inventory/items/${r.id}`, label: r.name, message: "Items with stock history cannot be deleted; deactivate them instead." }} />
            ) : null,
        },
      ]}
    />
  );
}

export interface MoveRow { id: string; date: string; item: string; unit: string; type: string; quantity: number; balance: number; concern: string; note: string; by: string }
export function MovesTable({ rows }: { rows: MoveRow[] }) {
  return (
    <DataTable
      rows={rows}
      pageSize={15}
      searchText={(r) => `${r.item} ${r.concern} ${r.note} ${r.by}`}
      filters={[{ key: "type", label: "Type", options: [{ value: "IN", label: "Stock in" }, { value: "OUT", label: "Issued" }, { value: "ADJUST", label: "Adjustment" }], match: (r, v) => r.type === v }]}
      empty={{ title: "No stock movements yet" }}
      columns={[
        { key: "date", label: "Date", render: (r) => fmtDateTime(r.date) },
        { key: "item", label: "Item", render: (r) => <span className="font-medium text-neutral-900">{r.item}</span> },
        { key: "type", label: "Type", render: (r) => <Badge className={r.type === "IN" ? "bg-neutral-900 text-white ring-neutral-900" : r.type === "OUT" ? undefined : "bg-amber-50 text-amber-800 ring-amber-200"}>{r.type === "IN" ? "Stock in" : r.type === "OUT" ? "Issued" : "Adjusted"}</Badge> },
        { key: "quantity", label: "Qty", align: "right", render: (r) => <span className={cn("font-semibold", r.type === "OUT" && "text-neutral-500")}>{r.type === "OUT" ? "−" : r.quantity > 0 ? "+" : ""}{Math.abs(r.quantity)} {r.unit}</span> },
        { key: "balance", label: "Balance", align: "right" },
        { key: "concern", label: "Concern", hideOnMobile: true },
        { key: "note", label: "Note", hideOnMobile: true },
        { key: "by", label: "By", hideOnMobile: true },
      ]}
    />
  );
}

export interface PurchaseRow { id: string; refNo: string; date: string; vendor: string; concern: string; category: string; items: string; total: number; paymentStatus: string; request: { id: string; trackingId: string } | null; by: string }
export function PurchasesTable({ rows }: { rows: PurchaseRow[] }) {
  return (
    <DataTable
      rows={rows}
      pageSize={15}
      searchText={(r) => `${r.refNo} ${r.vendor} ${r.items} ${r.request?.trackingId ?? ""}`}
      empty={{ title: "No purchases yet" }}
      columns={[
        { key: "date", label: "Date", render: (r) => fmtDate(r.date) },
        { key: "refNo", label: "Purchase", render: (r) => <span><span className="block font-medium text-neutral-900">{r.refNo}</span><span className="line-clamp-1 max-w-[320px] text-xs text-neutral-500">{r.items}</span></span> },
        { key: "vendor", label: "Vendor" },
        { key: "concern", label: "Concern", hideOnMobile: true },
        { key: "request", label: "Request", hideOnMobile: true, render: (r) => (r.request ? <a className="font-mono text-xs hover:underline" href={`/requests/${r.request.id}`}>{r.request.trackingId}</a> : "—") },
        { key: "paymentStatus", label: "Payment", render: (r) => <PayBadge status={r.paymentStatus} /> },
        { key: "total", label: "Total", align: "right", render: (r) => <span className="font-semibold">{bdt(r.total)}</span> },
      ]}
    />
  );
}

/** Multi-line purchase entry: creates purchase, stock-in for linked items and the expense. */
export function PurchaseButton({ items, concerns, vendors, categories, requests }: { items: ItemRow[]; concerns: Opt[]; vendors: Opt[]; categories: (Opt & { tracksInventory: boolean })[]; requests: { id: string; label: string }[] }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const blank = { itemId: "", description: "", quantity: "1", unitPrice: "" };
  const [h, setH] = useState({ vendorId: "", concernId: "", categoryId: "", requestId: "", purchaseDate: isoDate(new Date()), paymentStatus: "PAID", paymentMethod: "Bank Transfer", notes: "" });
  const [lines, setLines] = useState([blank]);
  const total = lines.reduce((s, l) => s + (Number(l.quantity) || 0) * (Number(l.unitPrice) || 0), 0);
  const catItems = items.filter((i) => i.isActive && (!h.categoryId || i.categoryId === h.categoryId));

  async function save() {
    setErr(null);
    if (!h.concernId || !h.categoryId) return setErr("Select concern and category");
    setBusy(true);
    try {
      await api("/api/purchases", { body: { ...h, items: lines.filter((l) => l.description || l.itemId).map((l) => ({ ...l, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice) })) } });
      toast.success("Purchase recorded, stock and expense updated");
      setOpen(false);
      setLines([blank]);
      router.refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <ShoppingCart /> Record purchase
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Record purchase"
        description="Items linked to stock are added to inventory automatically. An expense entry is created."
        icon={ShoppingCart}
        size="xl"
        footer={
          <>
            <span className="mr-auto self-center text-sm font-semibold">Total: {bdt(total)}</span>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={save} loading={busy}><ShoppingCart /> Save purchase</Button>
          </>
        }
      >
        <div className="space-y-5">
          {err && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 ring-1 ring-inset ring-red-200">{err}</div>}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Category" required>
              <Select value={h.categoryId} onChange={(e) => setH({ ...h, categoryId: e.target.value })}>
                <option value="">Select…</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Concern" required>
              <Select value={h.concernId} onChange={(e) => setH({ ...h, concernId: e.target.value })}>
                <option value="">Select…</option>
                {concerns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Vendor">
              <Select value={h.vendorId} onChange={(e) => setH({ ...h, vendorId: e.target.value })}>
                <option value="">Select…</option>
                {vendors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <Field label="Purchase date" required>
              <Input type="date" value={h.purchaseDate} onChange={(e) => setH({ ...h, purchaseDate: e.target.value })} />
            </Field>
            <Field label="Payment status">
              <Select value={h.paymentStatus} onChange={(e) => setH({ ...h, paymentStatus: e.target.value })}>
                {PAY_STATUS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </Select>
            </Field>
            <Field label="Payment method">
              <Select value={h.paymentMethod} onChange={(e) => setH({ ...h, paymentMethod: e.target.value })}>
                {PAYMENT_METHODS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </Select>
            </Field>
            <Field label="For request (optional)" className="sm:col-span-3">
              <Select value={h.requestId} onChange={(e) => setH({ ...h, requestId: e.target.value })}>
                <option value="">Not linked to a request</option>
                {requests.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
              </Select>
            </Field>
          </div>
          <div className="rounded-2xl border border-neutral-200">
            <div className="hidden grid-cols-[1.2fr_1.2fr_90px_120px_110px_36px] gap-2 border-b border-neutral-100 bg-neutral-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-neutral-500 sm:grid">
              <span>Stock item</span><span>Description</span><span>Qty</span><span>Unit price</span><span className="text-right">Line total</span><span />
            </div>
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 border-b border-neutral-100 p-3 last:border-0 sm:grid-cols-[1.2fr_1.2fr_90px_120px_110px_36px] sm:items-center">
                <Select
                  value={l.itemId}
                  onChange={(e) => {
                    const it = items.find((x) => x.id === e.target.value);
                    setLines(lines.map((x, j) => (j === i ? { ...x, itemId: e.target.value, description: it?.name ?? x.description, unitPrice: it ? String(it.unitCost) : x.unitPrice } : x)));
                  }}
                  className="col-span-2 sm:col-span-1"
                >
                  <option value="">Not a stock item</option>
                  {catItems.map((it) => <option key={it.id} value={it.id}>{it.name}</option>)}
                </Select>
                <Input className="col-span-2 sm:col-span-1" placeholder="Description" value={l.description} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                <Input type="number" min={1} value={l.quantity} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} aria-label="Quantity" />
                <Input type="number" min={0} placeholder="0" value={l.unitPrice} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, unitPrice: e.target.value } : x)))} aria-label="Unit price" />
                <span className="text-right text-sm font-medium tabular-nums">{bdt((Number(l.quantity) || 0) * (Number(l.unitPrice) || 0))}</span>
                <Button variant="ghost" size="icon" onClick={() => setLines(lines.length > 1 ? lines.filter((_, j) => j !== i) : [blank])} aria-label="Remove line"><Trash2 /></Button>
              </div>
            ))}
            <div className="p-3">
              <Button variant="ghost" size="sm" onClick={() => setLines([...lines, blank])}><Plus /> Add line</Button>
            </div>
          </div>
          <Field label="Notes">
            <Textarea value={h.notes} onChange={(e) => setH({ ...h, notes: e.target.value })} className="min-h-[60px]" />
          </Field>
        </div>
      </Modal>
    </>
  );
}


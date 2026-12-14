export const PAYMENT_METHODS = ["Bank Transfer", "Cheque", "Cash", "bKash", "Nagad", "Card", "Petty Cash"].map((m) => ({ value: m, label: m }));
export const PAY_STATUS = [
  { value: "PAID", label: "Paid" },
  { value: "PARTIAL", label: "Partially paid" },
  { value: "UNPAID", label: "Unpaid" },
];
export type Opt = { id: string; name: string };
export const opts = (a: Opt[]) => a.map((x) => ({ value: x.id, label: x.name }));

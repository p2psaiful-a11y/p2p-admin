/**
 * End-to-end smoke test against a running instance loaded with demo data.
 *   BASE_URL=http://localhost:3000 node scripts/smoke-test.mjs
 * Exercises the three roles, RBAC enforcement, the full request workflow, expenses, uploads and exports.
 */
const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = process.env.DEMO_PASSWORD || "Demo@1234";
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log("  ✓", msg); } else { fail++; console.log("  ✗", msg); } };

async function login(email) {
  const r = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: PW }) });
  const cookie = (r.headers.get("set-cookie") || "").split(";")[0];
  if (!r.ok) throw new Error(`login failed for ${email}`);
  const call = async (path, opts = {}) => {
    const isForm = opts.body instanceof FormData;
    const res = await fetch(`${BASE}${path}`, {
      method: opts.method || (opts.body ? "POST" : "GET"),
      headers: { cookie, ...(opts.body && !isForm ? { "content-type": "application/json" } : {}) },
      body: isForm ? opts.body : opts.body ? JSON.stringify(opts.body) : undefined,
      redirect: "manual",
    });
    const ct = res.headers.get("content-type") || "";
    const data = ct.includes("json") ? await res.json() : await res.arrayBuffer();
    return { status: res.status, data, ct };
  };
  return call;
}

const admin = await login("admin@p2p.local");
const manager = await login("manager@p2p.local");
const exec = await login("executive@p2p.local");
const execB = await login("exec.fnb@p2p.local");

console.log("Reference data");
const concerns = (await admin("/api/concerns")).data;
const tex = concerns.find((c) => c.code === "TEX");
const fnb = concerns.find((c) => c.code === "FNB");
ok(concerns.length >= 6, `${concerns.length} concerns loaded`);
const page = await admin("/requests/new");
ok(page.status === 200, "admin can open New Request page");

// category ids via search of an existing request page is awkward; read from export of categories through reports
const catRes = await admin("/api/reports/export?type=category-expense&format=csv");
ok(catRes.status === 200 && catRes.ct.includes("text/csv"), "CSV export works");

console.log("Login security");
const bad = await fetch(`${BASE}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "admin@p2p.local", password: "wrong" }) });
ok(bad.status === 401, "wrong password rejected");
const anon = await fetch(`${BASE}/api/users`);
ok(anon.status === 401, "API without session is rejected");

console.log("Executive permissions (RBAC on the server)");
ok((await exec("/api/users")).status === 403, "executive cannot list users");
ok((await exec("/api/vendors", { body: { name: "Hack Vendor" } })).status === 403, "executive cannot create vendors");
ok((await exec("/api/expenses", { body: { description: "x", amount: 1, expenseDate: "2026-12-01", concernId: tex.id, categoryId: "x" } })).status === 403, "executive cannot record expenses");
ok((await exec("/api/reports/export?type=fuel&format=csv")).status === 403, "executive cannot export reports");
ok((await exec("/api/settings", { method: "PUT", body: { companyName: "X", pendingAlertDays: 1, billDueAlertDays: 1, pettyCashLowBalance: 1 } })).status === 403, "executive cannot change settings");

// find category ids from a fresh request form options: use DB-backed request list via search API
const cats = await (async () => {
  const r = await admin("/api/search?q=P2P-ADM");
  return r.data;
})();
ok(Array.isArray(cats), "global search API responds");

// We need a category id: fetch inventory items (they carry categoryId) as admin
const items = (await admin("/api/inventory/items")).data;
const stationeryCat = items.find((i) => i.sku === "ST-001").categoryId;

console.log("Request workflow");
const reqBody = (concernId, budget, title) => ({ concernId, categoryId: stationeryCat, title, description: "Smoke test requirement – please ignore", quantity: 5, estimatedBudget: budget, requiredDate: "2026-12-30", priority: "HIGH", details: { itemName: "A4 Paper (80gsm) Ream" } });
const wrongConcern = await exec("/api/requests", { body: reqBody(fnb.id, 1000, "Wrong concern test") });
ok(wrongConcern.status === 403, "executive cannot submit for another concern");
const missing = await exec("/api/requests", { body: { ...reqBody(tex.id, 1000, "Missing field"), details: {} } });
ok(missing.status === 400, "required category field is validated");
const created = await exec("/api/requests", { body: reqBody(tex.id, 5200, "Smoke test: A4 paper") });
ok(created.status === 200 && /^P2P-ADM-\d{4}-\d{4}$/.test(created.data.trackingId), `executive submitted ${created.data.trackingId}`);
const rid = created.data.id;
const big = await execB("/api/requests", { body: reqBody(fnb.id, 350000, "Smoke test: big budget") });
ok(big.status === 200, `second concern submitted ${big.data.trackingId}`);

const otherView = await execB(`/api/requests/${rid}/comments`, { body: { body: "peek" } });
ok(otherView.status === 404, "executive of another concern cannot access the request");

const fd = new FormData();
fd.append("file", new Blob([Buffer.from("%PDF-1.4\n% smoke test\n")], { type: "application/pdf" }), "quotation.pdf");
fd.append("entityType", "request"); fd.append("entityId", rid); fd.append("kind", "SUPPORTING");
ok((await exec("/api/attachments", { body: fd })).status === 200, "executive uploaded supporting PDF");
const fake = new FormData();
fake.append("file", new Blob([Buffer.from("MZ not a pdf")], { type: "application/pdf" }), "virus.pdf");
fake.append("entityType", "request"); fake.append("entityId", rid);
ok((await exec("/api/attachments", { body: fake })).status === 400, "upload with fake content is rejected");

ok((await exec(`/api/requests/${rid}/transition`, { body: { to: "APPROVED" } })).status === 403, "executive cannot approve");
ok((await manager(`/api/requests/${rid}/transition`, { body: { to: "MORE_INFO_REQUIRED", note: "Which floor?" } })).status === 200, "manager requested more information");
const resub = await exec(`/api/requests/${rid}`, { method: "PATCH", body: { ...reqBody(tex.id, 5200, "Smoke test: A4 paper (3rd floor)") } });
ok(resub.status === 200, "executive edited and resubmitted");
ok((await manager(`/api/requests/${rid}/transition`, { body: { to: "APPROVED", approvedAmount: 5000, note: "OK" } })).status === 200, "manager approved within authority");
ok((await manager(`/api/requests/${big.data.id}/transition`, { body: { to: "APPROVED" } })).status === 403, "manager blocked above approval limit (৳2,00,000)");
ok((await admin(`/api/requests/${big.data.id}/transition`, { body: { to: "REJECTED" } })).status === 400, "reject without reason is refused");
ok((await admin(`/api/requests/${big.data.id}/transition`, { body: { to: "REJECTED", note: "Too expensive" } })).status === 200, "admin rejected the big request");
ok((await exec(`/api/requests/${rid}`, { method: "PATCH", body: reqBody(tex.id, 9999, "edit after approval") })).status === 403, "executive cannot edit after approval");

ok((await admin(`/api/requests/${rid}/transition`, { body: { to: "PROCESSING" } })).status === 200, "admin started processing");
const execUser = (await admin("/api/users")).data.find((u) => u.email === "executive@p2p.local");
const vendor = (await admin("/api/vendors")).data.find((v) => v.name.startsWith("Star"));
ok((await admin(`/api/requests/${rid}/process`, { body: { assignedToId: execUser.id, vendorId: vendor.id, progress: 60, processingNotes: "Quotation received" } })).status === 200, "admin assigned executive and vendor");
const exp1 = await manager("/api/expenses", { body: { description: "Advance to vendor", amount: 2000, expenseDate: "2026-12-14", concernId: tex.id, categoryId: stationeryCat, vendorId: vendor.id, requestId: rid, paymentStatus: "PAID", paymentMethod: "Cash" } });
ok(exp1.status === 200, "manager recorded expense linked to request");
const done = await admin(`/api/requests/${rid}/transition`, { body: { to: "COMPLETED", finalExpense: 2900, paymentMethod: "Bank Transfer", vendorId: vendor.id, note: "Delivered to 3rd floor" } });
ok(done.status === 200, "admin completed request with final expense");

const csv = new TextDecoder().decode((await admin(`/api/reports/export?type=request-history&format=csv`)).data);
const line = csv.split("\n").find((l) => l.includes("Smoke test: A4 paper (3rd floor)"));
ok(line && line.includes("Completed") && line.includes("4900"), "request history report shows completed request with actual ৳4,900");
const execNotes = await exec("/api/notifications");
ok(execNotes.data.items.some((n) => n.type === "REQUEST_COMPLETED"), "requester notified of completion");
ok(execNotes.data.items.some((n) => n.type === "REQUEST_ASSIGNED"), "executive notified of assignment");

console.log("Exports");
for (const f of ["xlsx", "pdf", "csv"]) {
  const r = await admin(`/api/reports/export?type=concern-expense&format=${f}&from=2026-01-01&to=2026-12-31`);
  ok(r.status === 200 && r.data.byteLength > 100, `${f.toUpperCase()} export (${r.data.byteLength} bytes)`);
}

console.log("Petty cash & stock guards");
const over = await admin("/api/petty-cash", { body: { type: "EXPENSE", amount: 999999999, description: "too much", txnDate: "2026-12-14", concernId: tex.id } });
ok(over.status === 400, "petty cash cannot go negative");
const toner = items.find((i) => i.sku === "OS-001");
ok((await admin("/api/inventory/movements", { body: { itemId: toner.id, type: "OUT", quantity: 100000, concernId: tex.id } })).status === 400, "cannot issue more stock than available");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

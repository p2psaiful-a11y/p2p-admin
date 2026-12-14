/**
 * DEMO DATA ONLY — realistic sample records for a demo / training environment.
 *   npm run db:seed:demo        (refuses to run unless DEMO_MODE=true)
 * Never run this on the production database.
 * Demo login password for every account: Demo@1234
 */
import { PrismaClient, Prisma, type RequestStatus, type Priority } from "@prisma/client";
import bcrypt from "bcryptjs";
import { seedBase } from "./seed";

const prisma = new PrismaClient();

// deterministic random
let seed = 20261214;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)]!;
const int = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));
const round = (n: number, to = 10) => Math.round(n / to) * to;

const NOW = new Date();
const DAY = 86400000;
const daysAgo = (d: number, hour = int(9, 17)) => {
  const t = new Date(NOW.getTime() - d * DAY);
  t.setUTCHours(hour - 6, int(0, 59), 0, 0);
  return t;
};
const monthStart = (back: number) => {
  const d = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() - back, 1) - 6 * 3600 * 1000);
  return d;
};

let refN = 0;
const ref = (p: string, d: Date) => `${p}-${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, "0")}-${(++refN).toString(36).toUpperCase().padStart(5, "0")}`;

async function main() {
  if (process.env.DEMO_MODE !== "true") throw new Error("Refusing to load demo data: set DEMO_MODE=true (demo environments only).");
  const existing = await prisma.request.count();
  if (existing > 0 && !process.argv.includes("--force")) {
    console.log("Database already has requests; demo seed skipped (use --force on an empty demo DB).");
    return;
  }
  process.env.ADMIN_PASSWORD ||= "Demo@1234";
  process.env.ADMIN_EMAIL ||= "admin@p2p.local";
  process.env.ADMIN_NAME ||= "Tanvir Ahmed";
  await seedBase();
  await prisma.setting.upsert({ where: { key: "companyName" }, create: { key: "companyName", value: "P2P Company (Demo)" }, update: { value: "P2P Company (Demo)" } });

  const cats = Object.fromEntries((await prisma.category.findMany()).map((c) => [c.slug, c]));
  const pw = await bcrypt.hash("Demo@1234", 12);

  // ── Organisation ──
  const concernData = [
    ["P2P Textiles Ltd.", "TEX"],
    ["P2P Foods & Beverage", "FNB"],
    ["P2P Logistics", "LOG"],
    ["P2P Properties", "PRP"],
    ["P2P Agro Industries", "AGR"],
    ["P2P Technologies", "TEC"],
  ];
  const concerns: { id: string; name: string; code: string }[] = [];
  for (const [name, code] of concernData) concerns.push(await prisma.concern.create({ data: { name, code, address: "Gulshan, Dhaka", description: `${name} — demo concern` } }));
  const deptNames = ["Administration", "Accounts & Finance", "Human Resources", "Sales & Marketing", "Production", "IT", "Supply Chain"];
  const depts: { id: string; name: string }[] = [];
  for (const name of deptNames) depts.push(await prisma.department.create({ data: { name } }));
  const D = (n: string) => depts.find((d) => d.name === n)!.id;

  const admin = await prisma.user.update({ where: { email: "admin@p2p.local" }, data: { departmentId: D("Administration"), phone: "01711000001" } });
  const manager = await prisma.user.create({ data: { name: "Nusrat Jahan", email: "manager@p2p.local", role: "MANAGER", passwordHash: pw, designation: "Admin Manager", departmentId: D("Administration"), approvalLimit: 200000, phone: "01711000002" } });
  const manager2 = await prisma.user.create({ data: { name: "Kamal Hossain", email: "manager2@p2p.local", role: "MANAGER", passwordHash: pw, designation: "Senior Manager, Procurement", departmentId: D("Supply Chain"), phone: "01711000003" } });
  const execNames = ["Farhana Akter", "Rafiq Islam", "Sadia Rahman", "Mahmudul Hasan", "Tahmina Khatun", "Arif Chowdhury"];
  const execs: { id: string; name: string; departmentId: string | null; concernId: string | null }[] = [];
  for (const [i, name] of execNames.entries()) {
    execs.push(
      await prisma.user.create({
        data: {
          name,
          email: i === 0 ? "executive@p2p.local" : `exec.${concernData[i]![1]!.toLowerCase()}@p2p.local`,
          role: "EXECUTIVE",
          passwordHash: pw,
          designation: "Admin Executive",
          concernId: concerns[i]!.id,
          departmentId: pick(depts).id,
          permissions: i === 0 ? ["request.viewConcern"] : [],
          phone: `0181100000${i}`,
        },
      }),
    );
  }
  const processors = [admin, manager, manager2];

  // ── Vendors ──
  const vendorData: [string, string, string][] = [
    ["Star Stationery House", "Stationery & office supplies", "Motijheel, Dhaka"],
    ["Clean Pro BD", "Cleaning materials", "Tejgaon, Dhaka"],
    ["Rahman Auto Care", "Vehicle servicing & repair", "Tejgaon I/A, Dhaka"],
    ["Padma Filling Station", "Fuel", "Mohakhali, Dhaka"],
    ["Sky Travels & Tours", "Air tickets", "Banani, Dhaka"],
    ["Sundarban Courier Service", "Courier", "Kawran Bazar, Dhaka"],
    ["Prime Print & Copy", "Printing & photocopy", "Nilkhet, Dhaka"],
    ["CoolTech Engineering", "AC & electrical maintenance", "Badda, Dhaka"],
    ["Dhaka Electric Supply (DESCO)", "Electricity", "Dhaka"],
    ["Titas Gas", "Gas", "Dhaka"],
    ["Link3 Technologies", "Internet", "Dhaka"],
    ["Royal Events & Catering", "Events & catering", "Gulshan, Dhaka"],
    ["Lake View Guest House", "Accommodation", "Chattogram"],
  ];
  const vendors: { id: string; name: string }[] = [];
  for (const [name, svc, addr] of vendorData)
    vendors.push(
      await prisma.vendor.create({
        data: { name, companyName: name, serviceCategory: svc, address: addr, contactPerson: pick(["Mr. Karim", "Mr. Jamal", "Ms. Rina", "Mr. Habib", "Mr. Selim"]), phone: `017${int(10000000, 99999999)}`, email: `info@${name.toLowerCase().replace(/[^a-z]/g, "").slice(0, 12)}.com.bd`, paymentInfo: pick(["bKash Merchant", "City Bank A/C 1234…", "Cash", "BRAC Bank A/C 5678…"]) },
      }),
    );
  const V = (s: string) => vendors.find((v) => v.name.startsWith(s))!;

  // ── Vehicles ──
  const vehicleData: [string, string, string, string, number][] = [
    ["Dhaka Metro-GA-11-2345", "Toyota Axio", "Car", "Octane", 0],
    ["Dhaka Metro-GHA-13-5678", "Toyota Noah", "Microbus", "Octane", 1],
    ["Dhaka Metro-GA-27-9012", "Toyota Premio", "Car", "Octane", 3],
    ["Dhaka Metro-THA-14-3456", "Isuzu D-Max", "Pickup", "Diesel", 2],
    ["Dhaka Metro-GHA-15-7788", "Toyota Hiace", "Microbus", "Diesel", 4],
    ["Dhaka Metro-GA-33-4411", "Honda Vezel", "Car", "Octane", 5],
  ];
  const drivers = ["Abdul Malek", "Shahidul Islam", "Jamal Uddin", "Rubel Mia", "Nurul Haque", "Selim Reza"];
  const vehicles: { id: string; registrationNo: string; fuelType: string; concernId: string | null }[] = [];
  for (const [i, [reg, model, type, fuel, ci]] of vehicleData.entries())
    vehicles.push(await prisma.vehicle.create({ data: { registrationNo: reg, model, vehicleType: type, fuelType: fuel, seatCapacity: type === "Microbus" ? 10 : type === "Pickup" ? 2 : 4, concernId: concerns[ci]!.id, driverName: drivers[i], driverPhone: `019${int(10000000, 99999999)}`, nextServiceDate: daysAgo(-int(-5, 60)) } }));

  // ── Inventory items ──
  const items: { name: string; sku: string; slug: string; unit: string; cost: number; reorder: number }[] = [
    { name: "A4 Paper (80gsm) Ream", sku: "ST-001", slug: "stationery", unit: "ream", cost: 520, reorder: 20 },
    { name: "Ball Pen (Blue)", sku: "ST-002", slug: "stationery", unit: "box", cost: 180, reorder: 10 },
    { name: "Stapler", sku: "ST-003", slug: "stationery", unit: "pcs", cost: 250, reorder: 5 },
    { name: "Stapler Pin No. 10", sku: "ST-004", slug: "stationery", unit: "box", cost: 35, reorder: 20 },
    { name: "File Folder", sku: "ST-005", slug: "stationery", unit: "pcs", cost: 45, reorder: 30 },
    { name: "Highlighter Set", sku: "ST-006", slug: "stationery", unit: "set", cost: 160, reorder: 8 },
    { name: "Notebook (Spiral)", sku: "ST-007", slug: "stationery", unit: "pcs", cost: 90, reorder: 25 },
    { name: "Printer Toner (HP 85A)", sku: "OS-001", slug: "office-supplies", unit: "pcs", cost: 3200, reorder: 4 },
    { name: "Whiteboard Marker", sku: "OS-002", slug: "office-supplies", unit: "box", cost: 280, reorder: 6 },
    { name: "Calculator", sku: "OS-003", slug: "office-supplies", unit: "pcs", cost: 650, reorder: 3 },
    { name: "Extension Board", sku: "OS-004", slug: "office-supplies", unit: "pcs", cost: 750, reorder: 4 },
    { name: "Drinking Water Jar (20L)", sku: "OS-005", slug: "office-supplies", unit: "jar", cost: 70, reorder: 15 },
    { name: "Tissue Box", sku: "CL-001", slug: "cleaning", unit: "box", cost: 85, reorder: 30 },
    { name: "Floor Cleaner (5L)", sku: "CL-002", slug: "cleaning", unit: "can", cost: 650, reorder: 5 },
    { name: "Hand Wash (Refill)", sku: "CL-003", slug: "cleaning", unit: "pcs", cost: 220, reorder: 12 },
    { name: "Garbage Bag (Large)", sku: "CL-004", slug: "cleaning", unit: "pack", cost: 150, reorder: 10 },
    { name: "Glass Cleaner", sku: "CL-005", slug: "cleaning", unit: "pcs", cost: 180, reorder: 6 },
    { name: "Toilet Cleaner", sku: "CL-006", slug: "cleaning", unit: "pcs", cost: 140, reorder: 10 },
  ];
  const inv: Record<string, { id: string; qty: number; name: string; unit: string; cost: number; slug: string; reorder: number }> = {};
  for (const it of items) {
    const row = await prisma.inventoryItem.create({ data: { name: it.name, sku: it.sku, categoryId: cats[it.slug]!.id, unit: it.unit, reorderLevel: it.reorder, unitCost: it.cost } });
    inv[it.sku] = { id: row.id, qty: 0, name: it.name, unit: it.unit, cost: it.cost, slug: it.slug, reorder: it.reorder };
  }

  // Expenses are collected so the petty cash ledger can be written in date order.
  type Exp = Prisma.ExpenseUncheckedCreateInput & { _petty?: boolean };
  const expenses: Exp[] = [];
  const addExpense = (e: Omit<Exp, "refNo" | "createdById"> & { createdById?: string }) => {
    const id = `exp_${expenses.length + 1}`;
    const row: Exp = { id, refNo: ref("EXP", e.expenseDate as Date), createdById: e.createdById ?? pick(processors).id, createdAt: e.expenseDate, ...e, _petty: e.paymentMethod === "Petty Cash" } as Exp;
    expenses.push(row);
    return id;
  };

  // ── Purchases & stock ──
  const stockMoves: Prisma.StockMovementUncheckedCreateInput[] = [];
  const purchaseRows: { p: Prisma.PurchaseUncheckedCreateInput; items: Prisma.PurchaseItemUncheckedCreateWithoutPurchaseInput[] }[] = [];
  const supplyVendor = { stationery: V("Star"), "office-supplies": V("Star"), cleaning: V("Clean") } as Record<string, (typeof vendors)[number]>;
  for (let m = 9; m >= 0; m--) {
    for (const slug of ["stationery", "office-supplies", "cleaning"]) {
      if (m % (slug === "stationery" ? 2 : 3) !== 0) continue;
      const date = daysAgo(m * 30 + int(2, 8));
      const concern = concerns[0]!;
      const lines = Object.entries(inv)
        .filter(([, v]) => v.slug === slug)
        .filter(() => rnd() > 0.25)
        .map(([, v]) => ({ itemId: v.id, description: v.name, quantity: Math.max(v.reorder * 2, int(5, 40)), unitPrice: v.cost }));
      if (!lines.length) continue;
      const total = lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0);
      const pid = `pur_${purchaseRows.length + 1}`;
      purchaseRows.push({
        p: { id: pid, refNo: ref("PUR", date), vendorId: supplyVendor[slug]!.id, concernId: concern.id, categoryId: cats[slug]!.id, purchaseDate: date, totalAmount: total, paymentStatus: "PAID", createdById: pick([admin, manager2]).id, createdAt: date, notes: "Monthly replenishment" },
        items: lines.map((l) => ({ ...l, total: l.quantity * l.unitPrice })),
      });
      for (const l of lines) {
        const it = Object.values(inv).find((x) => x.id === l.itemId)!;
        it.qty += l.quantity;
        stockMoves.push({ itemId: it.id, type: "IN", quantity: l.quantity, balanceAfter: it.qty, purchaseId: pid, concernId: concern.id, note: "Purchase", createdById: admin.id, createdAt: date });
      }
      addExpense({ description: `Purchase: ${slug.replace("-", " ")} replenishment`, amount: total, expenseDate: date, concernId: concern.id, categoryId: cats[slug]!.id, vendorId: supplyVendor[slug]!.id, purchaseId: pid, paymentMethod: "Bank Transfer" });
      // issues during the following weeks
      for (let k = 0; k < int(2, 4); k++) {
        const chosen = pick(lines).itemId;
        const it = Object.values(inv).find((x) => x.id === chosen)!;
        const q = Math.min(it.qty, int(2, 12));
        if (q <= 0) continue;
        it.qty -= q;
        const issueDate = new Date(date.getTime() + int(2, 25) * DAY);
        if (issueDate > NOW) continue;
        stockMoves.push({ itemId: it.id, type: "OUT", quantity: q, balanceAfter: it.qty, concernId: pick(concerns).id, note: "Issued to concern", createdById: pick(processors).id, createdAt: issueDate });
      }
    }
  }
  // push a couple of items under reorder level for the low-stock demo
  for (const sku of ["ST-001", "CL-002", "OS-001"]) {
    const it = inv[sku]!;
    const q = Math.max(0, it.qty - Math.max(0, it.reorder - 2));
    if (q > 0) {
      it.qty -= q;
      stockMoves.push({ itemId: it.id, type: "OUT", quantity: q, balanceAfter: it.qty, concernId: pick(concerns).id, note: "Issued to concern", createdById: admin.id, createdAt: daysAgo(int(1, 4)) });
    }
  }

  // ── Requests ──
  const titles: Record<string, string[]> = {
    transport: ["Vehicle for factory visit", "Airport pick-up for guest", "Vehicle for bank work", "Microbus for staff outing", "Vehicle for client meeting"],
    fuel: ["Fuel refill for pool car", "Monthly fuel requisition", "Diesel for pickup"],
    "office-supplies": ["Printer toner replacement", "Whiteboard markers for meeting room", "Calculators for accounts team", "Extension boards for new desks"],
    stationery: ["Monthly stationery for HR", "A4 paper for accounts", "Notebooks for training session", "File folders for audit"],
    printing: ["Print annual report drafts", "Photocopy tender documents", "Colour print of product brochure", "Print training handouts"],
    utilities: ["Pay electricity bill", "Internet bill payment", "Gas bill payment", "WASA water bill"],
    cleaning: ["Cleaning materials for factory office", "Hand wash refill for washrooms", "Monthly cleaning supplies"],
    "guest-house": ["Guest house booking for auditors", "Accommodation for visiting buyer", "Guest house for training team"],
    "air-ticket": ["Air ticket Dhaka–Chattogram", "Air ticket Dhaka–Cox’s Bazar", "Air ticket Dhaka–Singapore", "Air ticket Dhaka–Sylhet"],
    courier: ["Courier documents to Chattogram office", "Send samples to buyer", "Dispatch cheque to vendor"],
    maintenance: ["AC not cooling in conference room", "Water leakage in washroom", "Broken chair repair", "Network switch replacement", "Repaint reception area"],
    "petty-cash": ["Petty cash for tea & snacks", "Petty cash for local conveyance", "Petty cash for urgent repair items"],
    events: ["Annual picnic 2026", "Quarterly town hall refreshments", "Victory Day celebration", "Client dinner"],
    "sim-mobile": ["New SIM for sales officer", "Mobile limit increase", "Replacement SIM"],
    "vehicle-maintenance": ["Servicing of pool car", "Brake pad replacement", "Tyre change for microbus", "AC repair of vehicle"],
    vendor: ["Enlist new catering vendor", "Enlist new courier partner"],
  };
  const budgetRange: Record<string, [number, number]> = {
    transport: [1500, 8000], fuel: [3000, 12000], "office-supplies": [2000, 25000], stationery: [1500, 15000], printing: [800, 12000],
    utilities: [5000, 60000], cleaning: [1500, 9000], "guest-house": [6000, 30000], "air-ticket": [7000, 85000], courier: [200, 3500],
    maintenance: [2000, 45000], "petty-cash": [1000, 8000], events: [20000, 350000], "sim-mobile": [300, 3000], "vehicle-maintenance": [3000, 40000], vendor: [0, 0],
  };
  const details = (slug: string, created: Date): Record<string, string | number> => {
    const date = (off: number) => new Date(created.getTime() + off * DAY).toISOString().slice(0, 10);
    switch (slug) {
      case "transport": return { purpose: pick(["Client meeting", "Factory visit", "Bank work", "Airport pick-up"]), destination: pick(["Gazipur", "Savar EPZ", "Narayanganj", "Hazrat Shahjalal Airport", "Motijheel"]), travelDateTime: `${date(2)}T09:30`, passengers: int(1, 8), driver: pick(drivers), tripStatus: "Returned" };
      case "fuel": return { vehicleId: pick(vehicles).id, fuelType: pick(["Octane", "Diesel"]), litres: int(20, 60) };
      case "office-supplies": case "stationery": case "cleaning": return { itemName: pick(Object.values(inv).filter((i) => i.slug === slug)).name };
      case "printing": return { pages: int(20, 600), copies: int(1, 10), colorMode: pick(["Black & White", "Color"]), paperSize: "A4", purpose: pick(["Board meeting", "Training", "Tender submission", "Marketing"]) };
      case "utilities": return { utilityType: pick(["Electricity", "Gas", "Water", "Internet"]), accountNo: `ACC-${int(100000, 999999)}`, billMonth: new Date(created).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) };
      case "guest-house": return { guestName: pick(["Mr. David Lee", "Audit team (3)", "Mr. Anwar Hossain", "Ms. Priya Sharma"]), checkIn: date(5), checkOut: date(7), guests: int(1, 4), purpose: pick(["Audit", "Buyer visit", "Training"]), bookingStatus: "Confirmed" };
      case "air-ticket": return { passengerName: pick(execNames), from: "Dhaka", to: pick(["Chattogram", "Cox’s Bazar", "Singapore", "Sylhet", "Kolkata"]), departureDate: date(7), returnDate: date(10), travelClass: "Economy", airline: pick(["US-Bangla", "Biman Bangladesh", "Novoair", "Singapore Airlines"]), pnr: `PNR${int(10000, 99999)}` };
      case "courier": return { sender: pick(execNames), receiver: pick(["Chattogram Office", "H&M Sourcing", "Vendor Accounts"]), address: pick(["Agrabad C/A, Chattogram", "Banani Road 11, Dhaka", "Khulna Sadar"]), courierCompany: pick(["Sundarban", "SA Paribahan", "DHL"]), trackingNo: `TRK${int(100000, 999999)}`, deliveryStatus: "Delivered" };
      case "maintenance": return { maintenanceCategory: pick(["Electrical", "Plumbing", "AC / Cooling", "Furniture", "IT / Network"]), location: pick(["Head office 5th floor", "Conference room", "Factory office", "Reception"]), technician: pick(["CoolTech team", "In-house electrician", "Rahim (plumber)"]) };
      case "petty-cash": return { expenseDate: date(1) };
      case "events": return { eventName: pick(["Annual Picnic", "Town Hall", "Victory Day", "Client Dinner"]), eventDate: date(15), venue: pick(["Gazipur Resort", "Head office rooftop", "Gulshan Club"]), attendees: int(20, 250), eventStatus: "Done" };
      case "sim-mobile": return { employeeName: pick(execNames), requestType: pick(["New SIM", "Limit increase", "Replacement"]), operator: pick(["Grameenphone", "Robi", "Banglalink"]) };
      case "vehicle-maintenance": return { vehicleId: pick(vehicles).id, serviceType: pick(["Servicing", "Repair", "Spare parts"]), serviceProvider: "Rahman Auto Care" };
      case "vendor": return { vendorName: pick(["Fresh Bites Catering", "Pathao Courier"]), serviceCategory: pick(["Catering", "Courier"]) };
      default: return {};
    }
  };
  const vendorFor: Record<string, string | undefined> = {
    transport: undefined, fuel: V("Padma").id, "office-supplies": V("Star").id, stationery: V("Star").id, printing: V("Prime").id, utilities: undefined,
    cleaning: V("Clean").id, "guest-house": V("Lake").id, "air-ticket": V("Sky").id, courier: V("Sundarban").id, maintenance: V("CoolTech").id,
    events: V("Royal").id, "vehicle-maintenance": V("Rahman").id,
  };

  const reqPlan: { created: Date; slug: string; ci: number }[] = [];
  const slugs = Object.keys(titles);
  for (let i = 0; i < 110; i++) {
    const age = Math.floor(Math.pow(rnd(), 1.3) * 300);
    reqPlan.push({ created: daysAgo(age), slug: pick(slugs), ci: int(0, 5) });
  }
  reqPlan.sort((a, b) => a.created.getTime() - b.created.getTime());
  const counters: Record<number, number> = {};

  for (const p of reqPlan) {
    const year = new Date(p.created.getTime() + 6 * 3600 * 1000).getUTCFullYear();
    counters[year] = (counters[year] ?? 0) + 1;
    const trackingId = `P2P-ADM-${year}-${String(counters[year]).padStart(4, "0")}`;
    const ageDays = (NOW.getTime() - p.created.getTime()) / DAY;
    const [lo, hi] = budgetRange[p.slug]!;
    const est = round(lo + rnd() * (hi - lo), 50);
    const requester = rnd() < 0.85 ? execs[p.ci]! : pick(processors);
    const priority: Priority = pick(["LOW", "NORMAL", "NORMAL", "NORMAL", "HIGH", "HIGH", "URGENT"]);
    // decide final status by age
    let final: RequestStatus;
    const r = rnd();
    if (ageDays > 25) final = r < 0.78 ? "COMPLETED" : r < 0.9 ? "REJECTED" : r < 0.95 ? "CANCELLED" : "ON_HOLD";
    else if (ageDays > 8) final = r < 0.35 ? "COMPLETED" : r < 0.6 ? "PROCESSING" : r < 0.72 ? "APPROVED" : r < 0.82 ? "UNDER_REVIEW" : r < 0.9 ? "REJECTED" : "MORE_INFO_REQUIRED";
    else final = r < 0.4 ? "SUBMITTED" : r < 0.6 ? "UNDER_REVIEW" : r < 0.75 ? "APPROVED" : r < 0.87 ? "PROCESSING" : "MORE_INFO_REQUIRED";
    if (p.slug === "vendor" && final === "COMPLETED") final = "COMPLETED";

    const path: RequestStatus[] = ["SUBMITTED"];
    if (final !== "SUBMITTED") {
      if (final === "CANCELLED") path.push("CANCELLED");
      else {
        path.push("UNDER_REVIEW");
        if (final === "MORE_INFO_REQUIRED" || final === "REJECTED" || final === "ON_HOLD") path.push(final);
        else if (final !== "UNDER_REVIEW") {
          path.push("APPROVED");
          if (final === "PROCESSING" || final === "COMPLETED") path.push("PROCESSING");
          if (final === "COMPLETED") path.push("COMPLETED");
        }
      }
    }
    const reviewer = est > 200000 ? pick([admin, manager2]) : pick(processors);
    const approved = path.includes("APPROVED") ? round(est * (0.85 + rnd() * 0.15), 50) : null;
    const span = Math.max(1, Math.min(ageDays - 0.5, 20));
    const stepTimes = path.map((_, i) => new Date(p.created.getTime() + (i === 0 ? 0 : (span * DAY * i) / path.length)));
    const assigned = path.includes("PROCESSING") ? pick([admin, manager, manager2]) : null;
    const det = details(p.slug, p.created);
    const vendorId = path.includes("PROCESSING") ? vendorFor[p.slug] ?? null : null;
    const reqDate = new Date(p.created.getTime() + int(3, 20) * DAY);

    const req = await prisma.request.create({
      data: {
        trackingId,
        title: pick(titles[p.slug]!),
        description: `${pick(titles[p.slug]!)} for ${concerns[p.ci]!.name}. ${pick(["Required for smooth operation.", "Urgently needed by the team.", "As discussed with the department head.", "Budget is an estimate based on last purchase."])}`,
        concernId: concerns[p.ci]!.id,
        categoryId: cats[p.slug]!.id,
        requesterId: requester.id,
        departmentId: requester.departmentId,
        priority,
        quantity: ["office-supplies", "stationery", "cleaning"].includes(p.slug) ? int(2, 30) : null,
        estimatedBudget: est,
        approvedBudget: approved,
        requiredDate: reqDate,
        status: final,
        details: det,
        progress: final === "COMPLETED" ? 100 : final === "PROCESSING" ? int(20, 80) : 0,
        assignedToId: assigned?.id ?? null,
        vendorId,
        approvedById: approved !== null ? reviewer.id : null,
        approvedAt: approved !== null ? stepTimes[path.indexOf("APPROVED")] : null,
        completedAt: final === "COMPLETED" ? stepTimes[stepTimes.length - 1] : null,
        completionNotes: final === "COMPLETED" ? pick(["Delivered and received by requester.", "Work completed and verified.", "Invoice settled.", "Done as requested."]) : null,
        processingNotes: path.includes("PROCESSING") ? pick(["Quotation collected from vendor.", "Vendor confirmed delivery date.", "Work order issued."]) : null,
        createdAt: p.created,
        updatedAt: stepTimes[stepTimes.length - 1],
      },
    });

    for (let i = 0; i < path.length; i++) {
      const to = path[i]!;
      const by = i === 0 ? requester : to === "CANCELLED" ? requester : to === "PROCESSING" || to === "COMPLETED" ? assigned ?? reviewer : reviewer;
      const note =
        to === "SUBMITTED" ? "Request submitted" : to === "REJECTED" ? pick(["Not within this quarter’s budget.", "Duplicate of an earlier request.", "Please use existing stock."]) : to === "MORE_INFO_REQUIRED" ? pick(["Please attach a quotation.", "Clarify the quantity needed.", "Which department will use this?"]) : to === "APPROVED" ? "Approved as per policy." : to === "ON_HOLD" ? "On hold until next budget cycle." : to === "CANCELLED" ? "No longer required." : null;
      await prisma.requestStatusHistory.create({ data: { requestId: req.id, fromStatus: i === 0 ? null : path[i - 1], toStatus: to, note, changedById: by.id, createdAt: stepTimes[i] } });
      const dec = ({ APPROVED: "APPROVED", REJECTED: "REJECTED", MORE_INFO_REQUIRED: "MORE_INFO", ON_HOLD: "ON_HOLD" } as const)[to as "APPROVED"];
      if (dec) await prisma.approval.create({ data: { requestId: req.id, decision: dec, comment: note, approvedAmount: to === "APPROVED" ? approved : null, decidedById: by.id, createdAt: stepTimes[i] } });
      await prisma.activityLog.create({
        data: {
          userId: by.id,
          action: i === 0 ? "CREATE" : dec ?? "STATUS_CHANGE",
          entityType: "Request",
          entityId: req.id,
          description: i === 0 ? `Submitted ${trackingId} – ${req.title}` : `${trackingId}: ${path[i - 1]} → ${to}`,
          createdAt: stepTimes[i],
        },
      });
    }

    if (final === "COMPLETED" && est > 0) {
      const actual = round((approved ?? est) * (0.8 + rnd() * 0.3), 10);
      const method = actual < 6000 && rnd() < 0.6 ? "Petty Cash" : pick(["Bank Transfer", "Cheque", "bKash", "Cash"]);
      addExpense({ description: `${trackingId} – ${req.title}`, amount: actual, expenseDate: req.completedAt!, concernId: req.concernId, categoryId: req.categoryId, vendorId, requestId: req.id, paymentMethod: method, createdById: (assigned ?? reviewer).id });
      await prisma.request.update({ where: { id: req.id }, data: { actualCost: actual, updatedAt: req.updatedAt } });
    }
    if (final === "PROCESSING" && est > 0 && rnd() < 0.4) {
      const part = round(est * 0.4, 10);
      addExpense({ description: `${trackingId} – advance payment`, amount: part, expenseDate: stepTimes[stepTimes.length - 1]!, concernId: req.concernId, categoryId: req.categoryId, vendorId, requestId: req.id, paymentStatus: "PARTIAL", paymentMethod: "Bank Transfer" });
      await prisma.request.update({ where: { id: req.id }, data: { actualCost: part, updatedAt: req.updatedAt } });
    }
    if (p.slug === "vendor" && final === "COMPLETED") {
      // enlisted vendor appears in vendor list
    }
  }
  for (const [year, last] of Object.entries(counters)) await prisma.requestCounter.upsert({ where: { year: Number(year) }, create: { year: Number(year), last }, update: { last } });

  // ── Fuel ──
  const fuelRows: Prisma.FuelRecordUncheckedCreateInput[] = [];
  for (const v of vehicles) {
    let odo = int(20000, 80000);
    for (let d = 290; d > 0; d -= int(8, 16)) {
      const date = daysAgo(d);
      const litres = int(25, v.fuelType === "Diesel" ? 70 : 45);
      const rate = v.fuelType === "Diesel" ? 114 : 135;
      odo += int(250, 600);
      const total = litres * rate;
      const expId = addExpense({ description: `Fuel ${litres}L ${v.fuelType} – ${v.registrationNo}`, amount: total, expenseDate: date, concernId: v.concernId!, categoryId: cats.fuel!.id, vendorId: V("Padma").id, paymentMethod: rnd() < 0.3 ? "Petty Cash" : "Cash" });
      fuelRows.push({ vehicleId: v.id, concernId: v.concernId, fillDate: date, fuelType: v.fuelType, quantity: litres, unitPrice: rate, totalCost: total, odometer: odo, station: "Padma Filling Station", expenseId: expId, createdById: pick(processors).id, createdAt: date });
    }
  }

  // ── Vehicle maintenance ──
  const maintRows: Prisma.VehicleMaintenanceUncheckedCreateInput[] = [];
  for (const v of vehicles) {
    for (let d = 280; d > 10; d -= int(55, 95)) {
      const date = daysAgo(d);
      const type = pick(["SERVICING", "SERVICING", "REPAIR", "PARTS"] as const);
      const parts = type === "SERVICING" ? round(int(2500, 6000)) : round(int(3000, 25000));
      const labour = round(int(800, 5000));
      const desc = type === "SERVICING" ? "Engine oil, oil filter & general servicing" : type === "REPAIR" ? pick(["Brake system repair", "AC compressor repair", "Suspension repair"]) : pick(["Tyre replacement (2 pcs)", "Battery replacement", "Brake pads"]);
      const expId = addExpense({ description: `${type === "SERVICING" ? "Servicing" : type === "REPAIR" ? "Repair" : "Spare parts"} – ${v.registrationNo}: ${desc}`, amount: parts + labour, expenseDate: date, concernId: v.concernId!, categoryId: cats["vehicle-maintenance"]!.id, vendorId: V("Rahman").id, paymentMethod: "Bank Transfer" });
      maintRows.push({ vehicleId: v.id, serviceDate: date, type, description: desc, partsCost: parts, labourCost: labour, totalCost: parts + labour, vendorId: V("Rahman").id, odometer: int(30000, 90000), nextServiceDate: type === "SERVICING" ? new Date(date.getTime() + 90 * DAY) : null, expenseId: expId, createdById: pick(processors).id, createdAt: date });
    }
  }

  // ── Utility bills (last 7 months) ──
  const billRows: Prisma.UtilityBillUncheckedCreateInput[] = [];
  const utilVendor = { ELECTRICITY: V("Dhaka Electric").id, GAS: V("Titas").id, WATER: null, INTERNET: V("Link3").id } as const;
  for (let m = 6; m >= 0; m--) {
    const bm = monthStart(m + 1);
    for (const c of concerns) {
      for (const type of ["ELECTRICITY", "GAS", "WATER", "INTERNET"] as const) {
        if (type === "GAS" && rnd() < 0.5) continue;
        const amount = type === "ELECTRICITY" ? round(int(18000, 65000), 10) : type === "GAS" ? round(int(2500, 9000), 10) : type === "WATER" ? round(int(1500, 6000), 10) : round(int(5000, 15000), 100);
        const due = new Date(bm.getTime() + (44 + int(0, 6)) * DAY);
        const paid = m >= 1 || rnd() < 0.3;
        const paidDate = paid ? new Date(due.getTime() - int(1, 8) * DAY) : null;
        const expId = paid && paidDate! < NOW ? addExpense({ description: `${type.charAt(0) + type.slice(1).toLowerCase()} bill ${bm.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "Asia/Dhaka" })} – ${c.name}`, amount, expenseDate: paidDate!, concernId: c.id, categoryId: cats.utilities!.id, vendorId: utilVendor[type], paymentMethod: "Bank Transfer" }) : null;
        billRows.push({ utilityType: type, concernId: c.id, vendorId: utilVendor[type], accountNo: `${type.slice(0, 3)}-${c.code}-${1000 + concerns.indexOf(c)}`, billMonth: bm, amount, dueDate: due, status: expId ? "PAID" : "UNPAID", paidDate: expId ? paidDate : null, expenseId: expId, createdById: pick(processors).id, createdAt: new Date(bm.getTime() + 33 * DAY) });
      }
    }
  }

  // ── Small petty cash expenses (tea, conveyance) ──
  for (let d = 290; d > 0; d -= int(3, 7)) {
    const date = daysAgo(d);
    addExpense({ description: pick(["Tea & snacks for meeting", "Local conveyance (CNG)", "Photocopy charges", "Courier charge", "Light bulbs", "Office plants watering"]), amount: round(int(150, 2500), 10), expenseDate: date, concernId: pick(concerns).id, categoryId: cats["petty-cash"]!.id, paymentMethod: "Petty Cash" });
  }

  for (const pr of purchaseRows) {
    await prisma.purchase.create({ data: { ...pr.p, items: { create: pr.items } } });
  }
  // write expenses
  expenses.sort((a, b) => (a.expenseDate as Date).getTime() - (b.expenseDate as Date).getTime());
  for (const e of expenses) {
    const { _petty, ...data } = e;
    void _petty;
    await prisma.expense.create({ data: data as Prisma.ExpenseUncheckedCreateInput });
  }
  for (const s of stockMoves.sort((a, b) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime())) await prisma.stockMovement.create({ data: s });
  for (const it of Object.values(inv)) await prisma.inventoryItem.update({ where: { id: it.id }, data: { quantityOnHand: it.qty } });
  for (const f of fuelRows) await prisma.fuelRecord.create({ data: f });
  for (const m of maintRows) await prisma.vehicleMaintenance.create({ data: m });
  for (const b of billRows) await prisma.utilityBill.create({ data: b });

  // petty cash ledger in date order with monthly top-ups
  type Ev = { date: Date; type: "FUND_IN" | "EXPENSE"; amount: number; description: string; concernId?: string | null; requestId?: string | null; expenseId?: string };
  const evs: Ev[] = expenses.filter((e) => e._petty).map((e) => ({ date: e.expenseDate as Date, type: "EXPENSE", amount: Number(e.amount), description: e.description, concernId: e.concernId, requestId: e.requestId ?? null, expenseId: e.id! }));
  for (let m = 10; m >= 0; m--) evs.push({ date: new Date(monthStart(m).getTime() + 7 * 3600 * 1000), type: "FUND_IN", amount: 60000, description: "Monthly petty cash fund from Accounts" });
  evs.sort((a, b) => a.date.getTime() - b.date.getTime());
  let bal = 0;
  for (const ev of evs) {
    if (ev.date > NOW) continue;
    if (ev.type === "EXPENSE" && bal < ev.amount) {
      bal += 30000;
      await prisma.pettyCashTransaction.create({ data: { type: "FUND_IN", amount: 30000, balanceAfter: bal, description: "Additional petty cash top-up", txnDate: ev.date, createdById: admin.id, createdAt: new Date(ev.date.getTime() - 60000) } });
    }
    bal += ev.type === "EXPENSE" ? -ev.amount : ev.amount;
    await prisma.pettyCashTransaction.create({ data: { type: ev.type, amount: ev.amount, balanceAfter: bal, description: ev.description, txnDate: ev.date, concernId: ev.concernId ?? null, requestId: ev.requestId ?? null, expenseId: ev.expenseId ?? null, createdById: pick(processors).id, createdAt: ev.date } });
  }

  // ── SIM cards ──
  const ops = ["Grameenphone", "Robi", "Banglalink"];
  for (let i = 0; i < 16; i++) {
    const u = i < execs.length ? execs[i]! : i < execs.length + 3 ? processors[i - execs.length]! : null;
    const prefix = pick(["017", "018", "019", "013", "016"]);
    await prisma.simCard.create({
      data: {
        mobileNumber: `${prefix}${String(int(10000000, 99999999))}`,
        operator: prefix === "018" || prefix === "016" ? "Robi" : prefix === "019" ? "Banglalink" : pick(ops.slice(0, 1)),
        userId: u?.id ?? null,
        concernId: u?.concernId ?? pick(concerns).id,
        monthlyLimit: pick([500, 1000, 1500, 2000]),
        monthlyBill: round(int(300, 1800), 10),
        assignedDate: daysAgo(int(30, 600)),
        status: u ? "ACTIVE" : pick(["ACTIVE", "SUSPENDED", "RETURNED"]),
        notes: u ? null : "Pool SIM",
      },
    });
  }

  // ── Notifications (sample) ──
  const latest = await prisma.request.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { concern: true } });
  for (const r of latest) {
    for (const u of [admin, manager, manager2]) {
      await prisma.notification.create({ data: { userId: u.id, type: "REQUEST_SUBMITTED", title: `New request ${r.trackingId}`, message: `${r.concern.name} submitted “${r.title}”.`, link: `/requests/${r.id}`, isRead: rnd() < 0.4, createdAt: r.createdAt } });
    }
  }
  await prisma.activityLog.create({ data: { userId: admin.id, action: "SEED", entityType: "System", description: "Demo data loaded" } });
  console.log(`Demo data ready: ${reqPlan.length} requests, ${expenses.length} expenses. Login with admin@p2p.local / manager@p2p.local / executive@p2p.local, password Demo@1234`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });

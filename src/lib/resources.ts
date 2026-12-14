import "server-only";
import { z } from "zod";
import { makeCrud, zOptStr, zReqStr, zOptDate, zMoney, zOptId, zBool } from "./crud";
import { badRequest } from "./api";

export const vendors = makeCrud({
  model: "vendor",
  entityType: "Vendor",
  label: (r) => r.name,
  viewPerm: "vendor.view",
  managePerm: "vendor.manage",
  orderBy: { name: "asc" },
  schema: z.object({
    name: zReqStr("Vendor name"),
    companyName: zOptStr(),
    contactPerson: zOptStr(),
    phone: zOptStr(40),
    email: z
      .string()
      .trim()
      .email("Enter a valid email")
      .optional()
      .nullable()
      .or(z.literal(""))
      .transform((v) => v || null),
    address: zOptStr(),
    serviceCategory: zOptStr(),
    paymentInfo: zOptStr(),
    notes: zOptStr(2000),
    status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
  }),
});

export const vehicles = makeCrud({
  model: "vehicle",
  entityType: "Vehicle",
  label: (r) => r.registrationNo,
  viewPerm: "transport.view",
  managePerm: "transport.manage",
  orderBy: { registrationNo: "asc" },
  schema: z.object({
    registrationNo: zReqStr("Registration number", 40),
    model: zReqStr("Model"),
    vehicleType: zReqStr("Vehicle type", 40),
    fuelType: zReqStr("Fuel type", 40),
    seatCapacity: z.coerce.number().int().min(1).max(100).optional().nullable(),
    concernId: zOptId,
    driverName: zOptStr(),
    driverPhone: zOptStr(40),
    status: z.enum(["AVAILABLE", "ON_TRIP", "IN_MAINTENANCE", "INACTIVE"]).default("AVAILABLE"),
    nextServiceDate: zOptDate,
    notes: zOptStr(2000),
  }),
});

export const sims = makeCrud({
  model: "simCard",
  entityType: "SimCard",
  label: (r) => r.mobileNumber,
  viewPerm: "records.view",
  managePerm: "records.manage",
  orderBy: { mobileNumber: "asc" },
  schema: z.object({
    mobileNumber: z.string().trim().regex(/^(\+?88)?01[3-9]\d{8}$/, "Enter a valid Bangladeshi mobile number"),
    operator: zReqStr("Operator", 40),
    userId: zOptId,
    concernId: zOptId,
    monthlyLimit: zMoney("Monthly limit").default(0),
    monthlyBill: zMoney("Monthly bill").default(0),
    assignedDate: zOptDate,
    status: z.enum(["ACTIVE", "SUSPENDED", "RETURNED", "LOST"]).default("ACTIVE"),
    notes: zOptStr(1000),
  }),
});

export const inventoryItems = makeCrud({
  model: "inventoryItem",
  entityType: "InventoryItem",
  label: (r) => r.name,
  viewPerm: "inventory.view",
  managePerm: "inventory.manage",
  orderBy: { name: "asc" },
  schema: z.object({
    name: zReqStr("Item name"),
    sku: zReqStr("Item code", 40),
    categoryId: zReqStr("Category"),
    unit: zReqStr("Unit", 20),
    reorderLevel: z.coerce.number().int().min(0).max(1_000_000),
    unitCost: zMoney("Unit cost"),
    isActive: zBool.default(true),
  }),
  // quantityOnHand only changes through stock movements
});

export const concerns = makeCrud({
  model: "concern",
  entityType: "Concern",
  label: (r) => r.name,
  viewPerm: null,
  managePerm: "concerns.manage",
  orderBy: { name: "asc" },
  schema: z.object({
    name: zReqStr("Concern name", 120),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{1,10}$/, "Short code: up to 10 letters/numbers"),
    description: zOptStr(1000),
    address: zOptStr(),
    isActive: zBool.default(true),
  }),
});

export const departments = makeCrud({
  model: "department",
  entityType: "Department",
  label: (r) => r.name,
  viewPerm: null,
  managePerm: "concerns.manage",
  orderBy: { name: "asc" },
  schema: z.object({ name: zReqStr("Department name", 120), isActive: zBool.default(true) }),
  beforeWrite: (d) => {
    if (d.name === "") throw badRequest("Department name is required");
    return d;
  },
});

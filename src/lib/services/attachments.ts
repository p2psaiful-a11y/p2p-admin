import "server-only";
import type { CurrentUser } from "../auth";
import { can, type Permission } from "../permissions";
import { badRequest, forbidden } from "../api";
import { getVisibleRequest } from "./requests";
import { EDITABLE_BY_REQUESTER } from "../status";

const ENTITY_PERMS: Record<string, [Permission, Permission]> = {
  expense: ["expense.view", "expense.manage"],
  pettyCash: ["pettycash.view", "pettycash.manage"],
  utilityBill: ["records.view", "records.manage"],
  purchase: ["inventory.view", "inventory.manage"],
  vendor: ["vendor.view", "vendor.manage"],
};

export async function assertAttachmentAccess(user: CurrentUser, entityType: string, entityId: string, mode: "read" | "write") {
  if (!entityId) throw badRequest("Missing record");
  if (entityType === "request") {
    const r = await getVisibleRequest(user, entityId);
    if (mode === "write" && !can(user, "request.process")) {
      if (r.requesterId !== user.id) throw forbidden();
      if (!EDITABLE_BY_REQUESTER.includes(r.status) && r.status !== "UNDER_REVIEW")
        throw forbidden("Documents can no longer be added to this request");
    }
    return;
  }
  const perms = ENTITY_PERMS[entityType];
  if (!perms) throw badRequest("Unknown record type");
  if (!can(user, perms[mode === "read" ? 0 : 1])) throw forbidden();
}

import type { Priority, RequestStatus } from "@prisma/client";

export const STATUS_LABEL: Record<RequestStatus, string> = {
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under Review",
  MORE_INFO_REQUIRED: "More Info Required",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PROCESSING: "Processing",
  ON_HOLD: "On Hold",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const STATUS_ORDER: RequestStatus[] = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "MORE_INFO_REQUIRED",
  "APPROVED",
  "REJECTED",
  "PROCESSING",
  "ON_HOLD",
  "COMPLETED",
  "CANCELLED",
];

/** Badge style (monochrome theme with restrained semantic accents). */
export const STATUS_STYLE: Record<RequestStatus, string> = {
  SUBMITTED: "bg-white text-neutral-900 ring-neutral-300",
  UNDER_REVIEW: "bg-neutral-100 text-neutral-900 ring-neutral-300",
  MORE_INFO_REQUIRED: "bg-amber-50 text-amber-800 ring-amber-200",
  APPROVED: "bg-neutral-900 text-white ring-neutral-900",
  REJECTED: "bg-red-50 text-red-700 ring-red-200",
  PROCESSING: "bg-neutral-700 text-white ring-neutral-700",
  ON_HOLD: "bg-neutral-200 text-neutral-700 ring-neutral-300",
  COMPLETED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  CANCELLED: "bg-neutral-50 text-neutral-400 ring-neutral-200 line-through",
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
  URGENT: "Urgent",
};

export const PRIORITY_STYLE: Record<Priority, string> = {
  LOW: "text-neutral-500 bg-neutral-50 ring-neutral-200",
  NORMAL: "text-neutral-700 bg-white ring-neutral-300",
  HIGH: "text-neutral-900 bg-neutral-100 ring-neutral-400 font-semibold",
  URGENT: "text-white bg-red-600 ring-red-600 font-semibold",
};

/** Statuses a reviewer/processor may move a request to, from a given status. */
export const TRANSITIONS: Record<RequestStatus, RequestStatus[]> = {
  SUBMITTED: ["UNDER_REVIEW", "APPROVED", "REJECTED", "MORE_INFO_REQUIRED", "ON_HOLD", "CANCELLED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED", "MORE_INFO_REQUIRED", "ON_HOLD", "CANCELLED"],
  MORE_INFO_REQUIRED: ["UNDER_REVIEW", "REJECTED", "CANCELLED"],
  APPROVED: ["PROCESSING", "ON_HOLD", "CANCELLED"],
  PROCESSING: ["COMPLETED", "ON_HOLD", "CANCELLED"],
  ON_HOLD: ["UNDER_REVIEW", "APPROVED", "PROCESSING", "REJECTED", "CANCELLED"],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

/** Statuses counted as "pending" (waiting for admin action). */
export const PENDING_STATUSES: RequestStatus[] = ["SUBMITTED", "UNDER_REVIEW", "MORE_INFO_REQUIRED", "ON_HOLD"];
export const OPEN_STATUSES: RequestStatus[] = [...PENDING_STATUSES, "APPROVED", "PROCESSING"];
/** Requester may still edit while in these statuses (before processing starts). */
export const EDITABLE_BY_REQUESTER: RequestStatus[] = ["SUBMITTED", "MORE_INFO_REQUIRED"];

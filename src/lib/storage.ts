import "server-only";
import path from "node:path";
import fs from "node:fs/promises";
import crypto from "node:crypto";

/**
 * Local-disk file storage. Files live under UPLOAD_DIR (default ./storage/uploads)
 * so they can be copied / backed up with the rest of the app. Swap this module
 * for S3-compatible storage later without touching callers.
 */
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "./storage/uploads");
export const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_MB || 10) * 1024 * 1024;

export const ALLOWED_TYPES: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "application/vnd.ms-excel": [".xls"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/msword": [".doc"],
  "text/csv": [".csv"],
};

const MAGIC: Array<[string, number[]]> = [
  ["application/pdf", [0x25, 0x50, 0x44, 0x46]],
  ["image/png", [0x89, 0x50, 0x4e, 0x47]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
];

export function validateUpload(name: string, type: string, buf: Buffer) {
  if (buf.length === 0) return "File is empty";
  if (buf.length > MAX_UPLOAD_BYTES) return `File is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB`;
  const ext = path.extname(name).toLowerCase();
  const allowed = ALLOWED_TYPES[type];
  if (!allowed || !allowed.includes(ext)) return "File type not allowed (PDF, images, Word, Excel, CSV only)";
  const magic = MAGIC.find(([t]) => t === type);
  if (magic && !magic[1].every((b, i) => buf[i] === b)) return "File content does not match its type";
  return null;
}

export function safeFileName(name: string) {
  return path.basename(name).replace(/[^\w.\- ()]+/g, "_").slice(0, 150) || "file";
}

export async function saveFile(buf: Buffer, originalName: string) {
  const d = new Date();
  const dir = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const key = `${dir}/${crypto.randomUUID()}${path.extname(originalName).toLowerCase()}`;
  const full = path.join(UPLOAD_DIR, key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, buf);
  return key;
}

export function filePath(key: string) {
  const full = path.resolve(UPLOAD_DIR, key);
  if (!full.startsWith(UPLOAD_DIR + path.sep)) throw new Error("Invalid storage key");
  return full;
}

export async function deleteFile(key: string) {
  await fs.rm(filePath(key), { force: true });
}

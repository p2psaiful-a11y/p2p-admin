"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileText, Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/confirm";
import { useToast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/misc";
import { api } from "@/lib/client";
import { fmtDateTime } from "@/lib/format";

export interface AttachmentRow { id: string; fileName: string; kind: string; size: number; mimeType: string; createdAt: string; uploadedBy: string; canDelete: boolean }

const KINDS = [
  ["SUPPORTING", "Supporting document"],
  ["QUOTATION", "Quotation"],
  ["INVOICE", "Invoice"],
  ["RECEIPT", "Receipt"],
  ["TICKET", "Ticket"],
  ["BILL", "Bill"],
];

export function Attachments({ entityType, entityId, rows, canUpload, processor }: { entityType: string; entityId: string; rows: AttachmentRow[]; canUpload: boolean; processor: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [kind, setKind] = useState("SUPPORTING");
  const [busy, setBusy] = useState(false);
  const [del, setDel] = useState<AttachmentRow | null>(null);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    for (const f of Array.from(files)) {
      const fd = new FormData();
      fd.append("file", f);
      fd.append("entityType", entityType);
      fd.append("entityId", entityId);
      fd.append("kind", kind);
      try {
        await api("/api/attachments", { body: fd });
        toast.success(`Uploaded ${f.name}`);
      } catch (e) {
        toast.error(`${f.name}: ${(e as Error).message}`);
      }
    }
    setBusy(false);
    router.refresh();
  }

  return (
    <div>
      {canUpload && (
        <div className="no-print flex flex-wrap items-center gap-2 border-b border-neutral-100 px-5 py-3">
          {processor && (
            <Select value={kind} onChange={(e) => setKind(e.target.value)} className="h-9 w-48" aria-label="Document type">
              {KINDS.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </Select>
          )}
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl bg-neutral-950 px-3.5 text-sm font-medium text-white hover:bg-neutral-800">
            <Upload className="size-4" /> {busy ? "Uploading…" : "Upload files"}
            <input type="file" multiple className="sr-only" disabled={busy} accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
          </label>
          <span className="text-xs text-neutral-500">PDF, images, Word, Excel · max 10 MB</span>
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyState title="No documents attached" className="py-8" />
      ) : (
        <ul className="divide-y divide-neutral-100">
          {rows.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-5 py-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-neutral-100 text-neutral-600">
                {a.mimeType.startsWith("image/") ? <ImageIcon className="size-4" /> : <FileText className="size-4" />}
              </span>
              <span className="min-w-0 flex-1">
                <a href={`/api/attachments/${a.id}`} target="_blank" rel="noreferrer" className="block truncate text-sm font-medium text-neutral-900 hover:underline">{a.fileName}</a>
                <span className="block truncate text-xs text-neutral-500">
                  {KINDS.find((k) => k[0] === a.kind)?.[1]} · {(a.size / 1024).toFixed(0)} KB · {a.uploadedBy} · {fmtDateTime(a.createdAt)}
                </span>
              </span>
              <a href={`/api/attachments/${a.id}`} download className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100" aria-label="Download">
                <Download className="size-4" />
              </a>
              {a.canDelete && (
                <Button variant="ghost" size="icon" onClick={() => setDel(a)} aria-label="Remove">
                  <Trash2 />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!del}
        onClose={() => setDel(null)}
        danger
        title="Remove document?"
        message={<>“{del?.fileName}” will be removed. This is recorded in the activity log.</>}
        confirmLabel="Remove"
        onConfirm={async () => {
          try {
            await api(`/api/attachments/${del!.id}`, { method: "DELETE" });
            toast.success("Document removed");
            router.refresh();
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
      />
    </div>
  );
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";
import { FormDialog, type FormField } from "@/components/ui/form-dialog";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";

/** Edit + delete icon buttons for a table row. */
export function RowActions({
  edit,
  del,
}: {
  edit?: { title: string; endpoint: string; fields: FormField[]; initial: Record<string, unknown>; icon?: React.ComponentType<{ className?: string }>; transform?: (v: Record<string, unknown>) => Record<string, unknown> };
  del?: { endpoint: string; label: string; message?: string };
}) {
  const router = useRouter();
  const toast = useToast();
  const [e, setE] = useState(false);
  const [d, setD] = useState(false);
  return (
    <div className="flex justify-end gap-1">
      {edit && (
        <>
          <Button variant="ghost" size="icon" onClick={() => setE(true)} aria-label="Edit" title="Edit">
            <Pencil />
          </Button>
          <FormDialog open={e} onClose={() => setE(false)} title={edit.title} icon={edit.icon} endpoint={edit.endpoint} method="PATCH" fields={edit.fields} initial={edit.initial} transform={edit.transform} successMessage="Changes saved" />
        </>
      )}
      {del && (
        <>
          <Button variant="ghost" size="icon" onClick={() => setD(true)} aria-label="Delete" title="Delete" className="hover:bg-red-50 hover:text-red-600">
            <Trash2 />
          </Button>
          <ConfirmDialog
            open={d}
            onClose={() => setD(false)}
            danger
            title={`Delete ${del.label}?`}
            message={del.message ?? "This cannot be undone. The deletion is recorded in the activity log."}
            confirmLabel="Delete"
            onConfirm={async () => {
              try {
                await api(del.endpoint, { method: "DELETE" });
                toast.success("Deleted");
                router.refresh();
              } catch (err) {
                toast.error((err as Error).message);
              }
            }}
          />
        </>
      )}
    </div>
  );
}

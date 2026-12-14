"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";

export function CommentBox({ id }: { id: string }) {
  const router = useRouter();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="no-print flex flex-col gap-2 border-t border-neutral-100 p-4 sm:flex-row sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!body.trim()) return;
        setBusy(true);
        try {
          await api(`/api/requests/${id}/comments`, { body: { body } });
          setBody("");
          router.refresh();
        } catch (err) {
          toast.error((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a comment or reply…" className="min-h-[44px] flex-1" rows={2} />
      <Button type="submit" loading={busy} disabled={!body.trim()}>
        <Send /> Send
      </Button>
    </form>
  );
}

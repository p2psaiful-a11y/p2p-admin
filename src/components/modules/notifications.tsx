"use client";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";

export function MarkAllRead() {
  const router = useRouter();
  const toast = useToast();
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        await api("/api/notifications", { body: { all: true } });
        toast.success("All notifications marked as read");
        router.refresh();
      }}
    >
      <CheckCheck /> Mark all as read
    </Button>
  );
}

export function MarkRead({ id, children }: { id: string; children: React.ReactNode }) {
  const router = useRouter();
  return (
    <span
      onClickCapture={() => {
        api("/api/notifications", { body: { ids: [id] } }).then(() => router.refresh());
      }}
    >
      {children}
    </span>
  );
}

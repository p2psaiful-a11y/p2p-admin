"use client";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return <EmptyState icon={AlertTriangle} title="Something went wrong" message="Please try again. If the problem continues, contact the administrator." action={<Button onClick={reset}><RotateCcw /> Try again</Button>} />;
}

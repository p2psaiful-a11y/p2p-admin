import { FileQuestion } from "lucide-react";
import { EmptyState } from "@/components/ui/misc";
import { LinkButton } from "@/components/ui/button";

export default function NotFound() {
  return <EmptyState icon={FileQuestion} title="Page not found" message="The record may have been removed, or you may not have access to it." action={<LinkButton href="/">Back to dashboard</LinkButton>} />;
}

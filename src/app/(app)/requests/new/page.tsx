import { PlusCircle } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { PageHeader } from "@/components/ui/misc";
import { RequestForm } from "@/components/requests/request-form";
import { requestFormOptions } from "@/lib/form-data";

export const metadata = { title: "New Request" };

export default async function NewRequestPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const user = await requirePage("request.create");
  const { category } = await searchParams;
  const opts = await requestFormOptions(user);
  return (
    <>
      <PageHeader icon={PlusCircle} title="New Request" description="Submit an administrative requirement. You’ll get a tracking ID right away." back={{ href: "/requests", label: "All requests" }} />
      <RequestForm {...opts} presetCategory={category} />
    </>
  );
}

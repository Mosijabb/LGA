import { AppLayout } from "@/components/layout";
import { PageSkeleton } from "@/components/feedback/page-skeleton";

export default function Loading() {
  return (
    <AppLayout>
      <PageSkeleton rows={8} />
    </AppLayout>
  );
}

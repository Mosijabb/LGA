import { DashboardClient } from "@/features/dashboard/DashboardClient";
import { AppLayout } from "@/components/layout";

export const metadata = { title: "Dashboard" };

/**
 * Public dashboard route. No authentication is required in this template;
 * authentication is an optional extension per the architecture spec.
 *
 * Stats are placeholder/demo data. Future applications replace this with
 * their own data layer.
 */
export default function DashboardRoute() {
  const user = {
    name: "Demo User",
    email: "demo@example.com",
    image: null,
    createdAt: "2024-01-15",
  };

  const stats = { chats: 3, messages: 12 };

  return (
    <AppLayout>
      <DashboardClient user={user} stats={stats} />
    </AppLayout>
  );
}

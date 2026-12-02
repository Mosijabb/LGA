import { AppLayout } from "@/components/layout";
import { SettingsClient } from "@/features/settings/SettingsClient";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

/**
 * Public settings route. No authentication is required in this template;
 * authentication is an optional extension per the architecture spec.
 *
 * User data is placeholder/demo data. Future applications replace this with
 * their own data layer.
 */
export default function SettingsRoute() {
  const user = {
    name: "Demo User",
    email: "demo@example.com",
    image: null,
    emailVerified: "2024-01-15",
    createdAt: "2024-01-15",
  };

  return (
    <AppLayout>
      <SettingsClient user={user} />
    </AppLayout>
  );
}

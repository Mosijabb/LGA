import { Header } from "@/components/layout/header";

import { SettingsNav } from "./settings-nav";

/**
 * Shared frame for the Settings sub-pages (Job preferences, Job sources). It
 * stays mounted while switching tabs; each tab is its own route.
 */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="max-w-[1100px]">
      <Header
        title="Settings"
        description="Choose what LGA searches for, where it searches, and when it prepares applications."
        className="mb-4"
      />
      <SettingsNav />
      <div className="pt-5">{children}</div>
    </div>
  );
}

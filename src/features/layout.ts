import { Bot, LayoutDashboard, Settings, Workflow } from "lucide-react";

import type { NavGroup } from "@/types/layout";

/**
 * Navigation tree for the application area.
 *
 * Single source of truth for the sidebar: pages compose `AppShell` with these
 * groups and let `AppShell` derive the active item from `usePathname()`.
 */
export const appNavGroups: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "Workflow", href: "/workflow", icon: Workflow },
    ],
  },
  {
    label: "AI",
    items: [{ label: "Playground", href: "/playground", icon: Bot }],
  },
  {
    label: "Account",
    items: [{ label: "Settings", href: "/settings", icon: Settings }],
  },
];
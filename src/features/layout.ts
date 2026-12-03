import {
  Bot,
  LayoutDashboard,
  Settings,
  Workflow,
  Search,
  Target,
  Briefcase,
  FileText,
} from "lucide-react";

import type { NavGroup } from "@/types/layout";

/**
 * Navigation tree for the LGA application area.
 */
export const appNavGroups: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "Discover Jobs", href: "/discover", icon: Search },
      { label: "My Matches", href: "/matches", icon: Target },
      { label: "Applications", href: "/applications", icon: Briefcase },
      { label: "CV & Profile", href: "/cv", icon: FileText },
    ],
  },
  {
    label: "AI Agent",
    items: [{ label: "Agent", href: "/agent", icon: Bot }],
  },
  {
    label: "Account",
    items: [{ label: "Settings", href: "/settings", icon: Settings }],
  },
];
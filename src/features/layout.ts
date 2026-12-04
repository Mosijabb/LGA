import {
  Bot,
  Briefcase,
  FileText,
  LayoutDashboard,
  Search,
  Settings,
  Kanban,
  BarChart2,
} from "lucide-react";

import type { NavGroup } from "@/types/layout";

/**
 * Navigation tree for the LGA application area. Ordered as the job-search
 * workflow runs: overview, discover, pipeline, track, prepare the CV, reports, agent, settings.
 */
export const appNavGroups: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "Discover Jobs", href: "/discover", icon: Search },
      { label: "Application Pipeline", href: "/pipeline", icon: Kanban },
      { label: "Applications", href: "/applications", icon: Briefcase },
      { label: "Master CV", href: "/cv", icon: FileText },
      { label: "Reports", href: "/reports", icon: BarChart2 },
    ],
  },
  {
    label: "Tools",
    items: [{ label: "AI Agent", href: "/agent", icon: Bot }],
  },
  {
    label: "Account",
    items: [{ label: "Settings", href: "/settings", icon: Settings }],
  },
];
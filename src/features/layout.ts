import {
  Bot,
  Briefcase,
  FileText,
  LayoutDashboard,
  Plug,
  Search,
  Settings,
} from "lucide-react";

import type { NavGroup } from "@/types/layout";

/**
 * Navigation tree for the LGA application area. Ordered as the job-search
 * workflow runs: overview, discover, track, prepare the CV, connect sources.
 * `/matches` and `/agent` remain routable and are reachable from Overview and
 * Discover, so the primary navigation stays focused.
 */
export const appNavGroups: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", href: "/dashboard", icon: LayoutDashboard },
      { label: "Discover Jobs", href: "/discover", icon: Search },
      { label: "Applications", href: "/applications", icon: Briefcase },
      { label: "Master CV", href: "/cv", icon: FileText },
      { label: "Job Sources", href: "/job-sources", icon: Plug },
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
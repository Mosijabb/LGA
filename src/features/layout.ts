import {
  Activity,
  Briefcase,
  ChartColumn,
  Compass,
  FileText,
  LayoutDashboard,
  Search,
  Settings,
  SquareKanban,
} from "lucide-react";

import type { NavGroup } from "@/types/layout";

/**
 * Navigation tree for the LGA application area, grouped by the job-search flow:
 * find roles, track applications, review progress, manage the account.
 * Job preferences and job sources are the two Settings tabs. The old /matches
 * and /job-sources URLs redirect to Jobs and Settings → Job sources.
 */
export const appNavGroups: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Home", href: "/", icon: LayoutDashboard },
      { label: "Discover", href: "/discover", icon: Compass },
      { label: "Jobs", href: "/jobs", icon: Search },
    ],
  },
  {
    label: "Applications",
    items: [
      { label: "Applications", href: "/applications", icon: Briefcase },
      { label: "Pipeline", href: "/pipeline", icon: SquareKanban },
    ],
  },
  {
    label: "Insights",
    items: [
      { label: "Activity", href: "/activity", icon: Activity },
      { label: "Reports", href: "/reports", icon: ChartColumn },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "CV and Profile", href: "/cv", icon: FileText },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

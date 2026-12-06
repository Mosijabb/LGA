import {
  Briefcase,
  FileText,
  LayoutDashboard,
  Search,
  Settings,
  Activity,
} from "lucide-react";

import type { NavGroup } from "@/types/layout";

/**
 * Navigation tree for the LGA application area.
 * Home (Control Center), Jobs, Applications, CV and Profile, Activity, Settings.
 * Reports is a tab inside Applications. Sources is a section inside Settings.
 */
export const appNavGroups: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Home", href: "/", icon: LayoutDashboard },
      { label: "Jobs", href: "/jobs", icon: Search },
      { label: "Applications", href: "/applications", icon: Briefcase },
      { label: "CV and Profile", href: "/cv", icon: FileText },
      { label: "Activity", href: "/activity", icon: Activity },
    ],
  },
  {
    label: "Account",
    items: [{ label: "Settings", href: "/settings", icon: Settings }],
  },
];
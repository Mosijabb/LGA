/**
 * Shared types for the application layout system.
 *
 * Navigation is *data*, not hard-coded: the shell renders whatever it is
 * given, which keeps `Sidebar` generic and lets each application declare its
 * own nav tree.
 */

import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";

/** Navigation state a consumer can highlight on load. */
export type ActiveNavState = "active" | "pending" | "disabled";

export interface NavItem {
  /** Visible label. */
  label: string;
  /** Route or href. */
  href: string;
  /** Optional icon rendered before the label. */
  icon?: LucideIcon;
  /** Optional badge rendered after the label (count or string). */
  badge?: string | number;
  /** Marks the item as unavailable rather than hiding it. */
  disabled?: boolean;
  /** Fully custom renderer; overrides the default link when provided. */
  render?: (props: { item: NavItem; isActive: boolean }) => React.ReactNode;
}

/** A group of nav items with an optional heading and a badge. */
export interface NavGroup {
  /** Group heading. */
  label: string;
  items: NavItem[];
  /** Optional icon for the group heading. */
  icon?: LucideIcon;
}

export interface SidebarProps {
  /** Show the brand block at the top (off inside the mobile drawer, which has its own). */
  showBrand?: boolean;
  /** Root of the navigation tree. */
  groups: NavGroup[];
  /** Current path, used to resolve the active item. */
  currentPath?: string;
  /** Called when a nav item is selected. */
  onNavigate?: (href: string) => void;
  /** Collapsible to icons-only mode. */
  collapsed?: boolean;
  className?: string;
}

export interface HeaderProps {
  /** Optional page title. */
  title?: string;
  /** Optional description shown under the title. */
  description?: string;
  /** Optional breadcrumb trail rendered above the title. */
  breadcrumbs?: NavItem[];
  /** Right-hand slot: user menu, search, actions. */
  actions?: React.ReactNode;
  className?: string;
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  /** Breadcrumbs rendered above the title. */
  breadcrumbs?: NavItem[];
  /** Primary action slot. */
  actions?: React.ReactNode;
  /** Optional secondary metadata shown under the description. */
  metadata?: React.ReactNode;
  className?: string;
}

export interface SectionProps {
  /** Section heading. */
  title?: string;
  description?: string;
  /** Controls rendered in the top-right of the section. */
  actions?: React.ReactNode;
  /** Controls rendered in the section's header. */
  toolbar?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  /** Render as a reference card (`.card` with a `.card-h` heading row). */
  card?: boolean;
  /** With `card`: no body padding, so a table or list can run edge to edge. */
  flush?: boolean;
}

export interface AppShellProps {
  children: React.ReactNode;
  groups: NavGroup[];
  currentPath?: string;
  sidebar?: React.ReactNode;
  /** Brand block shown at the top of the sidebar and the mobile drawer. */
  brand?: React.ReactNode;
  header?: React.ReactNode;
  /** Extra controls in the top bar, before the avatar (e.g. theme toggle). */
  actions?: React.ReactNode;
  /** Pins the sidebar to the viewport and scrolls only the content. */
  sidebarFixed?: boolean;
  /** The signed-in person shown in the account menu. */
  viewer?: { name: string | null; email: string; workspaceName: string | null } | null;
  className?: string;
}

export type { ComponentType, LucideIcon };

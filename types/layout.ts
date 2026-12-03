/**
 * Navigation types used by the configuration-driven Sidebar.
 *
 * Applications provide `NavGroup[]` to describe their navigation structure;
 * the Sidebar renders groups, items, badges, and disabled states generically.
 */

export interface NavItem {
  /** Link target. Required unless `render` is provided. */
  href?: string;
  /** Display label. */
  label: string;
  /** Optional lucide-react icon component. */
  icon?: React.ComponentType<{ className?: string }>;
  /** When true, the item is rendered but not navigable. */
  disabled?: boolean;
  /** Optional badge number shown on the right. */
  badge?: number;
  /** Custom renderer for fully custom items (replaces default link rendering). */
  render?: (props: {
    item: NavItem;
    isActive: boolean;
  }) => React.ReactNode;
}

export interface NavGroup {
  /** Section heading shown above the group's items. */
  label: string;
  /** Items in this group. */
  items: NavItem[];
}

export interface SidebarProps {
  groups: NavGroup[];
  /** Current path for `aria-current` highlighting. */
  currentPath?: string;
  /** Callback when a navigable item is clicked (receives `href`). */
  onNavigate?: (href: string) => void;
  /** Collapsed variant (shows icons only, hides labels). */
  collapsed?: boolean;
  className?: string;
}
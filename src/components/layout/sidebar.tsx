"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import type { NavGroup, NavItem, SidebarProps } from "@/types/layout";

/**
 * Configuration-driven navigation sidebar.
 *
 * The component owns no routing state: `groups` and `currentPath` come from
 * the caller (typically a layout that reads `params`/`usePathname`), so the
 * same component serves a marketing site, a dashboard and a full-screen app.
 *
 * Groups are always rendered; `items` may be empty, which renders the group
 * heading alone. Items with `disabled` are rendered but not navigable.
 */
export function Sidebar({
  groups,
  currentPath,
  onNavigate,
  collapsed = false,
  className,
}: SidebarProps) {
  return (
    <nav
      aria-label="Main navigation"
      className={cn(
        "flex h-full flex-col gap-5 overflow-y-auto border-r border-border bg-surface px-2.5 py-3",
        collapsed && "items-center gap-4 px-2",
        className
      )}
    >
      <div className="flex flex-1 flex-col gap-5">
        {groups.map((group) => (
          <SidebarGroup
            key={group.label}
            group={group}
            currentPath={currentPath}
            onNavigate={onNavigate}
            collapsed={collapsed}
          />
        ))}
      </div>
    </nav>
  );
}

export function SidebarGroup({
  group,
  currentPath,
  onNavigate,
  collapsed,
}: {
  group: NavGroup;
  currentPath?: string;
  onNavigate?: (href: string) => void;
  collapsed: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div
        className={cn(
          "px-2 pb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground",
          collapsed && "sr-only"
        )}
      >
        {group.label}
      </div>
      <ul className="flex flex-col gap-0.5">
        {group.items.map((item) => (
          <SidebarItem
            key={item.href}
            item={item}
            currentPath={currentPath}
            onNavigate={onNavigate}
            collapsed={collapsed}
          />
        ))}
      </ul>
    </div>
  );
}

export function SidebarItem({
  item,
  currentPath,
  onNavigate,
  collapsed,
}: {
  item: NavItem;
  currentPath?: string;
  onNavigate?: (href: string) => void;
  collapsed: boolean;
}) {
  const isActive = isItemActive(item.href, currentPath);

  if (item.render) {
    return item.render({ item, isActive });
  }

  const Icon = item.icon;
  const content = (
    <>
      {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      {!collapsed ? <span className="truncate">{item.label}</span> : null}
      {!collapsed && item.badge !== undefined ? (
        <span className="ml-auto shrink-0 rounded-full bg-surface-secondary px-1.5 py-0.5 text-xs text-muted-foreground">
          {item.badge}
        </span>
      ) : null}
    </>
  );

  const className = cn(
    "relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors duration-150",
    "hover:bg-surface-secondary hover:text-foreground",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
    collapsed && "justify-center",
    isActive &&
      "bg-primary/10 font-semibold text-primary before:absolute before:inset-y-1.5 before:-left-2.5 before:w-1 before:rounded-full before:bg-primary",
    item.disabled && "pointer-events-none opacity-40"
  );

  if (item.disabled) {
    return (
      <div className={className} aria-disabled="true">
        {content}
      </div>
    );
  }

  return (
    <li className="list-none">
      <Link
        href={item.href}
        className={className}
        aria-current={isActive ? "page" : undefined}
        onClick={() => onNavigate?.(item.href)}
      >
        {content}
      </Link>
    </li>
  );
}

export function isItemActive(href: string, currentPath?: string): boolean {
  if (!currentPath) {
    return false;
  }
  if (href === currentPath) {
    return true;
  }
  return href !== "/" && currentPath.startsWith(`${href}/`);
}


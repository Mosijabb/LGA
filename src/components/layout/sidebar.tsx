"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";
import type { NavGroup, NavItem, SidebarProps } from "@/types/layout";

/**
 * Configuration-driven navigation sidebar.
 *
 * Matches the reference design: 240px wide, white background, 1px right border,
 * sticky full height. Brand mark (28px indigo gradient square with "L") + "LGA"
 * + subtitle. Nav items: height 34px, radius 6px, icon 16px, active = soft
 * indigo background + indigo text. Small gray section labels. Count badges on
 * the right.
 */
export function Sidebar({
  groups,
  currentPath,
  onNavigate,
  className,
  showBrand = true,
}: SidebarProps) {
  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        "flex h-full w-60 flex-col border-r border-border bg-card",
        "p-3 lg:p-[16px_12px]",
        className
      )}
    >
      {/* Brand */}
      {showBrand ? (
      <div className="flex items-center gap-2.5 px-2 pb-4.5">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-[8px] bg-gradient-to-br from-indigo-500 to-indigo-700 text-white font-bold text-[13px] leading-none tracking-[-0.02em] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]">
          L
        </div>
        <div className="min-w-0">
          <b className="block text-[14.5px] leading-[1.2] tracking-[-0.01em] text-foreground">
            LGA
          </b>
          <small className="block text-[12px] text-muted-foreground">Job search workspace</small>
        </div>
      </div>
      ) : null}

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto" aria-label="Main navigation">
        <div className="flex flex-col gap-4">
          {groups.map((group) => (
            <SidebarGroup
              key={group.label}
              group={group}
              currentPath={currentPath}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </nav>

    </aside>
  );
}

export function SidebarGroup({
  group,
  currentPath,
  onNavigate,
}: {
  group: NavGroup;
  currentPath?: string;
  onNavigate?: (href: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="px-2.5 pb-1.5 text-[12px] font-medium text-muted-foreground">
        {group.label}
      </div>
      <ul className="flex flex-col gap-0.5" role="list">
        {group.items.map((item) => (
          <SidebarItem
            key={item.href}
            item={item}
            currentPath={currentPath}
            onNavigate={onNavigate}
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
}: {
  item: NavItem;
  currentPath?: string;
  onNavigate?: (href: string) => void;
}) {
  const isActive = isItemActive(item.href, currentPath);

  if (item.render) {
    return item.render({ item, isActive });
  }

  const Icon = item.icon;
  const content = (
    <>
      {Icon ? <Icon className="ic" aria-hidden="true" /> : null}
      <span className="truncate font-medium">{item.label}</span>
      {item.badge !== undefined ? (
        <span className="ml-auto shrink-0 text-[12px] font-medium text-muted-foreground" aria-hidden="true">
          {item.badge}
        </span>
      ) : null}
    </>
  );

  const className = cn(
    "relative flex h-[34px] items-center gap-2.5 rounded-[6px] px-2.5 text-label text-[var(--text-2)] transition-colors duration-150",
    "hover:bg-sunken",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    isActive && "bg-primary-soft text-primary",
    item.disabled && "pointer-events-none opacity-40"
  );

  if (item.disabled) {
    return (
      <li className="list-none">
        <div className={className} aria-disabled="true" aria-current={isActive ? "page" : undefined}>
          {content}
        </div>
      </li>
    );
  }

  return (
    <li className="list-none">
      <Link
        href={item.href}
        className={className}
        aria-current={isActive ? "page" : undefined}
        onClick={() => {
          onNavigate?.(item.href);
        }}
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


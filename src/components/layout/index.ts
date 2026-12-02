/**
 * Barrel for the application layout system.
 *
 * Exports the shell, its configuration-driven navigation parts, and the small
 * composition helpers. Consumers import from `@/components/layout` so imports
 * stay stable as the internal structure evolves.
 */
export { AppShell } from "./app-shell";
export { AppLayout } from "./app-layout";
export { Sidebar, SidebarGroup, SidebarItem, isItemActive } from "./sidebar";
export { Header } from "./header";
export { PageHeader } from "./page-header";
export { Section, SectionToolbar } from "./section";
export type { NavItem, NavGroup } from "@/types/layout";

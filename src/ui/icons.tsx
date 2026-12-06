"use client";

import { Icon } from "@astryxdesign/core/Icon";
import {
  Bell,
  Building2,
  CalendarCheck,
  Camera,
  ChevronRight,
  CircleCheck,
  ChevronsUpDown,
  CircleSlash,
  ClipboardCheck,
  ClipboardList,
  FileSignature,
  FolderKanban,
  LayoutDashboard,
  type LucideIcon,
  Plus,
  Settings,
  TriangleAlert,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";

// The product's icons, by meaning. Server components name an icon with its
// key; the component itself stays on the client side of the boundary.
export const ICONS = {
  dashboard: LayoutDashboard,
  projects: FolderKanban,
  tasks: ClipboardList,
  customers: Building2,
  employees: Users,
  settings: Settings,
  today: CalendarCheck,
  notifications: Bell,
  add: Plus,
  person: UserPlus,
  review: ClipboardCheck,
  problem: TriangleAlert,
  camera: Camera,
  open: ChevronRight,
  done: CircleCheck,
  blocked: CircleSlash,
  maintenance: Wrench,
  contracts: FileSignature,
  elevators: ChevronsUpDown,
  buildings: Building2,
} satisfies Record<string, LucideIcon>;

export type IconKey = keyof typeof ICONS;

// An icon by its meaning, usable from a server component.
export function Glyph({
  name,
  color = "secondary",
  size = "md",
  label,
}: {
  name: IconKey;
  color?: "primary" | "secondary" | "accent" | "success" | "warning" | "error" | "inherit";
  size?: "sm" | "md" | "lg";
  label?: string;
}) {
  return <Icon icon={ICONS[name]} color={color} size={size} label={label} />;
}

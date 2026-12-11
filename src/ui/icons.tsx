"use client";

import { Icon } from "@astryxdesign/core/Icon";
import {
  ArrowLeft,
  Bell,
  Building2,
  CalendarCheck,
  CalendarDays,
  Camera,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  ChartColumn,
  ChevronsUpDown,
  CircleSlash,
  ClipboardCheck,
  ClipboardList,
  FileSignature,
  FolderKanban,
  Languages,
  LayoutDashboard,
  type LucideIcon,
  Monitor,
  Moon,
  Package,
  Plus,
  Trash2,
  ScrollText,
  Search,
  Settings,
  Sun,
  TriangleAlert,
  UserPlus,
  Users,
  Wallet,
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
  remove: Trash2,
  person: UserPlus,
  review: ClipboardCheck,
  problem: TriangleAlert,
  camera: Camera,
  open: ChevronRight,
  done: CircleCheck,
  blocked: CircleSlash,
  maintenance: Wrench,
  contracts: FileSignature,
  calendar: CalendarDays,
  elevators: ChevronsUpDown,
  inventory: Package,
  finance: Wallet,
  reports: ChartColumn,
  audit: ScrollText,
  search: Search,
  buildings: Building2,
  back: ArrowLeft,
  sun: Sun,
  moon: Moon,
  system: Monitor,
  language: Languages,
  help: CircleHelp,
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

"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Home, Inbox, Layers, Settings, BookOpen, HelpCircle } from "lucide-react";

type Child = { label: string; href: string };
type Item = {
  label: string;
  icon: React.ReactNode;
  href?: string;
  badge?: number;
  children?: Child[];
};

const PRIMARY: Item[] = [
  { label: "Overview", icon: <Home size={18} />, href: "/" },
  {
    label: "Projects",
    icon: <Layers size={18} />,
    children: [
      { label: "All projects", href: "/projects" },
      { label: "In progress", href: "/projects?status=active" },
      { label: "Completed", href: "/projects?status=done" },
    ],
  },
  { label: "Inbox", icon: <Inbox size={18} />, href: "/inbox", badge: 3 },
  { label: "Settings", icon: <Settings size={18} />, href: "/settings" },
];

const SECONDARY: Item[] = [
  { label: "Documentation", icon: <BookOpen size={18} />, href: "/docs" },
  { label: "Help", icon: <HelpCircle size={18} />, href: "/help" },
];

export function Sidenav() {
  const [open, setOpen] = useState<string | null>("Projects");

  const renderItem = (item: Item, active: boolean) => {
    const hasChildren = !!item.children?.length;
    const isOpen = open === item.label;
    return (
      <div key={item.label}>
        <a
          href={item.href ?? "#"}
          onClick={(e) => {
            if (hasChildren) {
              e.preventDefault();
              setOpen(isOpen ? null : item.label);
            }
          }}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 16px",
            color: active ? "#f9fafb" : "#d1d5db",
            fontWeight: active ? 600 : 500,
            textDecoration: "none",
            borderLeft: active ? "3px solid #1f2937" : "3px solid transparent",
            cursor: "pointer",
          }}
        >
          <span style={{ display: "inline-flex" }}>{item.icon}</span>
          <span style={{ flex: 1 }}>{item.label}</span>
          {item.badge != null && (
            <span
              style={{
                width: 20,
                height: 20,
                borderRadius: "50%",
                backgroundColor: "#1f2937",
                color: "#fff",
                fontSize: 11,
                fontWeight: 600,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                lineHeight: 1,
              }}
            >
              {item.badge}
            </span>
          )}
          {hasChildren && (
            <ChevronDown
              size={16}
              style={{
                transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 150ms ease",
              }}
            />
          )}
        </a>
        {hasChildren && isOpen && (
          <div style={{ paddingLeft: 44, display: "flex", flexDirection: "column", gap: 6, padding: "6px 16px 6px 44px" }}>
            {item.children!.map((c) => (
              <a key={c.label} href={c.href} style={{ color: "#9ca3af", fontSize: 14, textDecoration: "none", padding: "4px 0" }}>
                {c.label}
              </a>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      style={{
        width: 260,
        height: "100vh",
        position: "fixed",
        top: 0,
        left: 0,
        backgroundColor: "#1f2937",
        color: "#f9fafb",
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ padding: "16px", display: "flex", alignItems: "center", gap: 10, borderBottom: "1px solid #374151", position: "sticky", top: 0, backgroundColor: "#1f2937" }}>
        <Layers size={22} color="#9ca3af" />
        <span style={{ fontWeight: 600, fontSize: 16 }}>Sky Tech Lifts</span>
      </div>
      <nav style={{ flex: 1, padding: "8px 0" }}>
        {PRIMARY.map((item) => renderItem(item, item.label === "Projects"))}
      </nav>
      <div style={{ borderTop: "1px solid #374151", padding: "8px 0" }}>
        {SECONDARY.map((item) => renderItem(item, false))}
      </div>
    </aside>
  );
}

export default Sidenav;

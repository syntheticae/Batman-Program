import { Box, CalendarDays, Dumbbell, FileText, TrendingUp } from "lucide-react";
import { triggerHaptic } from "@/lib/platform";

export type PrimaryTab = "today" | "program" | "studio" | "progress" | "report";

interface GlassTabBarProps {
  activeTab: PrimaryTab;
  onSelect: (tab: PrimaryTab) => void;
}

const TABS: { id: PrimaryTab; label: string; Icon: typeof Dumbbell }[] = [
  { id: "today", label: "Hari ini", Icon: Dumbbell },
  { id: "program", label: "Program", Icon: CalendarDays },
  { id: "studio", label: "Pustaka 3D & Plat", Icon: Box },
  { id: "progress", label: "Progres", Icon: TrendingUp },
  { id: "report", label: "Laporan", Icon: FileText },
];

export function GlassTabBar({ activeTab, onSelect }: GlassTabBarProps) {
  const activeIdx = Math.max(
    0,
    TABS.findIndex((t) => t.id === activeTab),
  );

  return (
    <>
      <div aria-hidden="true" className="tabbar-scrim" />
      <nav aria-label="Navigasi utama" className="glass-tabbar glass-floating">
      <div
        aria-hidden="true"
        className="glass-tab-lens"
        style={{ transform: `translateX(${activeIdx * 100}%)` }}
      />
      {TABS.map(({ id, label, Icon }) => {
        const isActive = id === activeTab;
        return (
          <button
            key={id}
            type="button"
            className="glass-tab-btn"
            aria-current={isActive ? "page" : undefined}
            aria-label={label}
            onClick={() => {
              if (!isActive) {
                void triggerHaptic("selection");
                onSelect(id);
              }
            }}
          >
            <Icon size={20} strokeWidth={isActive ? 2.15 : 1.65} aria-hidden="true" />
          </button>
        );
      })}
      </nav>
    </>
  );
}

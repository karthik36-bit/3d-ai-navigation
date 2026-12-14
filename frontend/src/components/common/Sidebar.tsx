import {
  Bot,
  Camera,
  Compass,
  Globe2,
  MapPin,
  Navigation,
  Settings,
} from "lucide-react";
import { useNavStore } from "@/stores/useNavStore";
import type { SidebarSection } from "@/types/navigation";
import { cn } from "@/utils/format";

const NAV_ITEMS: { id: SidebarSection; label: string; icon: typeof Compass }[] = [
  { id: "explore", label: "Explore", icon: Compass },
  { id: "world_3d", label: "3D World", icon: Globe2 },
  { id: "street_view", label: "Street View", icon: Camera },
  { id: "navigation", label: "Navigation", icon: Navigation },
  { id: "nearby", label: "Nearby", icon: MapPin },
  { id: "assistant", label: "AI Assistant", icon: Bot },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({ onFocusSearch }: { onFocusSearch: () => void }) {
  const sidebarSection = useNavStore((s) => s.sidebarSection);
  const setSidebarSection = useNavStore((s) => s.setSidebarSection);

  return (
    <aside className="flex w-16 lg:w-52 shrink-0 flex-col justify-between border-r border-slate-800/90 bg-[#0b1120] py-3 px-2">
      <div className="space-y-4">
        {/* Logo */}
        <button
          type="button"
          onClick={onFocusSearch}
          className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-slate-900/80"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-cyan-600 text-slate-950 font-bold shadow-lg shadow-sky-500/20">
            N3
          </div>
          <div className="hidden lg:block min-w-0">
            <p className="text-sm font-bold tracking-tight text-slate-100">NavisAI 3D</p>
            <p className="text-[10px] text-slate-400 truncate">Open Geo + AI</p>
          </div>
        </button>

        {/* Nav items */}
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = sidebarSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSidebarSection(item.id)}
                title={item.label}
                className={cn(
                  "flex w-full items-center justify-center lg:justify-start gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-sky-500/15 text-sky-300 border border-sky-500/30"
                    : "text-slate-400 hover:bg-slate-900 hover:text-slate-100"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden lg:inline truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="hidden lg:block rounded-xl border border-slate-800/80 bg-slate-900/50 p-2.5 text-[10px] text-slate-400">
        <p className="font-semibold text-slate-300">Non-Google GIS Stack</p>
        <p className="mt-0.5 leading-relaxed">
          MapLibre • Cesium ion • OSRM • Geoapify • Mapillary • Groq
        </p>
      </div>
    </aside>
  );
}

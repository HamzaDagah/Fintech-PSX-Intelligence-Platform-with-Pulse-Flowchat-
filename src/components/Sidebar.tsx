import {
  Activity,
  BarChart3,
  Briefcase,
  Compass,
  Filter,
  LayoutDashboard,
  Network,
  Star,
} from 'lucide-react';
import React from 'react';
import { NavigationSection } from '../types/market';

interface SidebarProps {
  activeSection: NavigationSection;
  onNavigate: (section: NavigationSection) => void;
  watchlistCount: number;
  portfolioCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: {
  id: NavigationSection;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', label: 'Market Overview', subtitle: 'Indices & breadth', icon: LayoutDashboard },
  { id: 'explorer', label: 'Stock Explorer', subtitle: '32 PSX equities', icon: Compass },
  { id: 'technical', label: 'Technical Analysis', subtitle: 'Candles & indicators', icon: BarChart3 },
  { id: 'pulse-flow', label: 'Pulse Flow', subtitle: 'Heatmap & order book', icon: Network },
  { id: 'screener', label: 'Stock Screener', subtitle: 'Technical filters', icon: Filter },
  { id: 'portfolio', label: 'Portfolio Tracker', subtitle: 'Simulated holdings', icon: Briefcase },
  { id: 'watchlist', label: 'Watchlist', subtitle: 'Saved symbols', icon: Star },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onNavigate,
  watchlistCount,
  portfolioCount,
  mobileOpen,
  onCloseMobile,
}) => {
  const navContent = (
    <div className="flex h-full flex-col justify-between bg-[#101820] border-r border-white/[0.08] w-[248px] select-none">
      <div>
        <div className="px-5 py-5 border-b border-white/[0.07] flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-[#00FFA3]/12 border border-[#00FFA3]/40 flex items-center justify-center shrink-0">
            <Activity className="w-4 h-4 text-[#00FFA3]" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-base tracking-tight text-[#F0F5FA] whitespace-nowrap">
              PSX PULSE
            </div>
            <div className="text-[11px] text-[#8B9BAC] truncate">
              Market Intelligence
            </div>
          </div>
        </div>

        <nav className="px-3 py-4 space-y-1" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const count =
              item.id === 'watchlist'
                ? watchlistCount
                : item.id === 'portfolio'
                  ? portfolioCount
                  : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onCloseMobile();
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00D9FF] ${
                  isActive
                    ? 'bg-[#151D29] text-[#00D9FF] border border-[#00D9FF]/30 shadow-[0_0_16px_rgba(0,217,255,0.08)]'
                    : 'text-[#8B9BAC] hover:text-[#F0F5FA] hover:bg-white/[0.03] border border-transparent'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#00D9FF]' : 'text-[#8B9BAC]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium leading-tight whitespace-nowrap truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[#8B9BAC]/80 leading-tight truncate mt-0.5">
                      {item.subtitle}
                    </div>
                  </div>
                </div>
                {count !== null && count > 0 && (
                  <span className="font-mono text-[11px] tabular-nums text-[#8B9BAC] pl-2 shrink-0">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-4 border-t border-white/[0.07] text-[11px] text-[#8B9BAC] space-y-1.5">
        <div className="text-[#F0F5FA] font-medium">Dataset &amp; Simulation Notice</div>
        <p className="leading-relaxed">
          Historical OHLCV &amp; technical metrics are illustrative reference series. Order book &amp; live flow ticks are simulated for academic demonstration.
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 h-screen sticky top-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
};

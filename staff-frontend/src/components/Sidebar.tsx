import React from 'react';
import {
  LayoutGrid, ListOrdered, Search, UserPlus, Calendar,
  Receipt, ShieldCheck, Settings, Eye, EyeOff, Power,
  ChevronRight, Activity, Zap
} from 'lucide-react';
import { clsx } from 'clsx';
import { useStore, NavView } from '../store/useStore';
import { StatusDot } from './ui';

interface NavItem { id: NavView; label: string; icon: React.ReactNode; sub?: string; }

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutGrid size={24} />, sub: 'Clinic overview & metrics' },
  { id: 'queue', label: "Today's Queue", icon: <ListOrdered size={24} />, sub: 'Manage active patient queue' },
  { id: 'search', label: 'Patient Search', icon: <Search size={24} />, sub: 'Search and verify patients' },
  { id: 'registration', label: 'Registration', icon: <UserPlus size={24} />, sub: 'Walk-ins & new patients' },
  { id: 'billing', label: 'Billing & Payments', icon: <Receipt size={24} />, sub: 'Invoices & collections' },
  { id: 'audit', label: 'Security Audit', icon: <ShieldCheck size={24} />, sub: 'DPDP compliance logs' },
  { id: 'settings', label: 'Settings', icon: <Settings size={24} />, sub: 'System preferences' },
];

export function Sidebar() {
  const { activeView, setActiveView, sidebarExpanded, toggleSidebar, isClinicOpen, toggleClinicStatus } = useStore();

  return (
    <aside
      className={clsx(
        'flex flex-col border border-[rgba(108,156,204,0.08)] backdrop-blur-xl z-50 transition-all duration-300 flex-shrink-0 m-4 rounded-[32px] shadow-[0_28px_90px_rgba(0,0,0,0.50)]',
        sidebarExpanded ? 'w-[280px]' : 'w-[88px] h-fit self-center'
      )}
      style={{
        background: 'linear-gradient(180deg, color-mix(in srgb, rgba(8, 26, 43, 0.82) 64%, transparent), color-mix(in srgb, rgba(8, 26, 43, 0.82) 48%, transparent))'
      }}
    >
      {/* Logo & Toggle */}
      <div className="flex items-center gap-3 p-5">
        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#52ff9d] to-[#3bd684] flex items-center justify-center font-black text-[#031525] text-xl shadow-lg shadow-[#52ff9d]/20 flex-shrink-0">
          M
        </div>
        {sidebarExpanded && (
          <div className="overflow-hidden">
            <h1 className="text-xl font-bold text-primary tracking-tight truncate">MEIOSIS</h1>
            <p className="text-xs text-muted font-semibold mt-0.5">Reception Console</p>
          </div>
        )}
        <button onClick={toggleSidebar} className="ml-auto text-muted hover:text-primary transition-colors flex-shrink-0 p-1">
          <ChevronRight size={18} className={clsx('transition-transform', sidebarExpanded && 'rotate-180')} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-2.5 overflow-y-auto custom-scroll mt-2">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveView(item.id)}
            className={clsx(
              'group transition-[background-color,border-color,transform,box-shadow] duration-200 ease-out',
              !sidebarExpanded
                ? 'flex items-center justify-center w-16 h-16 rounded-2xl border'
                : 'w-full px-4 py-3 text-left rounded-3xl border',
              activeView === item.id
                ? 'border-[#52ff9d]/30 bg-[#52ff9d]/10 text-white'
                : 'border-transparent bg-white/[0.02] text-white/84 hover:border-[rgba(108,156,204,0.15)] hover:bg-white/[0.04]'
            )}
          >
            {!sidebarExpanded ? (
              <div className={clsx(
                'flex h-12 w-12 items-center justify-center rounded-2xl transition-[background-color,color] duration-200 ease-out',
                activeView === item.id
                  ? 'text-[#52ff9d]'
                  : 'text-muted group-hover:text-white'
              )}>
                {item.icon}
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <div className={clsx(
                  'mt-0.5 flex h-10 w-10 items-center justify-center rounded-xl transition-[background-color,border-color,color,transform] duration-200 ease-out flex-shrink-0',
                  activeView === item.id
                    ? 'border-[#52ff9d]/20 bg-slate-950/40 text-[#52ff9d]'
                    : 'border-[rgba(108,156,204,0.08)] bg-slate-950/20 text-muted group-hover:text-white'
                )}>
                  {item.icon}
                </div>
                <div className="min-w-0 flex-1 flex flex-col justify-center h-10">
                  <div className="truncate font-semibold text-[14px] leading-tight">{item.label}</div>
                  {item.sub && <div className="truncate text-[11px] text-muted leading-tight mt-0.5">{item.sub}</div>}
                </div>
              </div>
            )}
          </button>
        ))}
      </nav>


    </aside>
  );
}

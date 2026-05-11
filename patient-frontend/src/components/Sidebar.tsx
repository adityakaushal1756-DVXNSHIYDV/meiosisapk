import { 
  LayoutGrid, 
  FileText, 
  Calendar, 
  Pill, 
  ClipboardList, 
  Users, 
  MessageSquare, 
  QrCode, 
  Settings,
  Plus,
  Zap,
  Cpu,
  LogOut
} from 'lucide-react';
import { Section } from './RadialMenu';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface SidebarProps {
  currentSection: string;
  onSectionChange: (section: Section) => void;
  patientName: string;
  onAddAppointment?: () => void;
}

export function Sidebar({ currentSection, onSectionChange, patientName, onAddAppointment }: SidebarProps) {
  const navItems = [
    { id: 'home', label: 'Patient Dashboard', icon: LayoutGrid },
    { id: 'appointments', label: 'Appointments', icon: Calendar },
    { id: 'medicines', label: 'Medicines', icon: Pill },
    { id: 'medication2', label: 'Medication Intelligence', icon: Cpu },
    { id: 'prescriptions', label: 'Prescriptions', icon: ClipboardList },
    { id: 'prescriptions3', label: 'Prescriptions 3', icon: ClipboardList },
    { id: 'network', label: 'Doctor Network', icon: Users },
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    { id: 'myqr', label: 'My QR', icon: QrCode },
    { id: 'settings', label: 'Patient Settings', icon: Settings },
  ];

  return (
    <aside className="w-72 bg-[#050B14]/98 backdrop-blur-3xl border border-white/10 flex flex-col p-6 rounded-[32px] shadow-[0_0_80px_rgba(0,0,0,0.6)] fixed top-5 left-5 bottom-5 z-50 hidden md:flex shrink-0">
      {/* Brand - Sharpened */}
      <div className="flex items-center gap-4 mb-12 px-2">
        <div className="w-12 h-12 bg-neon rounded-2xl flex items-center justify-center shadow-[0_0_30px_rgba(82,255,157,0.25)] border border-neon/50">
          <span className="text-[#050B14] font-black text-2xl tracking-tighter">M</span>
        </div>
        <div className="flex flex-col">
          <span className="text-white font-black tracking-tight uppercase text-2xl leading-none">Meiosis</span>
          <span className="text-neon text-[10px] font-black uppercase tracking-[0.3em] mt-1 opacity-90">Patient Console</span>
        </div>
      </div>

      {/* Action Button - High Contrast Neon */}
      <button 
        className="w-full bg-neon text-[#050B14] font-black py-4 rounded-xl flex items-center justify-center gap-3 mb-10 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-[0_8px_30px_rgba(82,255,157,0.2)] border border-neon/30"
        onClick={onAddAppointment}
      >
        <Plus className="w-5 h-5 stroke-[3]" />
        <span className="uppercase tracking-[0.2em] text-[11px]">Add Appointment</span>
      </button>

      {/* Navigation - Precision Indicators */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto pr-1 scroll-skin no-scrollbar">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentSection === item.id;
          
          return (
            <button
              key={item.id}
              onClick={() => onSectionChange(item.id as Section)}
              className={cn(
                "w-full flex items-center gap-4 px-5 py-4 rounded-xl transition-all group relative border",
                isActive 
                ? 'bg-neon text-[#050B14] border-neon shadow-[0_10px_30px_rgba(82,255,157,0.25)]' 
                : 'text-mist/50 hover:bg-white/[0.03] hover:text-white border-transparent'
              )}
            >
              <Icon className={cn(
                "w-5 h-5 transition-colors",
                isActive ? 'text-[#050B14] stroke-[2.5]' : 'text-mist/30 group-hover:text-neon'
              )} />
              <span className={cn(
                "uppercase tracking-[0.15em] text-[10px] transition-all",
                isActive ? 'font-black' : 'font-bold'
              )}>
                {item.label}
              </span>
              
              {isActive && (
                <div className="absolute left-0 w-1 h-6 bg-[#050B14]/30 rounded-r-full" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer / System Status */}
      <div className="mt-6 pt-6 border-t border-white/5 flex items-center justify-between px-2">
         <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-neon animate-pulse"></div>
            <span className="text-[9px] font-bold text-mist/40 uppercase tracking-widest">System Active</span>
         </div>
         <LogOut className="w-4 h-4 text-mist/20 hover:text-red-400 cursor-pointer transition-colors" />
      </div>
    </aside>
  );
}

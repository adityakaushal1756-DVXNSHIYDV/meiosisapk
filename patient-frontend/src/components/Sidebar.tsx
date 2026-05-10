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
    { id: 'records', label: 'My Health Records', icon: FileText },
    { id: 'appointments', label: 'Appointments', icon: Calendar },
    { id: 'medicines', label: 'Medicines', icon: Pill },
    { id: 'prescriptions', label: 'Prescriptions', icon: ClipboardList },
    { id: 'prescriptions3', label: 'Prescriptions 3', icon: ClipboardList },
    { id: 'network', label: 'Doctor Network', icon: Users },
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    { id: 'myqr', label: 'My QR', icon: QrCode },
    { id: 'settings', label: 'Patient Settings', icon: Settings },
  ];

  return (
    <aside className="w-72 bg-ink/95 backdrop-blur-3xl border border-white/20 flex flex-col p-6 rounded-[32px] shadow-[0_20px_50px_rgba(0,0,0,0.5)] fixed top-5 left-5 bottom-5 z-50 hidden md:flex shrink-0">
      {/* Brand */}
      <div className="flex items-center gap-3 mb-10 px-1">
        <div className="w-11 h-11 bg-neon rounded-xl flex items-center justify-center shadow-[0_0_20px_rgba(82,255,157,0.3)]">
          <span className="text-ink font-black text-xl">M</span>
        </div>
        <div className="flex flex-col">
          <span className="text-white font-black tracking-tighter uppercase text-xl leading-none">Meiosis</span>
          <span className="text-neon text-[10px] font-bold uppercase tracking-widest mt-0.5">Patient Console</span>
        </div>
      </div>

      {/* Action Button */}
      <button 
        className="w-full bg-neon text-ink font-bold py-4 rounded-xl flex items-center justify-center gap-2 mb-8 hover:scale-[1.02] transition-transform shadow-[0_8px_25px_rgba(82,255,157,0.15)]"
        onClick={onAddAppointment}
      >
        <Plus className="w-5 h-5" />
        <span className="uppercase tracking-widest text-[11px]">Add Appointment</span>
      </button>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto pr-1 scroll-skin no-scrollbar">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentSection === item.id;
          
          return (
            <button
              key={item.id}
              onClick={() => onSectionChange(item.id as Section)}
              className={`w-full flex items-center gap-4 px-4 py-3.5 rounded-xl transition-all group relative ${
                isActive 
                ? 'bg-neon text-ink shadow-[0_8px_25px_rgba(82,255,157,0.3)]' 
                : 'text-mist/60 hover:bg-white/5 hover:text-white border border-transparent'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'text-ink' : 'text-mist/40 group-hover:text-neon transition-colors'}`} />
              <span className={`uppercase tracking-widest text-[11px] ${isActive ? 'font-black' : 'font-bold'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

import { Home, Activity, Calendar, Pill, Files, Settings } from 'lucide-react';
import { motion } from 'framer-motion';
import type { Section } from './RadialMenu';

interface BottomNavProps {
  currentSection: Section;
  onSectionChange: (section: Section) => void;
}

const navItems: { id: Section; label: string; icon: any; color: string }[] = [
  { id: 'home', label: 'Home', icon: Home, color: 'text-sky' },
  { id: 'records', label: 'Timeline', icon: Activity, color: 'text-neon' },
  { id: 'appointments', label: 'Visits', icon: Calendar, color: 'text-purple-400' },
  { id: 'medicines', label: 'Meds', icon: Pill, color: 'text-amber-400' },
  { id: 'prescriptions3', label: 'Clinical', icon: Files, color: 'text-neon' },
  { id: 'settings', label: 'Settings', icon: Settings, color: 'text-slate-400' },
];

export function BottomNav({ currentSection, onSectionChange }: BottomNavProps) {
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[150] w-[90%] max-w-md">
      <div className="bg-[#0A1118]/80 backdrop-blur-2xl border border-white/10 rounded-[32px] p-2 flex items-center justify-between shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
        {navItems.map((item) => {
          const isActive = currentSection === item.id;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              onClick={() => onSectionChange(item.id)}
              className="relative flex-1 flex flex-col items-center justify-center py-2 group"
            >
              <div className={`relative z-10 transition-all duration-300 ${isActive ? 'scale-110' : 'scale-100 opacity-40 group-hover:opacity-100'}`}>
                <Icon 
                  className={`w-6 h-6 ${isActive ? item.color : 'text-white'}`} 
                  strokeWidth={isActive ? 2.5 : 2}
                />
              </div>
              
              {isActive && (
                <motion.div
                  layoutId="bottom-nav-indicator"
                  className="absolute inset-0 bg-white/5 rounded-2xl z-0"
                  transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                />
              )}
              
              {isActive && (
                <motion.span 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-[8px] font-black uppercase tracking-widest mt-1 text-white/40"
                >
                  {item.label}
                </motion.span>
              )}
              
              {isActive && (
                <div className={`absolute -bottom-1 w-1 h-1 rounded-full ${item.id === 'prescriptions3' ? 'bg-neon' : 'bg-white'} shadow-[0_0_8px_currentColor]`} />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

import { LayoutDashboard, Activity, CalendarDays, Pill, FileText, Settings2 } from 'lucide-react';
import { motion } from 'framer-motion';
import type { Section } from './RadialMenu';

interface BottomNavProps {
  currentSection: Section;
  onSectionChange: (section: Section) => void;
}

const navItems: { id: Section; label: string; icon: any; color: string }[] = [
  { id: 'home', label: 'Home', icon: LayoutDashboard, color: 'text-neon' },
  { id: 'appointments', label: 'Visits', icon: CalendarDays, color: 'text-neon' },
  { id: 'medication2', label: 'Meds', icon: Pill, color: 'text-neon' },
  { id: 'prescriptions3', label: 'Clinical', icon: FileText, color: 'text-neon' },
  { id: 'settings', label: 'Settings', icon: Settings2, color: 'text-neon' },
];

export function BottomNav({ currentSection, onSectionChange }: BottomNavProps) {
  const activeIndex = navItems.findIndex(item => 
    currentSection === item.id || 
    (item.id === 'prescriptions3' && currentSection === 'prescriptions') ||
    (item.id === 'medication2' && currentSection === 'medicines')
  );

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[150] w-[90%] max-w-md">
      <div className="bg-[#0A1118]/80 backdrop-blur-2xl border border-white/10 rounded-[32px] p-2 flex items-center justify-between shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative overflow-hidden">
        
        {/* Draggable Indicator */}
        <motion.div
          className="absolute top-2 bottom-2 bg-white/5 rounded-[24px] z-0 cursor-grab active:cursor-grabbing"
          style={{ 
            width: `calc(${100 / navItems.length}% - 3.2px)`, // accounting for parent padding
            left: '8px' // parent p-2 is 8px
          }}
          animate={{ x: `${activeIndex * 100}%` }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }} // Tug effect
          onDragEnd={(event, info) => {
            const threshold = 40; // pixels
            if (info.offset.x > threshold && activeIndex < navItems.length - 1) {
              onSectionChange(navItems[activeIndex + 1].id);
            } else if (info.offset.x < -threshold && activeIndex > 0) {
              onSectionChange(navItems[activeIndex - 1].id);
            }
          }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        />
        
        {navItems.map((item, idx) => {
          const isActive = idx === activeIndex;
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              onClick={() => onSectionChange(item.id)}
              className="relative flex-1 flex flex-col items-center justify-center py-2 group z-10"
            >
              <div className={`relative z-10 transition-all duration-300 ${isActive ? 'scale-110' : 'scale-100 opacity-40 group-hover:opacity-100'}`}>
                <Icon 
                  className={`w-6 h-6 ${isActive ? 'text-neon' : 'text-white'}`} 
                  strokeWidth={isActive ? 2.5 : 2}
                />
              </div>
              
              {isActive && (
                <motion.span 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-[8px] font-black uppercase tracking-widest mt-1 text-neon/60"
                >
                  {item.label}
                </motion.span>
              )}
              
              {isActive && (
                <div className="absolute -bottom-1 w-1 h-1 rounded-full bg-neon shadow-[0_0_8px_#52FF9D]" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

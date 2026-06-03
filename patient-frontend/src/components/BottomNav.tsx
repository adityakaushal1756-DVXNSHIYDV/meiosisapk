import { LayoutGrid, Calendar, Pill, ClipboardList, Scan, CalendarPlus, Plus, Upload } from 'lucide-react';
import { motion } from 'framer-motion';
import type { Section } from './RadialMenu';

interface BottomNavProps {
  currentSection: Section;
  onSectionChange: (section: Section) => void;
}

const navItems: { id: Section; label: string; icon: any }[] = [
  { id: 'home', label: 'Home', icon: LayoutGrid },
  { id: 'appointments', label: 'Visits', icon: Calendar },
  { id: 'medication2', label: 'Meds', icon: Pill },
  { id: 'prescriptions3', label: 'Clinical', icon: ClipboardList },
];

export function BottomNav({ currentSection, onSectionChange }: BottomNavProps) {
  const activeIndex = navItems.findIndex(item => 
    currentSection === item.id || 
    (item.id === 'prescriptions3' && currentSection === 'prescriptions') ||
    (item.id === 'medication2' && currentSection === 'medicines')
  );

  const isScanActive = currentSection === 'qrscan';

  return (
    <div className="bottom-nav-container fixed bottom-6 left-1/2 -translate-x-1/2 z-[150] w-[95%] max-w-[420px] flex items-center gap-[7px] h-[74px]">
      {/* Main Navigation Bar */}
      <div className="flex-1 h-full bg-[#050B14] border border-white/10 rounded-full p-1.5 shadow-[0_30px_60px_rgba(0,0,0,0.6)] flex items-center">
        <div className="flex items-center justify-between w-full h-full">
          {navItems.map((item, idx) => {
            const isActive = idx === activeIndex && !isScanActive;
            const Icon = item.icon;

            return (
              <button
                key={item.id}
                onClick={() => onSectionChange(item.id)}
                className="relative flex flex-col items-center justify-center h-full flex-1 rounded-full z-10 transition-colors group"
              >
                {isActive && (
                  <motion.div
                    layoutId="activeNavBg"
                    className="absolute inset-0 bg-white/10 rounded-full z-0"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <div className={`relative z-10 transition-all duration-300 ${isActive ? 'scale-105' : 'scale-100 opacity-50 hover:opacity-100'}`}>
                  <Icon 
                    className={`w-[20px] h-[20px] mx-auto ${isActive ? 'text-neon' : 'text-white'}`} 
                    strokeWidth={isActive ? 2.5 : 2}
                  />
                  <span className={`text-[9px] font-bold tracking-wider mt-1 block ${isActive ? 'text-neon' : 'text-white'}`}>
                    {item.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Separated Dynamic Action Button */}
      {(() => {
        let CenterIcon = Scan;
        let centerLabel = 'Scan';
        let centerAction = () => onSectionChange('qrscan');
        let isActive = isScanActive;

        if (currentSection === 'appointments' || currentSection === 'doctor-list') {
          CenterIcon = CalendarPlus;
          centerLabel = 'Add';
          centerAction = () => onSectionChange('doctor-list' as any);
          isActive = currentSection === 'doctor-list'; // Add button in doctor-list stays active
        } else if (currentSection === 'medication2' || currentSection === 'medicines') {
          CenterIcon = Plus;
          centerLabel = 'Add Med';
          centerAction = () => { console.log('Add Med clicked (non-functional)') };
          isActive = false;
        } else if (currentSection === 'prescriptions3' || currentSection === 'prescriptions') {
          CenterIcon = Upload;
          centerLabel = 'Upload';
          centerAction = () => { console.log('Upload clicked (non-functional)') };
          isActive = false;
        }

        return (
          <button
            onClick={centerAction}
            className={`relative w-[72px] h-[72px] rounded-full shrink-0 flex flex-col items-center justify-center z-10 border transition-all duration-300 shadow-[0_20px_40px_rgba(0,0,0,0.4)] overflow-hidden active:scale-95 group ${
              isActive 
                ? 'bg-[#52ff9d] border-transparent shadow-[0_0_20px_rgba(82,255,157,0.4)]' 
                : 'bg-[#050B14] border-white/10 hover:bg-white/5'
            }`}
          >
            <div className={`relative z-10 flex flex-col items-center justify-center transition-all duration-300 ${isActive ? '' : 'opacity-50 group-hover:opacity-100'}`}>
              <div className="relative">
                <CenterIcon 
                  className={`w-[20px] h-[20px] mx-auto transition-colors ${isActive ? 'text-[#050B14]' : 'text-white'}`} 
                  strokeWidth={isActive ? 2.5 : 2}
                />
                {(currentSection === 'medication2' || currentSection === 'medicines') && (
                  <Pill className="w-[12px] h-[12px] absolute -bottom-1 -right-1 text-white opacity-80" strokeWidth={3} />
                )}
              </div>
              <span className={`text-[9px] font-bold tracking-wider mt-1 block transition-colors ${isActive ? 'text-[#050B14]' : 'text-white'}`}>
                {centerLabel}
              </span>
            </div>
          </button>
        );
      })()}
    </div>
  );
}

import { useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { House, CalendarDays, Pill, FileText, ScanLine, Settings2 } from 'lucide-react';
import type { Section } from './RadialMenu';

interface BottomNavProps {
  currentSection: Section;
  onSectionChange: (section: Section) => void;
}

const navItems: { id: Section; label: string; icon: any }[] = [
  { id: 'home',          label: 'Home',     icon: House        },
  { id: 'appointments',  label: 'Visits',   icon: CalendarDays },
  { id: 'medication2',   label: 'Meds',     icon: Pill         },
  { id: 'prescriptions3',label: 'Clinical', icon: FileText     },
  { id: 'qrscan',        label: 'Scan',     icon: ScanLine     },
  { id: 'settings',      label: 'Settings', icon: Settings2    },
];

export function BottomNav({ currentSection, onSectionChange }: BottomNavProps) {
  const pressTimerRef = useRef<NodeJS.Timeout | null>(null);

  const activeIndex = navItems.findIndex(item =>
    currentSection === item.id ||
    (item.id === 'prescriptions3' && currentSection === 'prescriptions') ||
    (item.id === 'medication2'    && currentSection === 'medicines')
  );

  return (
    <div className="flex justify-center items-end pb-5 px-4 w-full pointer-events-none">
      <div
        className="pointer-events-auto relative"
        style={{
          width: '100%',
          maxWidth: '420px',
        }}
      >
        {/* Glass pill container */}
        <div
          style={{
            background: 'rgba(10, 12, 20, 0.88)',
            backdropFilter: 'blur(32px) saturate(180%)',
            WebkitBackdropFilter: 'blur(32px) saturate(180%)',
            borderRadius: '28px',
            border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.45), 0 2px 8px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.06)',
            padding: '8px 6px',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          {/* Sliding active highlight pill */}
          <motion.div
            style={{
              position: 'absolute',
              top: '8px',
              bottom: '8px',
              width: `calc(${100 / navItems.length}% - 4px)`,
              borderRadius: '20px',
              background: 'rgba(0,255,135,0.10)',
              left: `${activeIndex * (100 / navItems.length)}%`,
              marginLeft: '2px',
            }}
            animate={{ left: `${activeIndex * (100 / navItems.length)}%` }}
            transition={{ type: 'spring', stiffness: 480, damping: 36, mass: 0.9 }}
          />

          {/* Nav items */}
          <div style={{ display: 'flex', position: 'relative', zIndex: 1 }}>
            {navItems.map((item, idx) => {
              const isActive = idx === activeIndex;
              const Icon = item.icon;

              return (
                <NavItem
                  key={item.id}
                  item={item}
                  isActive={isActive}
                  Icon={Icon}
                  navLength={navItems.length}
                  onPress={() => onSectionChange(item.id)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function NavItem({
  item,
  isActive,
  Icon,
  navLength,
  onPress,
}: {
  item: { id: Section; label: string };
  isActive: boolean;
  Icon: any;
  navLength: number;
  onPress: () => void;
}) {
  const pressed = useRef(false);
  const motionRef = useRef<any>(null);

  const handlePointerDown = () => {
    pressed.current = true;
    if (motionRef.current) {
      motionRef.current.style.transform = 'scale(0.87)';
    }
  };

  const handlePointerUp = () => {
    if (!pressed.current) return;
    pressed.current = false;
    if (motionRef.current) {
      motionRef.current.style.transform = '';
    }
    onPress();
  };

  const handlePointerLeave = () => {
    if (pressed.current) {
      pressed.current = false;
      if (motionRef.current) {
        motionRef.current.style.transform = '';
      }
    }
  };

  return (
    <button
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      style={{
        width: `${100 / navLength}%`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '3px',
        padding: '8px 2px 6px',
        background: 'none',
        border: 'none',
        cursor: 'pointer',
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
        position: 'relative',
      }}
    >
      <div
        ref={motionRef}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '3px',
          transition: 'transform 0.12s cubic-bezier(0.34, 1.56, 0.64, 1)',
          willChange: 'transform',
        }}
      >
        {/* Icon with animated color */}
        <motion.div
          animate={{
            scale: isActive ? 1.18 : 1,
            y: isActive ? -1 : 0,
          }}
          transition={{ type: 'spring', stiffness: 500, damping: 30, mass: 0.7 }}
        >
          <Icon
            style={{
              width: '22px',
              height: '22px',
              color: isActive ? '#00FF87' : 'rgba(255,255,255,0.38)',
              strokeWidth: isActive ? 2.2 : 1.8,
              transition: 'color 0.2s ease, stroke-width 0.2s ease',
            }}
          />
        </motion.div>

        {/* Label — slides in below icon when active */}
        <div style={{ height: '11px', display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
          <AnimatePresence>
            {isActive && (
              <motion.span
                key="label"
                initial={{ opacity: 0, y: 6, scaleY: 0.5 }}
                animate={{ opacity: 1, y: 0, scaleY: 1 }}
                exit={{ opacity: 0, y: 4, scaleY: 0.6 }}
                transition={{ type: 'spring', stiffness: 500, damping: 28, mass: 0.5 }}
                style={{
                  fontSize: '8px',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: 'rgba(0,255,135,0.7)',
                  lineHeight: 1,
                  whiteSpace: 'nowrap',
                  display: 'block',
                  transformOrigin: 'top',
                }}
              >
                {item.label}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Active dot indicator */}
      <AnimatePresence>
        {isActive && (
          <motion.div
            key="dot"
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 600, damping: 25 }}
            style={{
              position: 'absolute',
              bottom: '2px',
              width: '4px',
              height: '4px',
              borderRadius: '50%',
              background: '#00FF87',
              boxShadow: '0 0 8px rgba(0,255,135,0.8), 0 0 4px rgba(0,255,135,0.5)',
            }}
          />
        )}
      </AnimatePresence>
    </button>
  );
}

import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { BottomNav } from './BottomNav';
import type { Section } from './RadialMenu';

interface BottomNavWrapperProps {
  mainRef: React.RefObject<HTMLElement>;
  currentSection: Section;
  onSectionChange: (section: Section) => void;
}

export function BottomNavWrapper({ mainRef, currentSection, onSectionChange }: BottomNavWrapperProps) {
  const [isNavVisible, setIsNavVisible] = useState(true);
  const lastScrollY = useRef(0);
  const scrollTimeout = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const mainElement = mainRef.current;
    if (!mainElement) return;

    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = mainElement.scrollTop;
          const scrollDelta = currentScrollY - lastScrollY.current;
          
          if (scrollTimeout.current) clearTimeout(scrollTimeout.current);

          // Only hide if scrolling down significantly and past a threshold
          if (scrollDelta > 10 && currentScrollY > 100) {
            setIsNavVisible(prev => prev !== false ? false : prev);
          } 
          // Show if scrolling up significantly or near top
          else if (scrollDelta < -10 || currentScrollY < 50) {
            setIsNavVisible(prev => prev !== true ? true : prev);
          }

          scrollTimeout.current = setTimeout(() => {
            setIsNavVisible(prev => prev !== true ? true : prev);
          }, 1500);

          lastScrollY.current = currentScrollY;
          ticking = false;
        });
        ticking = true;
      }
    };

    mainElement.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      mainElement.removeEventListener('scroll', handleScroll);
      if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    };
  }, [mainRef]);

  if (currentSection === 'prescriptionPreview') {
    return null;
  }

  return (
    <motion.div 
      className="fixed bottom-0 left-0 right-0 md:hidden z-[200] pointer-events-none"
      initial={false}
      animate={{ 
        y: isNavVisible ? 0 : 120,
        opacity: isNavVisible ? 1 : 0,
        scale: isNavVisible ? 1 : 0.95
      }}
      transition={{ 
        type: "spring",
        stiffness: 300,
        damping: 30,
        mass: 0.8
      }}
    >
      <div className="pointer-events-auto">
        <BottomNav 
          currentSection={currentSection}
          onSectionChange={onSectionChange}
        />
      </div>
    </motion.div>
  );
}

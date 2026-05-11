import { lazy, Suspense, useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppointmentBookingOverlay } from './components/AppointmentBookingOverlay';
import { Section } from './components/RadialMenu';
import { BottomNav } from './components/BottomNav';
import { LoadingFallback } from './components/LoadingFallback';

const DashboardPage = lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const MyQrPage = lazy(() => import('./pages/MyQrPage').then(m => ({ default: m.MyQrPage })));
const RecordsPage = lazy(() => import('./pages/RecordsPage').then(m => ({ default: m.RecordsPage })));
const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage').then(m => ({ default: m.AppointmentsPage })));
const MedicinesPage = lazy(() => import('./pages/MedicinesPage').then(m => ({ default: m.MedicinesPage })));
const PrescriptionsPage = lazy(() => import('./pages/PrescriptionsPage').then(m => ({ default: m.PrescriptionsPage })));
const Prescriptions3Page = lazy(() => import('./pages/Prescriptions3Page').then(m => ({ default: m.Prescriptions3Page })));
const NetworkPage = lazy(() => import('./pages/NetworkPage').then(m => ({ default: m.NetworkPage })));
const MessagesPage = lazy(() => import('./pages/MessagesPage').then(m => ({ default: m.MessagesPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })));
const NfcPage = lazy(() => import('./pages/NfcPage').then(m => ({ default: m.NfcPage })));
const Medication2Page = lazy(() => import('./pages/Medication2Page').then(m => ({ default: m.Medication2Page })));

import { useAuth } from './lib/auth';
import { usePatientProfile } from './hooks/usePatientProfile';

import { Sidebar } from './components/Sidebar';

export function App() {
  const [currentSection, setCurrentSection] = useState<Section>('home');
  const [showBooking, setShowBooking] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  const { session, isLoading: authLoading } = useAuth();
  const { data, isLoading: dataLoading, error, refresh } = usePatientProfile(session?.patientId);

  const [isNavVisible, setIsNavVisible] = useState(true);
  const lastScrollY = useRef(0);
  const scrollTimeout = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const mainElement = mainRef.current;
    if (!mainElement) return;

    const handleScroll = () => {
      const currentScrollY = mainElement.scrollTop;
      
      if (scrollTimeout.current) clearTimeout(scrollTimeout.current);

      if (currentScrollY > lastScrollY.current && currentScrollY > 50) {
        setIsNavVisible(false);
      } else {
        setIsNavVisible(true);
      }

      scrollTimeout.current = setTimeout(() => {
        setIsNavVisible(true);
      }, 1200);

      lastScrollY.current = currentScrollY;
    };

    mainElement.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      mainElement.removeEventListener('scroll', handleScroll);
      if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    };
  }, [currentSection]);

  // Syncing logic
  const isSyncing = authLoading || (session && dataLoading && !data);

  const handleSectionChange = (section: Section) => {
    setCurrentSection(section);
  };

  // Typography & Theme Engine
  const [theme] = useState(localStorage.getItem('meiosis_theme_v1') || 'super-dark');

  useEffect(() => {
    const font = localStorage.getItem('meiosis_font_v1') || 'plex';
    const fonts: Record<string, string> = {
      plex: "'IBM Plex Sans', sans-serif",
      instrument: "'Instrument Sans', sans-serif",
      outfit: "'Outfit', sans-serif",
      inter: "'Inter', sans-serif",
      manrope: "'Manrope', sans-serif",
      space: "'Space Grotesk', sans-serif"
    };

    const selectedFont = fonts[font] || fonts.plex;
    document.documentElement.style.setProperty('--font-primary', selectedFont);
    document.documentElement.style.setProperty('--font-display', selectedFont);
    document.body.setAttribute('data-doctor-theme', theme);

    if (theme === 'light') {
      document.body.classList.add('theme-light');
    } else {
      document.body.classList.remove('theme-light');
    }
  }, [theme]);

  // Reset scroll on navigation
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [currentSection]);

  if (isSyncing) {
    return (
      <div className="min-h-screen bg-ink flex flex-col items-center justify-center">
        <div className="w-8 h-8 border-2 border-neon border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-mist text-sm animate-pulse">Syncing patient identity...</p>
      </div>
    );
  }

  if (!authLoading && !session) {
    return null; // Will redirect in useAuth
  }

  if (!isSyncing && (error || (session && !data))) {
    return (
      <div className="min-h-screen bg-ink flex items-center justify-center p-6">
        <div className="glass-card p-6 border-red-500/20 text-center max-w-md">
          <h3 className="text-white font-bold mb-2">Sync Failed</h3>
          <p className="text-mist text-sm mb-4">{error || 'Unable to load profile data.'}</p>
          <button className="action-btn !bg-white/10 !border-white/20 !text-white" onClick={() => window.location.reload()}>Retry</button>
        </div>
      </div>
    );
  }

  if (!session || !data) {
    return null;
  }

  return (
    <div className="patient-app-shell min-h-screen bg-ink flex overflow-x-hidden selection:bg-neon/30 selection:text-neon font-primary" data-doctor-theme={theme}>
      
      {/* Desktop Sidebar (Console) - Visible only on LG screens */}
      <Sidebar 
        currentSection={currentSection}
        onSectionChange={handleSectionChange}
        patientName={data.name}
        onAddAppointment={() => setShowBooking(true)}
      />

      <div className="patient-main-shell flex-1 flex flex-col min-h-screen overflow-x-hidden relative md:ml-[308px] p-0 md:p-5">
        {/* Main Content Area */}
        <main 
          ref={mainRef}
          className="patient-main-scroll scroll-skin relative z-10 w-full queue-scroll"
        >
          <Suspense fallback={<LoadingFallback />}>
            {currentSection === 'home' && <DashboardPage onNavigate={handleSectionChange} data={data} patientId={session.patientId} />}
            {currentSection === 'records' && <RecordsPage data={data} />}
            {currentSection === 'appointments' && <AppointmentsPage data={data} refresh={refresh} showBooking={showBooking} setShowBooking={setShowBooking} />}
            {currentSection === 'medicines' && <MedicinesPage data={data} />}
            {currentSection === 'medication2' && <Medication2Page />}
            {currentSection === 'prescriptions' && <PrescriptionsPage data={data} onNavigate={handleSectionChange} />}
            {currentSection === 'prescriptions3' && <Prescriptions3Page data={data} onNavigate={handleSectionChange} />}
            {currentSection === 'network' && <NetworkPage />}
            {currentSection === 'messages' && <MessagesPage />}
            {currentSection === 'myqr' && <MyQrPage data={data} patientId={session.patientId} />}
            {currentSection === 'nfc' && <NfcPage />}
            {currentSection === 'settings' && <SettingsPage />}
          </Suspense>
        </main>

        {/* Mobile Bottom Navigation - Hidden on Console screens */}
        <motion.div 
          className="md:hidden z-[200]"
          initial={false}
          animate={{ 
            y: isNavVisible ? 0 : 100,
            opacity: isNavVisible ? 1 : 0,
            scale: isNavVisible ? 1 : 0.95
          }}
          transition={{ 
            type: "spring",
            stiffness: 260,
            damping: 20,
            mass: 0.8 // Accelerated motion feel
          }}
        >
          <BottomNav 
            currentSection={currentSection}
            onSectionChange={handleSectionChange}
          />
        </motion.div>
      </div>

      <AnimatePresence>
        {showBooking && (
          <AppointmentBookingOverlay 
            patient={data} 
            onClose={() => setShowBooking(false)} 
            onSuccess={refresh}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;

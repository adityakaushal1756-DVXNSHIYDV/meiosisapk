import { lazy, Suspense, useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Section } from './components/RadialMenu';
import { BottomNav } from './components/BottomNav';
import { LoadingFallback } from './components/LoadingFallback';

const DashboardPage = lazy(() => import('./pages/DashboardPage').then(m => ({ default: m.DashboardPage })));
const MyQrPage = lazy(() => import('./pages/MyQrPage').then(m => ({ default: m.MyQrPage })));
const RecordsPage = lazy(() => import('./pages/RecordsPage').then(m => ({ default: m.RecordsPage })));
const MedicinesPage = lazy(() => import('./pages/MedicinesPage').then(m => ({ default: m.MedicinesPage })));
const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage').then(m => ({ default: m.AppointmentsPage })));
const PrescriptionsPage = lazy(() => import('./pages/PrescriptionsPage').then(m => ({ default: m.PrescriptionsPage })));
const Prescriptions3Page = lazy(() => import('./pages/Prescriptions3Page').then(m => ({ default: m.Prescriptions3Page })));
const NetworkPage = lazy(() => import('./pages/NetworkPage').then(m => ({ default: m.NetworkPage })));
const MessagesPage = lazy(() => import('./pages/MessagesPage').then(m => ({ default: m.MessagesPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then(m => ({ default: m.SettingsPage })));
const NfcPage = lazy(() => import('./pages/NfcPage').then(m => ({ default: m.NfcPage })));
const Medication2Page = lazy(() => import('./pages/Medication2Page').then(m => ({ default: m.Medication2Page })));
const PrescriptionPreviewPage = lazy(() => import('./pages/PrescriptionPreviewPage').then(m => ({ default: m.PrescriptionPreviewPage })));
const QrScanPage = lazy(() => import('./pages/QrScanPage').then(m => ({ default: m.QrScanPage })));

import { ClipboardList, CheckCircle2 } from 'lucide-react';
import type { Prescription } from './types';
import { apiUrl, getAuthHeader } from './lib/api';
import { useAuth } from './lib/auth';
import { usePatientProfile } from './hooks/usePatientProfile';
import { Sidebar } from './components/Sidebar';

export function App() {
  const [currentSection, setCurrentSection] = useState<Section>('home');
  const [previousSection, setPreviousSection] = useState<Section>('home');
  const [selectedPrescription, setSelectedPrescription] = useState<Prescription | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  const { session, isLoading: authLoading } = useAuth();
  const { data, isLoading: dataLoading, error, refresh } = usePatientProfile(session?.patientId);

  const [isNavVisible, setIsNavVisible] = useState(true);
  const lastScrollY = useRef(0);
  const scrollTimeout = useRef<NodeJS.Timeout | null>(null);
  const sectionScrollPositions = useRef<Record<string, number>>({});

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
          }, 1500); // Increased slightly for better UX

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
  }, [currentSection]);

  // Syncing logic
  const isSyncing = authLoading || (session && dataLoading && !data);

  const handleSectionChange = (section: Section) => {
    if (mainRef.current) {
      sectionScrollPositions.current[currentSection] = mainRef.current.scrollTop;
    }
    setPreviousSection(currentSection);
    setCurrentSection(section);
  };

  // Typography & Theme Engine
  const [theme, setTheme] = useState(localStorage.getItem('meiosis_theme_v1') || 'obsidian');
  const [font, setFont] = useState(localStorage.getItem('meiosis_font_v1') || 'plex');
  const [timelineEngine, setTimelineEngine] = useState(localStorage.getItem('meiosis_timeline_v2') || 'modern');

  useEffect(() => {
    if (!session?.patientId) return;

    const syncPreferences = async () => {
      try {
        const response = await fetch(apiUrl(`patient/${session.patientId}/preferences`), {
          headers: { ...getAuthHeader() }
        });
        if (response.ok) {
          const prefs = await response.json();
          if (prefs.font) {
            setFont(prefs.font);
            localStorage.setItem('meiosis_font_v1', prefs.font);
          }
          if (prefs.theme) {
            setTheme(prefs.theme);
            localStorage.setItem('meiosis_theme_v1', prefs.theme);
          }
          if (prefs.timelineEngine) {
            setTimelineEngine(prefs.timelineEngine);
            localStorage.setItem('meiosis_timeline_v2', prefs.timelineEngine);
          }
        }
      } catch (err: any) {
        console.error("Failed to sync preferences:", err);
      }
    };

    syncPreferences();
  }, [session?.patientId]);

  useEffect(() => {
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
  }, [theme, font]);

  // Restore scroll on navigation
  useEffect(() => {
    if (mainRef.current) {
      const savedScroll = sectionScrollPositions.current[currentSection] || 0;
      mainRef.current.scrollTop = savedScroll;
    }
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

  // Calculate overall medication progress for floating pill
  const activeMeds = (data.prescriptions || [])
    .filter(p => p.status === 'ACTIVE')
    .flatMap(p => (p.items || []))
    .filter(item => {
      // Simple activation check for overall progress display
      const p = data.prescriptions?.find(pr => pr.items?.some(i => i.id === item.id));
      if (!p) return false;
      const now = new Date();
      const start = new Date(p.startDate);
      const days = item.durationDays || p.durationDays || 7;
      const expiry = new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
      return now <= expiry;
    });

  const overallProgress = activeMeds.length > 0
    ? activeMeds.reduce((acc, item) => {
        const p = data.prescriptions?.find(pr => pr.items?.some(i => i.id === item.id));
        if (!p) return acc;
        const start = new Date(p.startDate);
        const days = item.durationDays || p.durationDays || 7;
        const passed = Math.max(0, (new Date().getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
        return acc + Math.min(100, (passed / days) * 100);
      }, 0) / activeMeds.length
    : 0;

  const activeSection = currentSection === 'settings' ? previousSection : currentSection;

  return (
    <div className="patient-app-shell min-h-screen bg-ink flex overflow-x-hidden selection:bg-neon/30 selection:text-neon font-primary" data-doctor-theme={theme}>
      
      {/* Desktop Sidebar (Console) - Visible only on LG screens */}
      <Sidebar 
        currentSection={currentSection}
        onSectionChange={handleSectionChange}
        patientName={data.name}
      />

      <div className="patient-main-shell flex-1 flex flex-col min-h-screen overflow-x-hidden relative md:ml-[308px] p-0 md:p-5">
        {/* Main Content Area */}
        <main 
          ref={mainRef}
          className="patient-main-scroll flex-1 scroll-skin relative z-10 w-full queue-scroll"
        >
          <Suspense fallback={<LoadingFallback />}>
            <div className={`w-full min-h-full transition-all duration-[580ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${currentSection === 'settings' ? 'scale-[0.93] opacity-60 rounded-[32px] overflow-hidden pointer-events-none' : 'scale-100 opacity-100 rounded-none'}`}>
              {activeSection === 'home' && (
                <DashboardPage 
                  onNavigate={handleSectionChange} 
                  data={data} 
                  patientId={session.patientId} 
                  onSelectPrescription={(rx) => {
                    setSelectedPrescription(rx);
                    handleSectionChange('prescriptionPreview');
                  }}
                  fromSettings={previousSection === 'settings'}
                />
              )}
              {activeSection === 'records' && (
                <RecordsPage 
                  data={data} 
                  onSelectPrescription={(rx) => {
                    setSelectedPrescription(rx);
                    handleSectionChange('prescriptionPreview');
                  }}
                />
              )}
              {activeSection === 'medicines' && <MedicinesPage data={data} />}
              {activeSection === 'appointments' && <AppointmentsPage />}
              {activeSection === 'medication2' && <Medication2Page />}
              {activeSection === 'prescriptions' && (
                <PrescriptionsPage 
                  data={data} 
                  onNavigate={handleSectionChange} 
                  onSelectPrescription={(rx) => {
                    setSelectedPrescription(rx);
                    handleSectionChange('prescriptionPreview');
                  }}
                />
              )}
              {activeSection === 'prescriptions3' && (
                <Prescriptions3Page 
                  data={data} 
                  onNavigate={handleSectionChange} 
                  onSelectPrescription={(rx) => {
                    setSelectedPrescription(rx);
                    handleSectionChange('prescriptionPreview');
                  }}
                />
              )}
              {activeSection === 'network' && <NetworkPage />}
              {activeSection === 'messages' && <MessagesPage />}
              {activeSection === 'myqr' && <MyQrPage data={data} patientId={session.patientId} />}
              {activeSection === 'qrscan' && <QrScanPage />}
              {activeSection === 'nfc' && <NfcPage />}
              {activeSection === 'prescriptionPreview' && (
                <PrescriptionPreviewPage 
                  prescription={selectedPrescription} 
                  onBack={() => setCurrentSection(previousSection)} 
                />
              )}
            </div>

            <AnimatePresence>
              {currentSection === 'settings' && (
                <motion.div 
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute top-0 left-0 w-full h-full z-[100] overflow-hidden flex flex-col bg-ink"
                >
                   <SettingsPage onNavigate={handleSectionChange} data={data} />
                </motion.div>
              )}
            </AnimatePresence>
          </Suspense>
        </main>

        {/* Mobile Bottom Navigation - Decoupled from flow to prevent scroll locking */}
        {currentSection !== 'prescriptionPreview' && (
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
                onSectionChange={handleSectionChange}
              />
            </div>
          </motion.div>
        )}

      </div>


    </div>
  );
}

export default App;

import { lazy, Suspense, useState, useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Section } from './components/RadialMenu';
import { BottomNavWrapper } from './components/BottomNavWrapper';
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
const DoctorListPage = lazy(() => import('./pages/DoctorListPage').then(m => ({ default: m.DoctorListPage })));
const DoctorSlotPage = lazy(() => import('./pages/DoctorSlotPage').then(m => ({ default: m.DoctorSlotPage })));

import { ClipboardList, CheckCircle2 } from 'lucide-react';
import type { Prescription } from './types';
import { apiUrl, getAuthHeader } from './lib/api';
import { useAuth } from './lib/auth';
import { usePatientProfile } from './hooks/usePatientProfile';
import { Sidebar } from './components/Sidebar';

export function App() {
  const [currentSection, setCurrentSection] = useState<Section>('home');
  const [history, setHistory] = useState<Section[]>(['home']);
  const [selectedPrescription, setSelectedPrescription] = useState<Prescription | null>(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  const { session, isLoading: authLoading } = useAuth();
  
  // Fallback for older sessions that didn't explicitly store patientId
  const patientIdentifier = session?.patientId || (session as any)?.meiosisId || (session as any)?.userId || (session as any)?.id;
  const { data, isLoading: dataLoading, error, refresh } = usePatientProfile(patientIdentifier);

  const sectionScrollPositions = useRef<Record<string, number>>({});

  // Only block the whole UI if we have NO session or NO data whatsoever.
  // Background refetches (when data is stale) should not show a spinner.
  const isSyncing = authLoading || (session && dataLoading && !data);

  const handleSectionChange = (section: Section) => {
    if (mainRef.current) {
      sectionScrollPositions.current[currentSection] = mainRef.current.scrollTop;
    }
    setHistory(prev => [...prev, currentSection]);
    setCurrentSection(section);
  };

  const handleBack = () => {
    setHistory(prev => {
      const newHistory = [...prev];
      const previous = newHistory.pop();
      if (previous) {
        setCurrentSection(previous);
      } else {
        setCurrentSection('home');
      }
      return newHistory;
    });
  };

  // Typography & Theme Engine
  const [theme, setTheme] = useState(localStorage.getItem('meiosis_theme_v1') || 'obsidian');
  const [font, setFont] = useState(localStorage.getItem('meiosis_font_v1') || 'plex');
  const [timelineEngine, setTimelineEngine] = useState(localStorage.getItem('meiosis_timeline_v2') || 'modern');

  useEffect(() => {
    if (!patientIdentifier) return;

    const syncPreferences = async () => {
      try {
        const response = await fetch(apiUrl(`patient/${patientIdentifier}/preferences`), {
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

    // Defer preferences sync by 300ms so it never delays the first render.
    // The app is already visible by the time this fires.
    const timer = setTimeout(() => { syncPreferences(); }, 300);
    return () => clearTimeout(timer);
  }, [patientIdentifier]);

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

  const activeSection = currentSection;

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
            <div className={`w-full min-h-full transition-all duration-[580ms] ease-[cubic-bezier(0.22,1,0.36,1)] scale-100 opacity-100 rounded-none`}>
              {activeSection === 'home' && (
                <DashboardPage 
                  onNavigate={handleSectionChange} 
                  data={data} 
                  patientId={patientIdentifier} 
                  onSelectPrescription={(rx) => {
                    setSelectedPrescription(rx);
                    handleSectionChange('prescriptionPreview');
                  }}
                  fromSettings={history[history.length - 1] === 'settings'}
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
              {activeSection === 'appointments' && <AppointmentsPage data={data} />}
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
              {activeSection === 'myqr' && <MyQrPage data={data} patientId={patientIdentifier} />}
              {activeSection === 'qrscan' && <QrScanPage />}
              {activeSection === 'doctor-list' && (
                <DoctorListPage 
                  onBack={handleBack} 
                  onSelectDoctor={(id) => {
                    setSelectedDoctorId(id);
                    handleSectionChange('doctorSlot');
                  }}
                />
              )}
              {activeSection === 'doctorSlot' && (
                <DoctorSlotPage 
                  onBack={handleBack} 
                  doctorId={selectedDoctorId} 
                  onRefresh={refresh}
                  onNavigate={handleSectionChange}
                />
              )}
              {activeSection === 'nfc' && <NfcPage />}
              {activeSection === 'prescriptionPreview' && (
                <PrescriptionPreviewPage 
                  prescription={selectedPrescription} 
                  onBack={handleBack} 
                />
              )}
              {activeSection === 'settings' && (
                <SettingsPage 
                  onNavigate={handleSectionChange} 
                  data={data} 
                  onRefresh={refresh}
                />
              )}
            </div>

          </Suspense>
        </main>

        {/* Mobile Bottom Navigation - Handled independently to prevent scroll lag */}
        {activeSection !== 'doctor-list' && activeSection !== 'doctorSlot' && (
          <BottomNavWrapper 
            mainRef={mainRef}
            currentSection={currentSection}
            onSectionChange={handleSectionChange}
          />
        )}

      </div>


    </div>
  );
}

export default App;

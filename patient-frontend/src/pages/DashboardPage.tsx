import { useState, useEffect, useRef, useMemo } from 'react';
import { Search, Calendar, ShieldAlert, FileOutput, Upload, LayoutList, FileSignature, Clock, Plus, User, Settings, X, Phone, Mail, MapPin, Activity, Shield } from 'lucide-react';
import { cn } from '../components/Sidebar';
import type { PatientProfile, Prescription } from '../types';
import { addDays, isAfter, parseISO, startOfDay, differenceInDays } from 'date-fns';
import { PageHeader } from '../components/PageHeader';
import { motion, AnimatePresence } from 'framer-motion';

interface DashboardPageProps {
  onNavigate: (section: any) => void;
  data: PatientProfile;
  patientId: string;
  onSelectPrescription?: (rx: Prescription) => void;
  fromSettings?: boolean;
}

let globalShowAlert = true; // Persists across component mounts

export function DashboardPage({ onNavigate, data, onSelectPrescription, fromSettings }: DashboardPageProps) {
  const [showAlert, setShowAlert] = useState(globalShowAlert);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showProfileDrawer, setShowProfileDrawer] = useState(false);
  const now = useRef(new Date()).current;
  const carouselRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (showProfileDrawer) {
      document.body.style.overflow = 'hidden';
      const mainScroll = document.querySelector('.patient-main-scroll');
      if (mainScroll) {
        (mainScroll as HTMLElement).style.overflow = 'hidden';
      }
    } else {
      document.body.style.overflow = '';
      const mainScroll = document.querySelector('.patient-main-scroll');
      if (mainScroll) {
        (mainScroll as HTMLElement).style.overflow = '';
      }
    }
    return () => {
      document.body.style.overflow = '';
      const mainScroll = document.querySelector('.patient-main-scroll');
      if (mainScroll) {
        (mainScroll as HTMLElement).style.overflow = '';
      }
    };
  }, [showProfileDrawer]);
  
  const today = startOfDay(now);
  const { pendingLabs, upcomingAppointments, activePrescriptions, newReportsCount } = useMemo(() => {
    
    const pendingLabs = data.labReports.filter((l: any) => l.status === 'PENDING');
    
    const upcomingAppointments = data.appointments.filter(a => new Date(a.scheduledDate) > now && a.status !== 'CANCELLED');
    
    const activePrescriptions = data.prescriptions.filter(p => {
      if (p.status !== 'ACTIVE') return false;
      const expiryDate = addDays(parseISO(p.startDate), p.durationDays);
      return !isAfter(today, expiryDate);
    });

    const newReportsCount = data.labReports.filter(l => new Date(l.reportDate) > new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)).length;

    return { pendingLabs, upcomingAppointments, activePrescriptions, newReportsCount };
  }, [data, now]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const container = e.currentTarget;
    const index = Math.round(container.scrollLeft / container.offsetWidth);
    setActiveIndex(index);
  };

  useEffect(() => {
    if (!showAlert || pendingLabs.length <= 1) return;
    
    const timer1 = setTimeout(() => {
      if (carouselRef.current) {
        const scrollAmount = carouselRef.current.offsetWidth * 0.92;
        carouselRef.current.scrollTo({
          left: scrollAmount,
          behavior: 'smooth'
        });
      }
    }, 3000);

    const timer2 = setTimeout(() => {
      if (carouselRef.current) {
        carouselRef.current.scrollTo({
          left: 0,
          behavior: 'smooth'
        });
      }
    }, 5500);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [showAlert, pendingLabs.length]);
  
  const handleDismiss = () => {
    setShowAlert(false);
    globalShowAlert = false;
  };

  const nextAppointment = upcomingAppointments.length > 0 ? upcomingAppointments[0] : null;
  const next2Appointments = upcomingAppointments.slice(1, 3);
  
  const latestPrescription = activePrescriptions.length > 0 ? activePrescriptions[0] : null;

  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current === null || touchEndX.current === null) return;
    touchStartX.current = null;
    touchEndX.current = null;
  };

  return (
    <div 
      className="patient-page patient-dashboard-page w-full relative min-h-full flex flex-col"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <div 
        onClick={() => setShowProfileDrawer(true)} 
        className="cursor-pointer hover:opacity-90 transition-opacity p-6 pb-2 flex flex-row items-center justify-between gap-4 w-full"
      >
        <div className="space-y-2 flex-1 min-w-0">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-white tracking-tighter uppercase leading-none select-none">
            Welcome, {data.name.split(' ')[0]}
          </h1>
          <p className="text-mist text-xs sm:text-sm font-semibold opacity-60 max-w-2xl uppercase tracking-widest">
            Your Health. Fully In Your Control.
          </p>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setShowProfileDrawer(true);
          }}
          className="relative flex items-center justify-center w-12 h-12 rounded-lg border border-white/20 bg-white/5 shadow-xl hover:scale-105 active:scale-95 transition-all duration-200 group focus:outline-none shrink-0"
          title="View Profile"
        >
          <span className="text-white font-mono font-black text-lg tracking-tight select-none">
            {data.name ? data.name.charAt(0).toUpperCase() : 'P'}
          </span>
          <span className="absolute bottom-0 right-0 w-3 h-3 bg-neon border-2 border-[#030914] rounded-sm"></span>
        </button>
      </div>

      {/* Profile Sidebar/Drawer */}
      <AnimatePresence>
        {showProfileDrawer && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowProfileDrawer(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[210] cursor-default"
            />

            {/* Profile Floating Card */}
            <motion.div
              initial={{ x: '100%', opacity: 0, scale: 0.95 }}
              animate={{ x: 0, opacity: 1, scale: 1 }}
              exit={{ x: '100%', opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="fixed top-4 right-4 sm:top-6 sm:right-6 bottom-24 sm:bottom-28 z-[220] w-[calc(100%-32px)] sm:w-[380px] glass-card border border-wire/10 shadow-glass flex flex-col overflow-hidden rounded-[32px]"
            >
              {/* Top Row with Close Button */}
              <div className="absolute top-5 right-5 z-10">
                <button
                  onClick={() => setShowProfileDrawer(false)}
                  className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 border border-white/5 flex items-center justify-center text-mist hover:text-white transition-all duration-300 focus:outline-none hover:scale-105 active:scale-95"
                  aria-label="Close Profile"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Card Content (Scrollable for responsiveness) */}
              <div className="flex-1 overflow-y-auto p-6 scroll-skin space-y-6">
                {/* Profile Identity */}
                <div className="flex flex-col items-center mt-6 mb-2 text-center">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-neon to-sky p-[2px] mb-4 shadow-[0_0_30px_rgba(45,212,191,0.3)] relative group">
                    <div className="w-full h-full rounded-full bg-panel flex items-center justify-center relative overflow-hidden">
                      <div className="absolute inset-0 bg-gradient-to-br from-neon/10 to-sky/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      <span className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-br from-neon to-sky">
                        {data.name ? data.name.charAt(0).toUpperCase() : 'P'}
                      </span>
                    </div>
                  </div>
                  
                  <h3 className="text-xl font-semibold text-white tracking-tight mb-1">{data.name}</h3>
                  <div className="flex items-center gap-1.5 text-mist text-sm">
                    <Mail className="w-3.5 h-3.5 opacity-70" />
                    <span>{data.email}</span>
                  </div>
                  
                  <div className="mt-3 px-3 py-1 rounded-full bg-white/5 border border-wire/5 text-xs text-mist flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-neon animate-pulse-slow" />
                    Blood Group: <span className="text-white font-medium ml-1">{data.bloodGroup || 'O+'}</span>
                  </div>
                </div>

                <div className="h-[1px] w-full bg-wire/10" />

                {/* Information Fields */}
                <div className="space-y-3">
                  {/* MEIOSIS Code */}
                  <div className="p-3.5 bg-white/[0.02] border border-wire/5 rounded-2xl flex items-center gap-3 hover:bg-white/[0.03] transition-colors group">
                    <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-neon group-hover:scale-110 transition-transform">
                      <Shield className="w-4 h-4" />
                    </div>
                    <div className="flex-1">
                      <span className="text-[11px] text-mist block mb-0.5 uppercase tracking-wider font-medium">Meiosis ID</span>
                      <span className="text-sm text-white font-medium">
                        {data.meiosisId || data.universalCode || 'Not Assigned'}
                      </span>
                    </div>
                  </div>

                  {/* Phone */}
                  <div className="p-3.5 bg-white/[0.02] border border-wire/5 rounded-2xl flex items-center gap-3 hover:bg-white/[0.03] transition-colors group">
                    <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-sky group-hover:scale-110 transition-transform">
                      <Phone className="w-4 h-4" />
                    </div>
                    <div className="flex-1">
                      <span className="text-[11px] text-mist block mb-0.5 uppercase tracking-wider font-medium">Phone Number</span>
                      <span className="text-sm text-white font-medium">{data.phone || 'N/A'}</span>
                    </div>
                  </div>

                  {/* Health Score */}
                  <div className="p-3.5 bg-white/[0.02] border border-wire/5 rounded-2xl hover:bg-white/[0.03] transition-colors group">
                    <div className="flex justify-between items-center mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-neon/10 flex items-center justify-center text-neon">
                          <Activity className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-[11px] text-mist uppercase tracking-wider font-medium">Health Index</span>
                      </div>
                      <span className="text-sm text-white font-bold">{data.healthScore || 98}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-neon to-sky rounded-full relative" style={{ width: `${data.healthScore || 98}%` }}>
                         <div className="absolute inset-0 bg-white/20 animate-pulse-slow" />
                      </div>
                    </div>
                  </div>

                  {/* Address */}
                  <div className="p-3.5 bg-white/[0.02] border border-wire/5 rounded-2xl flex gap-3 hover:bg-white/[0.03] transition-colors group">
                    <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-mist group-hover:scale-110 transition-transform shrink-0">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="flex-1 pt-0.5">
                      <span className="text-[11px] text-mist block mb-1 uppercase tracking-wider font-medium">Address</span>
                      <span className="text-sm text-white/90 leading-relaxed block">{data.address || 'N/A'}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Footer Section */}
              <div className="p-5 border-t border-wire/10 bg-panel/50 backdrop-blur-md flex justify-end items-center shrink-0">
                <button
                  onClick={() => {
                    setShowProfileDrawer(false);
                    onNavigate('settings');
                  }}
                  className="flex items-center gap-2 px-5 py-2.5 bg-white/5 hover:bg-white/10 text-white rounded-full border border-white/5 transition-all duration-300 text-sm font-medium hover:shadow-[0_0_15px_rgba(255,255,255,0.1)] hover:-translate-y-0.5 active:translate-y-0 group"
                >
                  <Settings className="w-4 h-4 group-hover:rotate-45 transition-transform duration-500 text-mist group-hover:text-white" />
                  Settings
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>


      {/* Alert Section */}
      {showAlert && pendingLabs.length > 0 && (
        <div className="px-6 mt-4 mb-2">
          <div 
            ref={carouselRef} 
            onScroll={handleScroll}
            className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-4 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent"
          >
            
            {/* Actual Pending Labs */}
            {pendingLabs.map((lab: any) => (
              <div key={lab.id} className="snap-start shrink-0 w-full glass-card p-5 flex flex-col relative overflow-hidden group border border-wire/5 hover:border-wire/20 cursor-pointer transition-all duration-300 hover:scale-[1.01] hover:shadow-xl">
                <div className="absolute top-0 right-0 p-6 pointer-events-none opacity-10 group-hover:opacity-20 transition-all duration-300 group-hover:scale-110">
                  <ShieldAlert className="w-24 h-24 text-neon" />
                </div>
                
                <h2 className="section-title mb-4 flex items-center gap-2 relative z-10">
                  <ShieldAlert className="w-5 h-5 text-neon" /> Lab Report Requested
                </h2>
                
                <div className="mb-4 relative z-10 flex-1">
                  <p className="text-xl font-bold text-white mb-1">{lab.testName}</p>
                  <p className="text-neon font-medium mb-1">Status: Pending</p>
                  <p className="text-mist text-sm mb-1">Ref: {lab.title || 'Recent Consultation'}</p>
                </div>
                
                <div className="flex items-center gap-3 relative z-10">
                  <button 
                    className="action-btn !py-2 !px-4"
                    onClick={(e) => { 
                      e.stopPropagation(); 
                      const rx = data.prescriptions.find(p => p.title === lab.title);
                      if (rx && onSelectPrescription) {
                        onSelectPrescription(rx);
                      } else {
                        onNavigate('records'); 
                      }
                    }}
                  >
                    View Records
                  </button>
                  <button 
                    className="ghost-btn !py-2 !px-4"
                    onClick={(e) => { e.stopPropagation(); handleDismiss(); }}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
            
          </div>

          {/* Dot Indicator */}
          <div className="flex justify-center gap-1.5 mt-2">
            {Array.from({ length: pendingLabs.length }).map((_, idx) => (
              <div 
                key={idx} 
                className={`w-1.5 h-1.5 rounded-full transition-colors ${idx === activeIndex ? 'bg-[#00FF87]' : 'bg-white/20'}`}
              />
            ))}
          </div>
        </div>
      )}
      <div className="patient-page-content">
        <div className="space-y-8 pb-8">
          {/* KPI Metrics */}
          <div className="kpi-grid mb-12">
            {[
              { label: 'Upcoming Appointments', val: '-', onClick: () => onNavigate('appointments'), id: 'appointments' },
              { label: 'Active Channels', val: activePrescriptions.length, onClick: () => onNavigate('prescriptions'), id: 'prescriptions' },
              { label: 'New Reports', val: newReportsCount, onClick: () => onNavigate('records'), id: 'records' },
            ].map((item, i) => (
              <div
                key={i}
                onClick={item.onClick}
                className="group glass-card p-5 cursor-pointer hover:bg-white/5 transition-all duration-300 border border-wire/5 hover:border-wire/20 hover:scale-[1.02] hover:shadow-lg"
              >
                <p className="text-mist text-sm font-medium mb-3">{item.label}</p>
                <h3 className="text-2xl font-semibold text-white">
                  {item.val}
                </h3>
              </div>
            ))}
          </div>
    
          {/* Main Two Columns */}
          <div className="grid lg:grid-cols-2 gap-6 sm:gap-8">
            
            {/* Upcoming Appointment */}
            <div className="glass-card p-5 flex flex-col relative overflow-hidden group border border-wire/5 hover:border-wire/20 cursor-pointer transition-all duration-300 hover:shadow-2xl hover:scale-[1.01]" onClick={() => onNavigate('appointments')}>
              <div className="absolute top-0 right-0 p-6 pointer-events-none opacity-10 group-hover:opacity-20 transition-opacity duration-300 group-hover:scale-110">
                <Calendar className="w-24 h-24 text-neon" />
              </div>
              <h2 className="section-title mb-6 flex items-center gap-2 relative z-10">
                <Calendar className="w-5 h-5 text-neon" /> Upcoming Appointment
              </h2>
              
              <div className="flex flex-col items-center justify-center flex-1 py-10 relative z-10 text-center">
                <Calendar className="w-12 h-12 text-mist mb-4 opacity-30 animate-pulse" />
                <p className="text-white font-medium mb-1">No Upcoming Appointments</p>
                <p className="text-mist text-sm">Your schedule is completely clear.</p>
              </div>
            </div>

            {/* Latest Prescription */}
            <div className="glass-card p-5 flex flex-col relative overflow-hidden group border border-wire/5 hover:border-wire/20 cursor-pointer transition-all duration-300 hover:shadow-2xl hover:scale-[1.01]" onClick={() => onNavigate('prescriptions')}>
              <div className="absolute top-0 right-0 p-6 pointer-events-none opacity-10 group-hover:opacity-20 transition-opacity duration-300 group-hover:scale-110">
                <FileSignature className="w-24 h-24 text-sky" />
              </div>
              <div className="flex justify-between items-start mb-6 relative z-10">
                <div>
                  <h2 className="section-title flex items-center gap-2 mb-1">
                    <FileSignature className="w-5 h-5 text-sky" /> Latest Prescription
                  </h2>
                </div>
                {latestPrescription && <span className="chip chip-green">Active Track</span>}
              </div>
    
              {latestPrescription ? (
                <>
                  <p className="text-xl font-bold text-white mb-1 relative z-10">{latestPrescription.title}</p>
                  <p className="text-mist mb-6 relative z-10">{latestPrescription.doctor?.name || 'Doctor'} • {latestPrescription.doctor?.specialty || 'General Medicine'}</p>
    
                  {latestPrescription.items && latestPrescription.items.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-8 relative z-10">
                      {latestPrescription.items.slice(0, 3).map((item: any, idx: any) => (
                        <span key={idx} className="px-4 py-1.5 rounded-full bg-panel border-wire/10 border text-sm text-white font-medium shadow-glass">
                          {item.medicine} {item.dose}
                        </span>
                      ))}
                      {latestPrescription.items.length > 3 && (
                         <span className="px-4 py-1.5 rounded-full bg-white/5 border-wire/10 border text-sm text-mist font-medium">
                           +{latestPrescription.items.length - 3} more
                         </span>
                      )}
                    </div>
                  )}
    
                  <div className="grid grid-cols-2 gap-4 mb-8 relative z-10">
                    <div className="p-4 rounded-3xl bg-white/[0.02] border border-wire/10">
                      <span className="text-sm text-mist block mb-1">Status</span>
                      <div className="flex items-center gap-2">
                         <Clock className="w-3.5 h-3.5 text-sky" />
                         <strong className="text-white">{latestPrescription.durationDays - differenceInDays(today, parseISO(latestPrescription.startDate))} Days Left</strong>
                      </div>
                    </div>
                    <div className="p-4 rounded-3xl bg-white/[0.02] border border-wire/10">
                      <span className="text-sm text-mist block mb-1">Issued</span>
                      <strong className="text-white">{new Date(latestPrescription.startDate).toLocaleDateString()}</strong>
                    </div>
                  </div>
    
                  <div className="mt-auto relative z-10">
                    {latestPrescription.doctorNote && (
                      <p className="text-sm text-mist mb-5 flex items-start gap-2">
                        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-500 mt-0.5" />
                        <span className="line-clamp-2">{latestPrescription.doctorNote}</span>
                      </p>
                    )}
                    <div className="flex items-center gap-3">
                      <button className="action-btn !py-2 !px-4 !bg-white !text-slate-900 border-none shadow-[0_4px_14px_rgba(255,255,255,0.2)]" onClick={(e) => { e.stopPropagation(); onNavigate('medication2'); }}>View Medicines</button>
                      <button className="ghost-btn !py-2 !px-4" onClick={(e) => { e.stopPropagation(); onNavigate('prescriptions'); }}>View History</button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex flex-col items-center justify-center flex-1 py-8 relative z-10 text-center">
                  <FileSignature className="w-12 h-12 text-mist mb-4 opacity-50" />
                  <p className="text-white font-medium mb-1">No Active Tracks</p>
                  <p className="text-mist text-sm mb-6">Your current treatment plan has concluded.</p>
                  <button className="ghost-btn" onClick={(e) => { e.stopPropagation(); onNavigate('prescriptions'); }}>View Past Prescriptions</button>
                </div>
              )}
            </div>
          </div>
    
          {/* Quick Actions */}
          <div className="glass-card p-5 md:p-6 border border-wire/5">
            <h2 className="section-title mb-4 md:mb-6 border-b border-wire/10 pb-4">Quick Actions</h2>
            <div className="quick-actions-grid">
              <button className="min-h-[52px] flex items-center gap-3 px-6 py-3 rounded-full bg-white/[0.03] border border-wire/10 hover:bg-white/[0.08] hover:border-wire/30 hover:scale-[1.02] transition-all text-white font-medium text-sm group shadow-sm">
                <FileOutput className="w-4 h-4 text-sky shrink-0 group-hover:scale-110 transition-transform" />
                <span className="truncate">Share EMR</span>
              </button>
              <button className="min-h-[52px] flex items-center gap-3 px-6 py-3 rounded-full bg-white/[0.03] border border-wire/10 hover:bg-white/[0.08] hover:border-wire/30 hover:scale-[1.02] transition-all text-white font-medium text-sm group shadow-sm" onClick={() => onNavigate('records')}>
                <LayoutList className="w-4 h-4 text-neon shrink-0 group-hover:scale-110 transition-transform" />
                <span className="truncate">Health Summary</span>
              </button>
              <button className="min-h-[52px] flex items-center gap-3 px-6 py-3 rounded-full bg-white/[0.03] border border-wire/10 hover:bg-white/[0.08] hover:border-wire/30 hover:scale-[1.02] transition-all text-white font-medium text-sm group shadow-sm">
                <Upload className="w-4 h-4 text-mist shrink-0 group-hover:scale-110 transition-transform" />
                <span className="truncate">Upload Report</span>
              </button>
              <button className="min-h-[52px] flex items-center gap-3 px-6 py-3 rounded-full bg-rose-500/10 border border-rose-500/20 hover:bg-rose-500/20 hover:scale-[1.02] transition-all text-rose-300 font-medium text-sm group shadow-sm" onClick={() => onNavigate('nfc')}>
                <ShieldAlert className="w-4 h-4 shrink-0 group-hover:scale-110 transition-transform" />
                <span className="truncate">Emergency QR</span>
              </button>
            </div>
          </div>

          {/* Footer Quote — matching prescription page style */}
          <div className="mt-20 pb-4 flex flex-col items-start justify-start opacity-85 w-full">
            <div className="text-[36px] xs:text-[48px] sm:text-[80px] md:text-[110px] lg:text-[130px] font-black text-mist/95 tracking-tighter leading-[1.1] text-left max-w-full">
              <div>we've got</div>
              <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-4">
                <span>your back.</span>
                <span className="inline-block align-middle shrink-0 animate-pulse translate-y-[0.02em]">
                  <svg 
                    className="w-[1.1em] h-[1.1em] text-rose-600 fill-current drop-shadow-[0_0_15px_rgba(225,29,72,0.25)]" 
                    viewBox="0 0 24 24" 
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                  </svg>
                </span>
              </div>
            </div>

            {/* Thin Divider Line */}
            <div className="w-full h-[1px] bg-white/[0.08] my-6" />

            {/* Brand Name */}
            <p className="text-[22px] sm:text-[30px] font-black tracking-[0.25em] text-white/40 uppercase">
              MEIOSIS
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}

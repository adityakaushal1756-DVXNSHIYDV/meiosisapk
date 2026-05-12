import { useState, useEffect, useRef } from 'react';
import { Search, Calendar, ShieldAlert, FileOutput, Upload, LayoutList, FileSignature, Clock, Plus } from 'lucide-react';
import { cn } from '../components/Sidebar';
import type { PatientProfile, Prescription } from '../types';
import { addDays, isAfter, parseISO, startOfDay, differenceInDays } from 'date-fns';
import { PageHeader } from '../components/PageHeader';

interface DashboardPageProps {
  onNavigate: (section: any) => void;
  data: PatientProfile;
  patientId: string;
  onSelectPrescription?: (rx: Prescription) => void;
}

let globalShowAlert = true; // Persists across component mounts

export function DashboardPage({ onNavigate, data, onSelectPrescription }: DashboardPageProps) {
  const [showAlert, setShowAlert] = useState(globalShowAlert);
  const [activeIndex, setActiveIndex] = useState(0);
  const now = new Date();
  const carouselRef = useRef<HTMLDivElement>(null);
  
  const pendingLabs = data.labReports.filter(l => l.status === 'PENDING');

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const container = e.currentTarget;
    const index = Math.round(container.scrollLeft / container.offsetWidth);
    setActiveIndex(index);
  };

  useEffect(() => {
    if (!showAlert || pendingLabs.length <= 1) return;
    
    const timer1 = setTimeout(() => {
      if (carouselRef.current) {
        // Scroll forward by one card width (approx 92% of container width)
        const scrollAmount = carouselRef.current.offsetWidth * 0.92;
        carouselRef.current.scrollTo({
          left: scrollAmount,
          behavior: 'smooth'
        });
      }
    }, 3000);

    const timer2 = setTimeout(() => {
      if (carouselRef.current) {
        // Scroll back to start
        carouselRef.current.scrollTo({
          left: 0,
          behavior: 'smooth'
        });
      }
    }, 5500); // 3000 + 2500

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
    };
  }, [showAlert]);
  
  const handleDismiss = () => {
    setShowAlert(false);
    globalShowAlert = false;
  };
  
  const today = startOfDay(now);
  
  const upcomingAppointments = data.appointments.filter(a => new Date(a.scheduledDate) > now && a.status !== 'CANCELLED');
  
  // Updated to respect duration timer
  const activePrescriptions = data.prescriptions.filter(p => {
    if (p.status !== 'ACTIVE') return false;
    const expiryDate = addDays(parseISO(p.startDate), p.durationDays);
    return !isAfter(today, expiryDate);
  });

  const newReportsCount = data.labReports.filter(l => new Date(l.reportDate) > new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)).length;

  const nextAppointment = upcomingAppointments.length > 0 ? upcomingAppointments[0] : null;
  const next2Appointments = upcomingAppointments.slice(1, 3);
  
  const latestPrescription = activePrescriptions.length > 0 ? activePrescriptions[0] : null;

  return (
    <div className="patient-page patient-dashboard-page animate-[page-enter_0.4s_ease-out_forwards] w-full relative min-h-full flex flex-col">
      <PageHeader 
        title={`Welcome, ${data.name.split(' ')[0]}`}
        description="Your Health. Fully In Your Control."
      />

      <div className="px-6 mt-6 mb-6">
        <div className="relative w-full">
          <Search className="w-5 h-5 absolute left-5 top-1/2 -translate-y-1/2 text-neon" />
          <input 
            type="text" 
            placeholder="Search health data, records, or active tracks..." 
            className="w-full pl-14 pr-6 py-4 rounded-3xl border border-wire/10 bg-white/[0.03] text-white outline-none focus:border-neon focus:ring-1 focus:ring-neon text-base transition-all focus:bg-white/[0.05] shadow-[0_20px_50px_rgba(0,0,0,0.3)]"
          />
        </div>
      </div>

      {/* Alert Section */}
      {showAlert && pendingLabs.length > 0 && (
        <div className="px-6 mt-4 mb-2">
          <div 
            ref={carouselRef} 
            onScroll={handleScroll}
            className="flex gap-4 overflow-x-auto snap-x snap-mandatory pb-4 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent"
          >
            
            {/* Actual Pending Labs */}
            {pendingLabs.map(lab => (
              <div key={lab.id} className="snap-start shrink-0 w-full glass-card p-5 flex flex-col relative overflow-hidden group border border-wire/5 hover:border-wire/20 cursor-pointer transition-all">
                <div className="absolute top-0 right-0 p-6 pointer-events-none opacity-10 group-hover:opacity-20 transition-opacity">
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
        <div className="space-y-8 pb-32">
          {/* KPI Metrics */}
          <div className="kpi-grid mb-12">
            {[
              { label: 'Upcoming Appointments', val: upcomingAppointments.length, onClick: () => onNavigate('appointments'), id: 'appointments' },
              { label: 'Active Channels', val: activePrescriptions.length, onClick: () => onNavigate('prescriptions'), id: 'prescriptions' },
              { label: 'New Reports', val: newReportsCount, onClick: () => onNavigate('records'), id: 'records' },
              { label: 'Appointments Booked', val: data.appointments.length, sub: 'Across care timeline', onClick: () => onNavigate('appointments'), id: 'appointments2' },
            ].map((item, i) => (
              <div
                key={i}
                onClick={item.onClick}
                className="group glass-card p-5 cursor-pointer hover:bg-white/5 transition-colors border border-wire/5 hover:border-wire/20"
              >
                <p className="text-mist text-sm font-medium mb-3">{item.label}</p>
                <h3 className="text-2xl font-semibold text-white">
                  {item.val}
                  {item.sub && <span className="block text-xs font-normal text-mist mt-1">{item.sub}</span>}
                </h3>
              </div>
            ))}
          </div>
    
          {/* Main Two Columns */}
          <div className="grid lg:grid-cols-2 gap-6 sm:gap-8">
            
            {/* Upcoming Appointment */}
            <div className="glass-card p-5 flex flex-col relative overflow-hidden group border border-wire/5 hover:border-wire/20 cursor-pointer transition-all" onClick={() => onNavigate('appointments')}>
              <div className="absolute top-0 right-0 p-6 pointer-events-none opacity-10 group-hover:opacity-20 transition-opacity">
                <Calendar className="w-24 h-24 text-neon" />
              </div>
              <h2 className="section-title mb-6 flex items-center gap-2 relative z-10">
                <Calendar className="w-5 h-5 text-neon" /> Upcoming Appointment
              </h2>
              
              {nextAppointment ? (
                <>
                  <div className="mb-6 relative z-10">
                    <p className="text-xl font-bold text-white mb-1">{nextAppointment.doctor?.name || 'Assigned Doctor'}</p>
                    <p className="text-neon font-medium mb-1">
                      {new Date(nextAppointment.scheduledDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      {nextAppointment.slotStartTime ? ` • ${new Date(nextAppointment.slotStartTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                    </p>
                    <p className="text-mist text-sm mb-1">Hospital: {nextAppointment.doctor?.hospital || 'Online'}</p>
                    <p className="text-mist text-sm">Mode: {nextAppointment.mode === 'IN_PERSON' ? 'In-person' : 'Teleconsult'}</p>
                  </div>
                  
                  <div className="flex items-center gap-3 mb-8 relative z-10">
                    <button className="action-btn !py-2 !px-4" onClick={(e) => { e.stopPropagation(); onNavigate('appointments'); }}>View Details</button>
                    <button className="ghost-btn !py-2 !px-4" onClick={(e) => { e.stopPropagation(); }}>Reschedule</button>
                  </div>
    
                  {next2Appointments.length > 0 && (
                    <div className="mt-auto border-t border-wire/10 pt-5 relative z-10">
                      <h3 className="text-sm font-semibold text-white mb-4">Next Enqueued</h3>
                      <div className="space-y-4">
                        {next2Appointments.map((apt, idx) => (
                          <div key={apt.id} className="flex gap-4 relative">
                            {idx < next2Appointments.length - 1 && <div className="absolute left-[7px] top-4 bottom-[-16px] w-[2px] bg-wire/10"></div>}
                            <div className={cn("w-4 h-4 rounded-full border-2 bg-ink z-10 shrink-0 mt-0.5", idx === 0 ? "border-neon" : "border-mist")}></div>
                            <div>
                              <p className="text-sm font-medium text-mist">{new Date(apt.scheduledDate).toLocaleDateString()}</p>
                              <p className="font-semibold text-white">{apt.doctor?.name || 'Doctor'} • {apt.title}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center flex-1 py-8 relative z-10 text-center">
                  <Calendar className="w-12 h-12 text-mist mb-4 opacity-50" />
                  <p className="text-white font-medium mb-1">No Upcoming Appointments</p>
                  <p className="text-mist text-sm mb-6">Your schedule is completely clear.</p>
                  <button className="action-btn" onClick={(e) => { e.stopPropagation(); onNavigate('appointments'); }}>Book Appointment</button>
                </div>
              )}
            </div>
    
            {/* Latest Prescription */}
            <div className="glass-card p-5 flex flex-col relative overflow-hidden group border border-wire/5 hover:border-wire/20 cursor-pointer transition-all" onClick={() => onNavigate('prescriptions')}>
              <div className="absolute top-0 right-0 p-6 pointer-events-none opacity-10 group-hover:opacity-20 transition-opacity">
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
                      {latestPrescription.items.slice(0, 3).map((item, idx) => (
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
              <button className="min-h-[52px] flex items-center gap-3 px-6 py-3 rounded-full bg-white/[0.03] border border-wire/10 hover:bg-white/[0.08] hover:border-wire/30 hover:scale-[1.02] transition-all text-white font-medium text-sm group shadow-sm" onClick={() => onNavigate('appointments')}>
                <Calendar className="w-4 h-4 text-purple-400 shrink-0 group-hover:scale-110 transition-transform" />
                <span className="truncate">Add Appointment</span>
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
        </div>
      </div>
    </div>
  );
}

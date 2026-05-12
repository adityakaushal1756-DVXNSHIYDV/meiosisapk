import { 
  Calendar, Pill, Activity, TrendingUp, ShieldAlert, FileText, ChevronRight, User, 
  FlaskConical, CheckCircle2, LoaderCircle, Lock, FileSearch, ShieldCheck,
  FileSignature, Search, Clock
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  ReferenceLine
} from 'recharts';
import { format, parseISO, subDays, eachDayOfInterval, isSameDay, addDays, isAfter, startOfDay, differenceInDays } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../components/Sidebar';
import type { PatientProfile, Prescription, Appointment } from '../types';
import { useState, useEffect, useMemo } from 'react';
import { PrescriptionDetailDrawer } from '../components/PrescriptionDetailDrawer';
import { apiUrl, getAuthHeader } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

interface RecordsPageProps {
  data: PatientProfile;
  onSelectPrescription: (prescription: Prescription) => void;
}

export function RecordsPage({ data, onSelectPrescription }: RecordsPageProps) {
  const [isCompactDevice, setIsCompactDevice] = useState(() => window.innerWidth <= 1180);
  const [selectedPrescription, setSelectedPrescription] = useState<Prescription | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // ── Health Sentiment Logic ──────────────────────────────────────────
  const extractSeverity = (note: string = "") => {
    if (note.includes("Severity: SEVERE")) return { value: 20, label: "EXTREME", color: "#FF5252" };
    if (note.includes("Severity: MILD")) return { value: 60, label: "MILD", color: "#FFB347" };
    if (note.includes("Severity: LOW")) return { value: 100, label: "LOW", color: "#52FF9D" };
    return { value: 85, label: "NORMAL", color: "#83D4FF" }; // Default
  };

  const prescriptions = data.prescriptions || [];
  const labs = data.labReports || [];
  const appointments = data.appointments || [];

  const timelineData = [...prescriptions]
    .sort((a, b) => parseISO(a.startDate).getTime() - parseISO(b.startDate).getTime())
    .map(p => {
      const sev = extractSeverity(p.doctorNote);
      return {
        date: format(parseISO(p.startDate), "MMM dd"),
        sentiment: sev.value,
        label: sev.label,
        color: sev.color,
        title: p.title
      };
    });

  const graphData = timelineData.length > 0 ? timelineData : [
    { date: "Current", sentiment: 100, label: "OPTIMAL", color: "#52FF9D" }
  ];

  const currentStatus = timelineData.length > 0 
    ? timelineData[timelineData.length - 1]
    : { label: "STABLE", color: "#52FF9D" };

  // ── Prescription Overview Logic ──────────────────────────────────────
  const today = startOfDay(new Date());

  const activePrescriptions = useMemo(() => (data.prescriptions || []).filter(p => {
    if (typeof p.isActive === 'boolean') return p.isActive;
    if (p.status !== 'ACTIVE') return false;
    const expiryDate = addDays(parseISO(p.startDate), p.durationDays || 7);
    return !isAfter(today, expiryDate);
  }), [data.prescriptions, today]);

  const pastPrescriptions = useMemo(() => (data.prescriptions || []).filter(p => {
    if (typeof p.isActive === 'boolean') return !p.isActive;
    if (p.status !== 'ACTIVE') return true;
    const expiryDate = addDays(parseISO(p.startDate), p.durationDays || 7);
    return isAfter(today, expiryDate);
  }), [data.prescriptions, today]);

  useEffect(() => {
    const handleResize = () => setIsCompactDevice(window.innerWidth <= 1180);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <>
      <div className="patient-page patient-records-page animate-[page-enter_0.4s_ease-out_forwards] w-full bg-ink/30 relative">
      
      <PageHeader 
        title="Clinical Records"
        description="Unified analytics & patient-controlled intelligence console."
        actions={
          <div className="flex bg-white/[0.03] p-1 rounded-full border border-wire/10 backdrop-blur-3xl shadow-xl">
             <div className="px-5 py-2 text-[10px] font-black text-neon uppercase tracking-[0.2em] flex items-center gap-2.5">
               <div className="w-2 h-2 rounded-full bg-neon animate-pulse"></div>
               EMR Visibility: ACTIVE
             </div>
          </div>
        }
      />

      <div className="patient-page-content pb-32">
        {/* Health Sentiment Graph Section */}
        <section className="records-graph-panel shrink-0 h-80 glass-card p-6 border border-wire/10 relative overflow-hidden flex flex-col bg-gradient-to-br from-white/[0.03] to-transparent mb-12">
          <div className="flex items-center justify-between mb-2">
            <div>
                <div className="flex items-center gap-2 mb-1">
                  <div className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: currentStatus.color }}></div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white/60">Condition Sentiment</span>
                </div>
                <h2 className="text-xl font-bold text-white tracking-tight">Health Analysis Graph</h2>
            </div>
            <div className="text-right">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-mist block mb-1">Current Sync</span>
                <span className="text-sm font-bold tracking-wider" style={{ color: currentStatus.color }}>{currentStatus.label}</span>
            </div>
          </div>

          <div className="flex-1 min-h-0 w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={graphData} margin={isCompactDevice ? { top: 10, right: 4, left: -32, bottom: 0 } : { top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="sentimentGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={currentStatus.color} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={currentStatus.color} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.03)" />
                <XAxis 
                  dataKey="date" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10, fontWeight: 600 }} 
                  dy={10}
                />
                <YAxis 
                  domain={[0, 100]} 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 10, fontWeight: 600 }} 
                />
                <Tooltip 
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const d = payload[0].payload;
                      return (
                        <div className="p-3 bg-slate-900/90 border border-wire/20 backdrop-blur-xl rounded-xl shadow-2xl">
                          <p className="text-[9px] font-semibold uppercase tracking-wider text-mist mb-1">{d.date}</p>
                          <p className="text-xs font-bold text-white mb-1">{d.title || "Consultation"}</p>
                          <div className="flex items-center gap-2">
                             <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: d.color }}></div>
                             <span className="text-[10px] font-semibold uppercase tracking-tight" style={{ color: d.color }}>{d.label} SEVERITY</span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Area 
                  type="monotone" 
                  dataKey="sentiment" 
                  stroke={currentStatus.color} 
                  strokeWidth={3}
                  fillOpacity={1} 
                  fill="url(#sentimentGradient)" 
                  animationDuration={isCompactDevice ? 250 : 1500}
                />
                <ReferenceLine y={20} stroke="#FF5252" strokeDasharray="5 5" strokeOpacity={0.2} label={{ position: 'right', value: 'CRITICAL', fill: '#FF5252', fontSize: 8, fontWeight: 600 }} />
                <ReferenceLine y={60} stroke="#FFB347" strokeDasharray="5 5" strokeOpacity={0.2} label={{ position: 'right', value: 'MODERATE', fill: '#FFB347', fontSize: 8, fontWeight: 600 }} />
                <ReferenceLine y={100} stroke="#52FF9D" strokeDasharray="5 5" strokeOpacity={0.2} label={{ position: 'right', value: 'OPTIMAL', fill: '#52FF9D', fontSize: 8, fontWeight: 600 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-neon/5 blur-[100px] rounded-full pointer-events-none"></div>
        </section>

        {/* Prescription Overview Integrated Section */}
        <div className="space-y-10">
          {/* Intelligence Header - Professional Glass Refinement */}
          <section className="glass-card p-6 md:p-10 border border-white/5 relative overflow-hidden bg-[#0A121A]/40">
            <div className="absolute top-0 right-0 w-80 h-80 bg-neon/5 blur-[120px] rounded-full pointer-events-none -translate-y-1/2 translate-x-1/4"></div>
            
            <div className="flex flex-col md:flex-row gap-8 justify-between relative z-10">
              <div className="max-w-md">
                <div className="flex items-center gap-2 mb-3">
                   <ShieldCheck className="w-3.5 h-3.5 text-neon" />
                   <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-neon/80">Clinical Intelligence Console</span>
                </div>
                <h2 className="text-2xl md:text-4xl font-black text-white tracking-tight leading-none mb-4">
                  {activePrescriptions.length} Active <span className="text-neon/90">Tracks</span>
                </h2>
                <p className="text-mist/70 text-sm font-medium leading-relaxed max-w-[340px]">
                  Real-time synchronization of your medical pipeline, secured via DPDP-compliant encryption.
                </p>
              </div>

              <div className="flex flex-wrap md:flex-row gap-4 items-center">
                <div className="bg-white/[0.02] border border-white/5 px-6 py-4 rounded-3xl flex items-center gap-5 min-w-[140px] backdrop-blur-md">
                  <div className="w-10 h-10 rounded-2xl bg-neon/5 flex items-center justify-center border border-neon/10">
                     <FileSignature className="w-5 h-5 text-neon/60" />
                  </div>
                  <div>
                     <span className="text-2xl font-black text-white leading-none block">{prescriptions.length}</span>
                     <span className="text-[9px] font-bold uppercase tracking-widest text-mist/40">Scripts</span>
                  </div>
                </div>
                <div className="bg-white/[0.02] border border-white/5 px-6 py-4 rounded-3xl flex items-center gap-5 min-w-[140px] backdrop-blur-md">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-400/5 flex items-center justify-center border border-indigo-400/10">
                     <Activity className="w-5 h-5 text-indigo-400/60" />
                  </div>
                  <div>
                     <span className="text-2xl font-black text-white leading-none block">{labs.length}</span>
                     <span className="text-[9px] font-bold uppercase tracking-widest text-mist/40">Reports</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Care Pipeline */}
          {prescriptions.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-8 px-2">
                <h3 className="text-[11px] font-black uppercase tracking-[0.3em] text-white/40 flex items-center gap-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-neon/40"></div>
                  Treatment Pipeline
                </h3>
              </div>
              
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
                {[...prescriptions].sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime()).slice(0, 6).map(p => {
                  const startDate = parseISO(p.startDate);
                  const expiryDate = addDays(startDate, p.durationDays || 7);
                  const daysPassed = Math.max(0, differenceInDays(today, startDate));
                  const totalDays = p.durationDays || 7;
                  const progress = Math.min(100, Math.max(0, (daysPassed / totalDays) * 100));
                  const daysLeft = Math.max(0, totalDays - daysPassed);
                  
                  const isActive = typeof p.isActive === 'boolean' 
                    ? p.isActive 
                    : (p.status === 'ACTIVE' && !isAfter(today, expiryDate));

                  return (
                    <div 
                      key={p.id} 
                      onClick={() => {
                        onSelectPrescription(p);
                      }}
                      className={cn(
                        "glass-card p-6 border transition-all duration-300 relative overflow-hidden group flex flex-col h-full cursor-pointer",
                        isActive 
                          ? "border-white/5 hover:border-neon/20 bg-white/[0.01] hover:bg-white/[0.03]" 
                          : "border-white/5 bg-white/[0.01] grayscale opacity-60"
                      )}
                    >
                      {/* Progress Line */}
                      <div className="absolute top-0 inset-x-0 h-[1.5px] bg-white/5">
                         <div className={cn("h-full transition-all duration-1000", isActive ? "bg-neon shadow-[0_0_12px_#52FF9D]" : "bg-mist/20")} style={{ width: `${progress}%` }}></div>
                      </div>

                      <div className="flex justify-between items-start mb-6">
                         <div className={cn(
                           "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border transition-colors",
                           isActive ? "bg-neon/5 border-neon/10 text-neon/50 group-hover:text-neon" : "bg-white/5 border-white/5 text-mist/20"
                         )}>
                           <FileText className="w-6 h-6" />
                         </div>
                         <div className="text-right">
                            <span className="text-[9px] font-bold uppercase tracking-widest text-mist/40 block mb-1">
                              {isActive ? 'Validity' : 'Concluded'}
                            </span>
                            <div className="flex flex-col items-end">
                               <span className={cn("text-xl font-black tracking-tighter", isActive ? "text-white" : "text-mist/30")}>
                                 {isActive ? `${daysLeft}d` : 'Expired'}
                               </span>
                            </div>
                         </div>
                      </div>

                      <h4 className={cn("text-lg font-bold mb-1 tracking-tight truncate", isActive ? "text-white" : "text-mist/40")}>{p.title}</h4>
                      <p className="text-[10px] font-bold text-neon/40 uppercase tracking-widest mb-8 truncate">{p.doctor?.name}</p>

                      <div className="mt-auto">
                         <button 
                           className={cn(
                             "w-full py-4 rounded-full text-[10px] font-black uppercase tracking-[0.2em] transition-all duration-300 flex justify-center items-center gap-3 group/btn border",
                             isActive 
                               ? "bg-white/5 border-white/10 text-white/60 hover:bg-neon hover:border-neon hover:text-ink hover:shadow-[0_8px_25px_rgba(82,255,157,0.3)]"
                               : "bg-transparent border-white/5 text-mist/20 cursor-not-allowed"
                           )}
                         >
                           View Digital RX
                           <ChevronRight className="w-3 h-3 group-hover/btn:translate-x-1 transition-transform" />
                         </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Clinical Archive Summary */}
          <section className="grid lg:grid-cols-2 gap-6 pt-8 border-t border-white/5">
            <div>
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-mist/50 mb-4 px-1">Prescription History</h3>
              <div className="space-y-2">
                {pastPrescriptions.slice(0, 3).map(p => (
                  <div key={p.id} className="p-4 rounded-xl bg-white/[0.02] border border-transparent flex items-center gap-4 group">
                    <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-mist/60 shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-bold text-mist truncate">{p.title}</h4>
                      <p className="text-[10px] font-mono text-mist/40 uppercase tracking-tighter">Concluded • {format(parseISO(p.startDate), 'MMM dd, yyyy')}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-[10px] font-semibold uppercase tracking-wider text-mist/50 mb-4 px-1">Recent Lab Results</h3>
              <div className="space-y-2">
                {labs.slice(0, 3).map(l => (
                  <div key={l.id} className="p-4 rounded-xl bg-sky/5 border border-sky/10 flex items-center gap-4">
                    <div className="w-8 h-8 rounded-lg bg-sky/10 flex items-center justify-center text-sky/70 shrink-0">
                      <Activity className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-bold text-sky truncate">{l.title}</h4>
                      <p className="text-[10px] font-mono text-sky/60 uppercase tracking-tighter">{l.labName} • {format(parseISO(l.reportDate), 'MMM dd, yyyy')}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
    </>
  );
}


import { Calendar, Pill, Activity, TrendingUp, ShieldAlert, FileText, ChevronRight, User, FlaskConical, CheckCircle2, LoaderCircle, Lock, FileSearch, ShieldCheck } from 'lucide-react';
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
import { format, parseISO, subDays, eachDayOfInterval, isSameDay } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../components/Sidebar';
import type { PatientProfile, Prescription, Appointment } from '../types';
import { useState, useEffect } from 'react';
import { RecordDetailPanel } from '../components/RecordDetailPanel';
import { apiUrl, getAuthHeader } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

interface RecordsPageProps {
  data: PatientProfile;
}

export function RecordsPage({ data }: RecordsPageProps) {
  const [isCompactDevice, setIsCompactDevice] = useState(() => window.innerWidth <= 1180);

  // ── Health Sentiment Logic ──────────────────────────────────────────
  const extractSeverity = (note: string = "") => {
    if (note.includes("Severity: SEVERE")) return { value: 20, label: "EXTREME", color: "#FF5252" };
    if (note.includes("Severity: MILD")) return { value: 60, label: "MILD", color: "#FFB347" };
    if (note.includes("Severity: LOW")) return { value: 100, label: "LOW", color: "#52FF9D" };
    return { value: 85, label: "NORMAL", color: "#83D4FF" }; // Default
  };

  const prescriptions = data.prescriptions || [];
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

  useEffect(() => {
    const handleResize = () => setIsCompactDevice(window.innerWidth <= 1180);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <>
      <div className="patient-page patient-records-page min-h-full flex flex-col animate-[page-enter_0.4s_ease-out_forwards] max-w-7xl mx-auto bg-ink/30 relative">
      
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

      {/* Health Sentiment Graph Section */}
      <section className="records-graph-panel shrink-0 h-80 glass-card p-6 border border-wire/10 relative overflow-hidden flex flex-col bg-gradient-to-br from-white/[0.03] to-transparent mb-10">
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

        {/* Abstract background glow */}
        <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-neon/5 blur-[100px] rounded-full pointer-events-none"></div>
      </section>

      </div>
    </>
  );
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

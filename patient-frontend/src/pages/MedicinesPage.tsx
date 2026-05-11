import { useState, useMemo } from 'react';
import { Pill, FileText, Clock, AlertTriangle, CheckCircle2, Activity, ChevronLeft } from 'lucide-react';
import { cn } from '../components/Sidebar';
import type { PatientProfile, Prescription, PrescriptionItem } from '../types';
import { differenceInDays, addDays, parseISO, startOfDay } from 'date-fns';
import { PageHeader } from '../components/PageHeader';
import { motion, AnimatePresence } from 'framer-motion';

interface MedicinesPageProps {
  data: PatientProfile;
}

// ── Client-side mirror of backend parse-duration.js ───────────────────────
function parseDurationToDays(str: string | null | undefined): number | null {
  if (!str || typeof str !== 'string') return null;
  const s = str.trim().toLowerCase();
  if (!s) return null;
  const match = s.match(/^(\d+(?:\.\d+)?)\s*(d|day|days|w|week|weeks|m|month|months|y|year|years)?\.?$/);
  if (!match) return null;
  const value = parseFloat(match[1]);
  const unit = (match[2] || 'd').charAt(0);
  let days: number;
  switch (unit) {
    case 'd': days = Math.round(value); break;
    case 'w': days = Math.round(value * 7); break;
    case 'm': days = Math.round(value * 30); break;
    case 'y': days = Math.round(value * 365); break;
    default:  days = Math.round(value);
  }
  return days > 0 ? days : null;
}

function isItemActive(
  item: PrescriptionItem,
  prescription: Prescription,
  today: Date
): boolean {
  if (typeof item.isActive === 'boolean') return item.isActive;
  const itemDays =
    item.durationDays ??
    parseDurationToDays(item.timing) ??
    prescription.durationDays ??
    30;
  const start = parseISO(prescription.startDate);
  const expiry = addDays(start, itemDays);
  return today <= expiry;
}

interface ActiveMedItem extends PrescriptionItem {
  doctorName: string | undefined;
  totalDays: number;
  daysLeft: number;
  progress: number;
  dayNumber: number;
  cycleEnd: Date;
}

interface InactiveMedItem extends PrescriptionItem {
  doctorName: string | undefined;
  totalDays: number;
  endedOn: string;
}

export function MedicinesPage({ data }: MedicinesPageProps) {
  const today = startOfDay(new Date());
  const [view, setView] = useState<'main' | 'progress'>('main');

  const { allActiveItems, allInactiveItems } = useMemo(() => {
    const active: ActiveMedItem[] = [];
    const inactive: InactiveMedItem[] = [];

    (data.prescriptions || []).forEach(p => {
      if (p.status !== 'ACTIVE') {
        (p.items || []).forEach(item => {
          const itemDays = item.durationDays ?? parseDurationToDays(item.timing) ?? p.durationDays ?? 30;
          inactive.push({
            ...item,
            doctorName: p.doctor?.name,
            totalDays: itemDays,
            endedOn: addDays(parseISO(p.startDate), itemDays).toLocaleDateString(),
          });
        });
        return;
      }

      (p.items || []).forEach(item => {
        const isActive = isItemActive(item, p, today);
        const itemDays = item.durationDays ?? parseDurationToDays(item.timing) ?? p.durationDays ?? 30;
        const start = parseISO(p.startDate);
        const cycleEnd = addDays(start, itemDays);

        if (isActive) {
          const daysPassed = Math.max(0, differenceInDays(today, start));
          const daysLeft = Math.max(0, itemDays - daysPassed);
          const progress = Math.min(100, (daysPassed / itemDays) * 100);
          active.push({
            ...item,
            doctorName: p.doctor?.name,
            totalDays: itemDays,
            daysLeft,
            progress,
            dayNumber: daysPassed + 1,
            cycleEnd,
          });
        } else {
          inactive.push({
            ...item,
            doctorName: p.doctor?.name,
            totalDays: itemDays,
            endedOn: cycleEnd.toLocaleDateString(),
          });
        }
      });
    });
    return { allActiveItems: active, allInactiveItems: inactive };
  }, [data, today]);

  const [selectedMedicine, setSelectedMedicine] = useState<string | null>(
    allActiveItems.length > 0 ? allActiveItems[0].medicine : null
  );

  if (view === 'progress') {
    return (
      <div className="patient-page animate-[page-enter_0.4s_ease-out_forwards] w-full min-h-full flex flex-col relative bg-ink">
        <div className="p-6 pb-2 flex items-center justify-between">
          <div>
             <h1 className="text-3xl font-black text-white tracking-tighter uppercase">Treatment Progress</h1>
             <p className="text-mist text-xs font-medium opacity-60">Full lifecycle tracking for active protocols.</p>
          </div>
          <button 
            onClick={() => setView('main')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Back
          </button>
        </div>

        <div className="p-6 space-y-6 flex-1 overflow-y-auto scroll-skin pb-32">
           <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {allActiveItems.map((item, idx) => (
                <div key={idx} className="glass-card p-6 border border-wire/10 relative overflow-hidden group">
                   <div className="absolute top-0 right-0 w-24 h-24 bg-neon/5 rounded-full blur-2xl"></div>
                   <div className="flex items-center gap-3 mb-6">
                      <div className="w-12 h-12 rounded-2xl bg-neon/10 flex items-center justify-center border border-neon/30 text-neon shadow-[0_0_20px_rgba(82,255,157,0.1)]">
                         <Pill className="w-6 h-6" />
                      </div>
                      <div>
                         <h3 className="text-lg font-black text-white leading-none mb-1 uppercase tracking-tight">{item.medicine}</h3>
                         <p className="text-[10px] font-bold text-mist/60 uppercase tracking-widest">{item.dose}</p>
                      </div>
                   </div>

                   <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4 pt-4 border-t border-white/5">
                         <div>
                            <span className="text-[9px] text-mist/40 uppercase font-black tracking-widest block mb-0.5">Current Day</span>
                            <span className="text-sm font-bold text-white tracking-tight">{item.dayNumber} <span className="text-mist/30">/ {item.totalDays}</span></span>
                         </div>
                         <div>
                            <span className="text-[9px] text-mist/40 uppercase font-black tracking-widest block mb-0.5">Remaining</span>
                            <span className={cn("text-sm font-bold tracking-tight", item.daysLeft <= 2 ? "text-rose-400" : "text-sky")}>{item.daysLeft} Days</span>
                         </div>
                      </div>
                   </div>
                </div>
              ))}
              {allActiveItems.length === 0 && (
                <div className="col-span-full py-20 text-center text-mist/40 font-medium">No active medication tracks to monitor.</div>
              )}
           </div>
        </div>
      </div>
    );
  }

  return (
    <div className="patient-page patient-medicines-page animate-[page-enter_0.4s_ease-out_forwards] w-full min-h-full flex flex-col relative">
      <PageHeader 
        title="My Medications"
        description="Real-time treatment tracker & adherence assistant."
        actions={
          <div className="flex bg-white/[0.03] p-1.5 rounded-full border border-white/5 backdrop-blur-3xl shadow-2xl">
             <div className="px-6 py-2.5 text-xs font-semibold text-neon uppercase tracking-wider flex items-center gap-3">
               <div className="w-2.5 h-2.5 rounded-full bg-neon animate-pulse shadow-[0_0_10px_rgba(82,255,157,0.8)]"></div>
               {allActiveItems.length} Active Protocols
             </div>
          </div>
        }
      />

      <div className="patient-page-content flex-1 overflow-y-auto scroll-skin pb-40 queue-scroll px-6">
        
        {/* Today's Schedule - Prominent at the Top */}
        <div className="mb-10 pt-4">
          <div className="glass-card p-6 md:p-10 border border-wire/10 relative overflow-hidden bg-gradient-to-br from-neon/[0.03] to-transparent">
            <div className="absolute top-0 right-0 w-64 h-64 bg-neon/5 rounded-full blur-[100px] pointer-events-none"></div>
            <div className="flex justify-between items-start mb-10 relative z-10">
              <div>
                <h2 className="text-3xl font-black text-white mb-1 uppercase tracking-tighter leading-none">Today's Schedule</h2>
                <p className="text-mist text-sm font-medium opacity-60">Synchronized with your clinical timeline.</p>
              </div>
               {allActiveItems.some(i => i.daysLeft <= 2) && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-400 text-[10px] font-black uppercase tracking-widest shadow-[0_0_20px_rgba(244,63,94,0.1)]">
                  <AlertTriangle className="w-3.5 h-3.5" /> Ending Soon
                </div>
              )}
            </div>
            
            <div className="grid md:grid-cols-2 gap-4 relative z-10">
              {allActiveItems.length > 0 ? allActiveItems.map((item, idx) => (
                <div key={idx} className="flex gap-5 p-6 rounded-[32px] bg-[#0A1118]/60 border border-white/5 cursor-pointer hover:bg-[#0A1118]/90 transition-all group relative overflow-hidden">
                  <div className="w-8 h-8 rounded-full border-2 border-white/10 flex items-center justify-center shrink-0 mt-0.5 transition-all group-hover:border-neon group-hover:shadow-[0_0_15px_rgba(82,255,157,0.4)] bg-ink/50"></div>
                  <div className="flex-1">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h4 className="font-black text-white text-xl group-hover:text-neon transition-colors leading-none mb-1.5 uppercase tracking-tight">{item.medicine}</h4>
                        <p className="text-[11px] text-mist font-bold uppercase tracking-widest opacity-70">{item.dose} • {item.timing}</p>
                      </div>
                       <div className="text-right">
                          <span className="text-[9px] font-black text-mist/30 uppercase tracking-[0.2em]">{item.frequency.replace(/_/g, ' ')}</span>
                       </div>
                    </div>
                    <div className="pt-4 border-t border-white/5 flex items-center justify-between text-[10px]">
                        <span className="text-mist/40 font-bold uppercase tracking-widest flex items-center gap-2">
                          <Clock className="w-3.5 h-3.5" /> Cycle Ends: {item.cycleEnd.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                        </span>
                        <span className="text-neon font-black uppercase tracking-[0.2em]">Active Track</span>
                    </div>
                  </div>
                </div>
              )) : (
                <div className="col-span-full py-24 flex flex-col items-center justify-center text-mist p-8 text-center text-sm border-dashed border border-white/5 rounded-[40px] bg-white/[0.01]">
                  <Pill className="w-16 h-16 mb-6 opacity-10" />
                  <p className="font-bold uppercase tracking-widest opacity-40">Clinical regimen complete or not yet started.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* View Treatment Progress Action Button */}
        <div className="flex justify-center mb-16">
           <button 
             onClick={() => setView('progress')}
             className="w-full max-w-sm flex items-center justify-center gap-4 bg-neon text-[#050B14] font-black py-5 rounded-[24px] shadow-[0_20px_50px_rgba(82,255,157,0.2)] hover:scale-[1.02] active:scale-[0.98] transition-all uppercase tracking-[0.25em] text-[11px] border border-neon/30 group"
           >
             <Activity className="w-5 h-5 group-hover:rotate-12 transition-transform" />
             View Treatment Progress
           </button>
        </div>

        {/* Full Regimen Table - Precision Layout */}
        <div className="medicine-table-card glass-card p-0 border border-white/5 overflow-hidden mb-12 shadow-2xl">
          <div className="p-8 border-b border-white/5 bg-white/[0.02]">
            <h2 className="text-xs font-black text-white uppercase tracking-[0.3em] flex items-center gap-3">
              <FileText className="w-4 h-4 text-sky" /> Full Regimen Details
            </h2>
          </div>
          
          <div className="desktop-regimen-table overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                 <tr className="bg-white/[0.03]">
                  <th className="py-5 px-8 text-[10px] font-black text-mist/40 uppercase tracking-[0.2em]">Clinical Source</th>
                  <th className="py-5 px-8 text-[10px] font-black text-mist/40 uppercase tracking-[0.2em]">Medication</th>
                  <th className="py-5 px-8 text-[10px] font-black text-mist/40 uppercase tracking-[0.2em]">Protocol</th>
                  <th className="py-5 px-8 text-[10px] font-black text-mist/40 uppercase tracking-[0.2em]">Time Left</th>
                  <th className="py-5 px-8 text-[10px] font-black text-mist/40 uppercase tracking-[0.2em]">Clinic Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {allActiveItems.length > 0 ? (
                  allActiveItems.map((item, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.01] transition-colors group">
                      <td className="py-6 px-8">
                         <p className="text-sm font-bold text-white/90 mb-1">{item.doctorName || 'Prescribing Lead'}</p>
                         <p className="text-[10px] text-mist/30 font-black uppercase tracking-widest">Verified MEIOSIS Node</p>
                      </td>
                      <td className="py-6 px-8">
                         <div className="flex items-center gap-3 mb-1">
                           <div className="w-2 h-2 rounded-full bg-neon shadow-[0_0_8px_#52FF9D]"></div>
                           <span className="text-sm font-black text-white uppercase tracking-tight">{item.medicine}</span>
                         </div>
                         <p className="text-[10px] text-mist/40 font-bold uppercase tracking-widest ml-5">{item.dose}</p>
                      </td>
                       <td className="py-6 px-8">
                        <span className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/5 text-[9px] text-white font-black uppercase tracking-widest">{item.frequency.replace(/_/g, ' ')}</span>
                      </td>
                      <td className="py-6 px-8">
                         <div className="flex items-center gap-3">
                           <div className={cn("w-2 h-2 rounded-full", item.daysLeft <= 2 ? "bg-rose-500 shadow-[0_0_10px_#F43F5E]" : "bg-sky-400 shadow-[0_0_10px_#38BDF8]")}></div>
                           <span className={cn("text-xs font-black uppercase tracking-tight", item.daysLeft <= 2 ? "text-rose-400" : "text-white")}>{item.daysLeft} Days</span>
                         </div>
                      </td>
                      <td className="py-6 px-8 text-[11px] text-mist/50 max-w-xs truncate font-medium">{item.reason || 'Symptomatic control'}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="py-24 px-8 text-[10px] font-black text-mist/20 text-center uppercase tracking-[0.3em]">No active medication tracks enqueued.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Past Medications Archive */}
        {allInactiveItems.length > 0 && (
          <div className="medicine-table-card glass-card p-0 border border-white/5 overflow-hidden opacity-40 hover:opacity-100 transition-opacity duration-500">
            <div className="p-8 border-b border-white/5 bg-white/[0.01]">
              <h2 className="text-xs font-black text-mist/50 uppercase tracking-[0.3em] flex items-center gap-3">
                <Clock className="w-4 h-4" /> Past Medications Archive
              </h2>
            </div>
            <div className="p-12 text-center text-mist/30 text-[10px] font-black uppercase tracking-[0.4em]">
               Archival records accessible via clinical timeline.
            </div>
          </div>
        )}
        
      </div>
    </div>
  );
}

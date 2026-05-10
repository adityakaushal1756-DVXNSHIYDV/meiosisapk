import { useState, useEffect } from 'react';
import type { PatientProfile } from '../types';
import { Prescription3Timeline } from '../components/Prescription3Timeline';
import type { Section } from '../components/RadialMenu';
import { ClipboardList } from 'lucide-react';

interface Prescriptions3PageProps {
  data: PatientProfile;
  onNavigate: (section: Section) => void;
}

export function Prescriptions3Page({ data, onNavigate }: Prescriptions3PageProps) {
  return (
    <div className="patient-page patient-prescriptions-page animate-[page-enter_0.4s_ease-out_forwards] w-full min-h-full flex flex-col relative bg-ink">
      <div className="flex-1 min-h-0 w-full h-full flex flex-col">
        {/* Header Section */}
        <div className="p-6 pb-2 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2.5 mb-1.5">
              <div className="w-8 h-8 rounded-xl bg-neon/10 border border-neon/20 flex items-center justify-center">
                <ClipboardList className="w-4 h-4 text-neon" />
              </div>
              <span className="text-[9px] font-bold text-neon uppercase tracking-[0.2em]">Vault v3.0</span>
            </div>
            <h1 className="text-3xl font-black text-white tracking-tighter uppercase">Clinical Timeline</h1>
            <p className="text-mist text-xs font-medium opacity-60">EMR, clinical notes, and physical evaluations.</p>
          </div>

          <div className="flex items-center gap-3 bg-white/5 border border-white/10 p-3 rounded-2xl backdrop-blur-xl">
             <div className="flex flex-col">
                <span className="text-[9px] font-bold text-mist/40 uppercase tracking-widest">Authenticated</span>
                <span className="text-xs font-bold text-white">{data.name}</span>
             </div>
             <div className="w-px h-6 bg-white/10 mx-1" />
             <div className="flex flex-col">
                <span className="text-[9px] font-bold text-mist/40 uppercase tracking-widest">Records</span>
                <span className="text-xs font-bold text-neon">{(data.prescriptions?.length || 0) + (data.hpNotes?.length || 0)}</span>
             </div>
          </div>
        </div>

        {/* Timeline Section */}
        <div className="flex-1 min-h-0 overflow-hidden mt-4">
          <Prescription3Timeline 
            data={data}
            darkMode={true}
          />
        </div>
      </div>
      
      <style dangerouslySetInnerHTML={{ __html: `
        .scroll-skin::-webkit-scrollbar {
          width: 6px;
        }
        .scroll-skin::-webkit-scrollbar-track {
          background: rgba(255, 255, 255, 0.02);
          border-radius: 10px;
        }
        .scroll-skin::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.1);
          border-radius: 10px;
        }
        .scroll-skin::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.2);
        }
      `}} />
    </div>
  );
}

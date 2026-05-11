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
        {/* Timeline Section */}
        <div className="flex-1 min-h-0 overflow-hidden">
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

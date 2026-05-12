import { useState, useEffect } from 'react';
import type { PatientProfile, Prescription } from '../types';
import { Prescription3Timeline } from '../components/Prescription3Timeline';
import type { Section } from '../components/RadialMenu';
import { ClipboardList } from 'lucide-react';

interface Prescriptions3PageProps {
  data: PatientProfile;
  onNavigate: (section: Section) => void;
  onSelectPrescription: (prescription: Prescription) => void;
}

export function Prescriptions3Page({ data, onNavigate, onSelectPrescription }: Prescriptions3PageProps) {
  return (
    <div className="patient-page patient-prescriptions-page animate-[page-enter_0.4s_ease-out_forwards] w-full relative bg-ink">
      <div className="w-full flex flex-col">
        {/* Timeline Section */}
        <div className="w-full">
          <Prescription3Timeline 
            data={data}
            darkMode={true}
            onSelectPrescription={onSelectPrescription}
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

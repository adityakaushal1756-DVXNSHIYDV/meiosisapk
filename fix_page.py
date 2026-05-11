import re

file_path = '/Users/sanjeetkumarsinha/Aadi personal(Dont delete)/MeiosisRenewed1-19cc717b5733e41e5cfe165f1b70e27a82425688/patient-frontend/src/pages/Prescriptions2Page.tsx'

with open(file_path, 'r') as f:
    content = f.read()

new_content = """import { useState, useEffect } from 'react';
import type { PatientProfile } from '../types';
import { ModernTimeline2 } from '../components/ModernTimeline2';
import type { Section } from '../components/RadialMenu';

interface PrescriptionsPageProps {
  data: PatientProfile;
  onNavigate: (section: Section) => void;
}

export function Prescriptions2Page({ data, onNavigate }: PrescriptionsPageProps) {
  const [isSmallDevice, setIsSmallDevice] = useState(window.innerWidth <= 1180);

  useEffect(() => {
    const handleResize = () => setIsSmallDevice(window.innerWidth <= 1180);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="patient-page patient-prescriptions-page animate-[page-enter_0.4s_ease-out_forwards] w-full min-h-full flex flex-col relative">
      <div className="flex-1 min-h-0 w-full h-full">
        <div className="h-full flex flex-col">
          <ModernTimeline2 
            patientId={data.meiosisId || data.id} 
            patient={data}
            darkMode={true}
            timelineTheme="dashboard-dark"
            accessLevel="full"
          />
        </div>
      </div>
    </div>
  );
}
"""

with open(file_path, 'w') as f:
    f.write(new_content)


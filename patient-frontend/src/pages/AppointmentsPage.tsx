import { Calendar, Hammer } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';

export function AppointmentsPage() {
  return (
    <div className="patient-page animate-[page-enter_0.4s_ease-out_forwards] w-full min-h-full flex flex-col relative pb-24">
      <PageHeader 
        title="Appointments"
        description="Manage clinical visits & video consultations."
      />
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <div className="relative mb-6">
          <Calendar className="w-24 h-24 text-neon opacity-50" />
          <Hammer className="w-12 h-12 text-rose-500 absolute -bottom-2 -right-2 drop-shadow-[0_0_15px_rgba(244,63,94,0.6)]" />
        </div>
        <h2 className="text-2xl font-bold text-white mb-2">Under Construction</h2>
        <p className="text-mist">We are currently redesigning the appointment system to support real-time doctor queuing and walk-in flows. Check back soon!</p>
      </div>
    </div>
  );
}

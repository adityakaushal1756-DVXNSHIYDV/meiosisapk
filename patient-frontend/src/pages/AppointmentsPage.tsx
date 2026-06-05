import { useState, useMemo } from 'react';
import { Calendar, Clock, Video, MapPin, CheckCircle2, XCircle, User } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import type { PatientProfile, Appointment } from '../types';
import { format, isFuture, parseISO } from 'date-fns';
import { motion } from 'framer-motion';

interface AppointmentsPageProps {
  data: PatientProfile;
}

type FilterTab = 'upcoming' | 'completed' | 'cancelled';

export function AppointmentsPage({ data }: AppointmentsPageProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('upcoming');

  const appointments = data?.appointments || [];

  const filteredAppointments = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return appointments.filter((apt) => {
      const aptDate = parseISO(apt.scheduledDate);
      aptDate.setHours(0, 0, 0, 0);
      const isPast = aptDate.getTime() < today.getTime();

      if (activeTab === 'upcoming') {
        return (apt.status === 'CONFIRMED' || apt.status === 'PENDING') && !isPast;
      }
      if (activeTab === 'completed') {
        return apt.status === 'COMPLETED' || ((apt.status === 'CONFIRMED' || apt.status === 'PENDING') && isPast);
      }
      if (activeTab === 'cancelled') {
        return apt.status === 'CANCELLED';
      }
      return false;
    }).sort((a, b) => {
      // Sort upcoming ascending (closest first), others descending (most recent first)
      const dateA = new Date(a.scheduledDate).getTime();
      const dateB = new Date(b.scheduledDate).getTime();
      return activeTab === 'upcoming' ? dateA - dateB : dateB - dateA;
    });
  }, [appointments, activeTab]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'CONFIRMED': return 'text-[#52ff9d] bg-[#52ff9d]/10 border-[#52ff9d]/20';
      case 'PENDING': return 'text-amber-400 bg-amber-400/10 border-amber-400/20';
      case 'COMPLETED': return 'text-sky bg-sky/10 border-sky/20';
      case 'CANCELLED': return 'text-rose-400 bg-rose-400/10 border-rose-400/20';
      default: return 'text-mist bg-mist/10 border-mist/20';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'CONFIRMED': return <CheckCircle2 className="w-4 h-4" />;
      case 'COMPLETED': return <CheckCircle2 className="w-4 h-4" />;
      case 'CANCELLED': return <XCircle className="w-4 h-4" />;
      default: return <Clock className="w-4 h-4" />;
    }
  };

  return (
    <div className="patient-page animate-[page-enter_0.4s_ease-out_forwards] w-full min-h-full flex flex-col relative pb-24">
      <PageHeader 
        title="Appointments"
        description="Manage clinical visits & video consultations."
      />

      <div className="patient-page-content mt-4">
        
        {/* Modern Tabs */}
        <div className="flex items-center justify-center gap-2 mb-8 bg-white/[0.02] p-1.5 rounded-full border border-white/5 w-fit mx-auto shadow-glass relative">
          {(['upcoming', 'completed', 'cancelled'] as FilterTab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`relative px-5 py-2 !rounded-full text-sm font-semibold tracking-wide transition-colors duration-300 capitalize outline-none ${
                activeTab === tab 
                  ? (activeTab === 'cancelled' ? 'text-white' : 'text-slate-950')
                  : 'text-mist hover:text-white hover:bg-white/5'
              }`}
            >
              {activeTab === tab && (
                <motion.div
                  layoutId="appointmentsTab"
                  className={`absolute inset-0 rounded-full border transition-colors duration-300 ${
                    activeTab === 'cancelled'
                      ? 'bg-rose-500 border-rose-500/30 shadow-[0_12px_30px_rgba(244,63,94,0.25)]'
                      : 'bg-[#52ff9d] border-[#52ff9d]/30 shadow-[0_12px_30px_rgba(82,255,157,0.18)]'
                  }`}
                  initial={false}
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative z-10">{tab}</span>
            </button>
          ))}
        </div>

        {/* List */}
        <div className="space-y-4">
          {filteredAppointments.length > 0 ? (
            filteredAppointments.map((apt: Appointment) => {
              const aptDate = parseISO(apt.scheduledDate);
              const isPast = !isFuture(aptDate) && activeTab === 'upcoming';
              
              return (
                <div 
                  key={apt.id} 
                  className="glass-card p-5 relative overflow-hidden group border border-wire/5 hover:border-wire/20 transition-all duration-300 hover:shadow-xl hover:-translate-y-1"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 relative z-10">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-3 mb-2">
                        {apt.status !== 'CONFIRMED' && apt.status !== 'COMPLETED' && (
                          <span className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wider border ${getStatusColor(apt.status)}`}>
                            {getStatusIcon(apt.status)}
                            {apt.status}
                          </span>
                        )}
                        <span className="flex items-center gap-1.5 text-mist text-xs font-medium bg-white/5 px-3 py-1 rounded-full border border-white/5">
                          {apt.mode === 'TELECONSULT' ? <Video className="w-3.5 h-3.5" /> : <MapPin className="w-3.5 h-3.5" />}
                          {apt.mode === 'TELECONSULT' ? 'Video Consult' : 'In-Person'}
                        </span>
                      </div>

                      <h3 className="text-xl font-bold text-white mb-1">{apt.doctor?.name}</h3>
                      
                      <div className="flex items-center gap-2 text-mist mb-4">
                        <span className="font-medium text-white/80">{apt.title}</span>
                        <span className="text-white/30">•</span>
                        <span>{apt.doctor?.specialty}</span>
                      </div>

                      <div className="bg-white/[0.02] border border-wire/10 rounded-2xl p-4 max-w-sm flex items-center gap-3">
                        <Calendar className="w-5 h-5 text-neon opacity-70" />
                        <div>
                           <span className="text-[10px] uppercase tracking-wider text-mist font-semibold block mb-0.5">Scheduled For</span>
                           <p className="text-white font-bold text-base tracking-wide">
                             {format(aptDate, 'MMM dd, yyyy')} &bull; {format(aptDate, 'hh:mm a')}
                           </p>
                        </div>
                      </div>
                    </div>
                    {/* Buttons removed */}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center glass-card border border-wire/5 border-dashed">
              <Calendar className="w-16 h-16 text-mist mb-4 opacity-30" />
              <p className="text-white font-semibold mb-1 text-lg">No {activeTab} appointments</p>
              <p className="text-mist text-sm max-w-sm">
                You don't have any appointments in this category right now.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

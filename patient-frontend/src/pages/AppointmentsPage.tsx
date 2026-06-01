import { useState, useMemo } from 'react';
import { Calendar, Clock, Video, MapPin, CheckCircle2, XCircle, ArrowRight, User } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import type { PatientProfile, Appointment } from '../types';
import { format, isFuture, parseISO } from 'date-fns';

interface AppointmentsPageProps {
  data: PatientProfile;
}

type FilterTab = 'upcoming' | 'completed' | 'cancelled';

export function AppointmentsPage({ data }: AppointmentsPageProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('upcoming');

  const appointments = data?.appointments || [];

  const filteredAppointments = useMemo(() => {
    return appointments.filter((apt) => {
      if (activeTab === 'upcoming') {
        return apt.status === 'CONFIRMED' || apt.status === 'PENDING';
      }
      if (activeTab === 'completed') {
        return apt.status === 'COMPLETED';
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
        <div className="flex items-center justify-center gap-2 mb-8 bg-white/[0.02] p-1.5 rounded-full border border-white/5 w-fit mx-auto shadow-glass">
          {(['upcoming', 'completed', 'cancelled'] as FilterTab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-5 py-2 rounded-full text-sm font-semibold tracking-wide transition-all duration-300 capitalize ${
                activeTab === tab 
                  ? 'bg-white/10 text-white shadow-md' 
                  : 'text-mist hover:text-white hover:bg-white/5'
              }`}
            >
              {tab}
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
                  {/* Subtle Background Glow */}
                  <div className="absolute top-0 right-0 p-8 pointer-events-none opacity-5 group-hover:opacity-10 transition-all duration-300">
                    {apt.mode === 'TELECONSULT' ? (
                      <Video className="w-24 h-24 text-sky" />
                    ) : (
                      <Calendar className="w-24 h-24 text-neon" />
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 relative z-10">
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-3 mb-2">
                        <span className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wider border ${getStatusColor(apt.status)}`}>
                          {getStatusIcon(apt.status)}
                          {apt.status}
                        </span>
                        <span className="flex items-center gap-1.5 text-mist text-xs font-medium bg-white/5 px-3 py-1 rounded-full border border-white/5">
                          {apt.mode === 'TELECONSULT' ? <Video className="w-3.5 h-3.5" /> : <MapPin className="w-3.5 h-3.5" />}
                          {apt.mode === 'TELECONSULT' ? 'Video Consult' : 'In-Person'}
                        </span>
                      </div>

                      <h3 className="text-xl font-bold text-white mb-1">{apt.title}</h3>
                      
                      <div className="flex items-center gap-2 text-mist mb-4">
                        <div className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center">
                          <User className="w-3.5 h-3.5" />
                        </div>
                        <span className="font-medium text-white/80">{apt.doctor?.name}</span>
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

                    <div className="flex sm:flex-col items-center justify-end gap-3 mt-2 sm:mt-0 pt-4 sm:pt-0 border-t border-wire/5 sm:border-0 shrink-0">
                      {activeTab === 'upcoming' && apt.status === 'CONFIRMED' && (
                        <button className="action-btn !py-2.5 w-full sm:w-auto min-w-[120px] text-sm flex items-center justify-center gap-2">
                          Join Queue <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                      <button className="ghost-btn !py-2.5 w-full sm:w-auto min-w-[120px] text-sm">
                        Details
                      </button>
                    </div>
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

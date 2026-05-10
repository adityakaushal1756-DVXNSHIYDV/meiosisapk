import { useEffect, useMemo, useState } from 'react';
import { Database, ArrowRight } from 'lucide-react';
import { Appointment } from '../../types/Appointment';
import { Patient } from '../../types/Patient';
import { QueueCard } from './QueueCard';
import { QueueSummary } from './QueueSummary';
import { QueueToolbar } from './QueueToolbar';
import { WalkInDialog } from './WalkInDialog';
import { generateTodaySlots } from '../../utils/slotGenerator';
import { DailySchedule } from '../Schedule/ScheduleDayEditor';

function parseAppointmentMinutes(value: string, baseMinutes: number = 0) {
  let minutes = 0;
  const match = value.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (match) {
    let hour = Number(match[1]) % 12;
    const min = Number(match[2]);
    const meridiem = match[3].toUpperCase();
    if (meridiem === 'PM') hour += 12;
    minutes = hour * 60 + min;
  } else {
    // Fallback for ISO strings or HH:mm format
    const date = new Date(value);
    if (!isNaN(date.getTime())) {
      minutes = date.getHours() * 60 + date.getMinutes();
    } else {
      const hhmm = value.match(/^(\d{2}):(\d{2})$/);
      if (hhmm) {
        minutes = Number(hhmm[1]) * 60 + Number(hhmm[2]);
      } else {
        return Number.MAX_SAFE_INTEGER;
      }
    }
  }

  // If the time is earlier than the clinic base (e.g. 1 AM vs 9 AM start), 
  // it belongs to the "next day" part of the same shift.
  if (baseMinutes > 0 && minutes < baseMinutes) {
    minutes += 1440;
  }
  return minutes;
}

function formatMinutes(totalMinutes: number) {
  const normalized = totalMinutes % 1440;
  const hour24 = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 || 12;
  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${suffix}`;
}

function buildQueueWindows(queue: Appointment[], queueBlockMinutes: number, slotDuration: number, scheduleDays: DailySchedule[] = []) {
  const windows = new Map<number, { label: string; appointments: Appointment[]; endMinutes: number }>();
  
  // 1. Identify the base start time for the clinic day (for relative sorting)
  let baseMinutes = 540; // Default 9:00 AM
  const todayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });
  const today = scheduleDays.find((d) => d.day === todayName);

  if (today && today.open) {
    const mStart = parseAppointmentMinutes(today.morningStart);
    const eStart = parseAppointmentMinutes(today.eveningStart);
    baseMinutes = Math.min(mStart, eStart);
  }

  // 2. Use the central generator to build the exact same blocks as the Settings preview
  const { blocks } = generateTodaySlots(scheduleDays, slotDuration, queueBlockMinutes);
  
  blocks.forEach(block => {
    windows.set(block.windowStart, {
      label: block.label,
      appointments: [],
      endMinutes: block.windowStart + block.windowMinutes
    });
  });

  // 3. Map appointments to blocks (and create dynamic blocks for outliers)
  const sortedQueue = [...queue].sort((a, b) => 
    parseAppointmentMinutes(a.appointmentTime, baseMinutes) - parseAppointmentMinutes(b.appointmentTime, baseMinutes)
  );
  
  sortedQueue.forEach((appointment) => {
    const minutes = parseAppointmentMinutes(appointment.appointmentTime, baseMinutes);
    
    // Find if it fits in an existing block
    let assignedKey: number | null = null;
    for (const [key, value] of windows.entries()) {
      if (minutes >= key && minutes < value.endMinutes) {
        assignedKey = key;
        break;
      }
    }

    if (assignedKey !== null) {
      windows.get(assignedKey)?.appointments.push(appointment);
    } else {
      // Create a dynamic block for this outlier
      const relativeMinutes = minutes - baseMinutes;
      const blockStart = baseMinutes + Math.floor(relativeMinutes / queueBlockMinutes) * queueBlockMinutes;
      const blockEnd = blockStart + queueBlockMinutes;
      
      if (!windows.has(blockStart)) {
        windows.set(blockStart, {
          label: `${formatMinutes(blockStart)} - ${formatMinutes(blockEnd)}`,
          appointments: [],
          endMinutes: blockEnd
        });
      }
      windows.get(blockStart)?.appointments.push(appointment);
    }
  });

  // 4. Convert to array and sort by absolute time
  return Array.from(windows.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([key, value], index) => ({
      id: `queue-window-${key}`,
      title: `Queue Block ${index + 1}`,
      label: value.label,
      appointments: value.appointments,
      startTimeMinutes: key
    }));
}

interface QueuePanelProps {
  queue: Appointment[];
  patients: Patient[];
  activeAppointmentId: string | null;
  /** Minutes per queue block window (from Settings slider) */
  queueBlockMinutes: number;
  /** Minutes per appointment slot (for display info) */
  slotDuration: number;
  /** Full schedule to generate blocks matching Settings preview */
  scheduleDays?: DailySchedule[];
  onSelect: (appointmentId: string) => void;
  onStart: (appointmentId: string) => void;
  onEnd: (appointmentId: string) => void;
  onSkip: (appointmentId: string) => void;
  onNoShow: (appointmentId: string) => void;
  onAddWalkIn: (meiosisId: string, visitReason?: string) => Promise<string | null>;
  onRefresh: () => void;
  isSyncing?: boolean;
  onViewRecords?: (patientId: string) => void;
  followUpStack?: Array<{ patientId: string; name: string; meiosisId: string; timestamp: number }>;
  onClearFollowUp?: (patientId: string) => void;
}

export function QueuePanel(props: QueuePanelProps) {
  const { queue, patients, activeAppointmentId, queueBlockMinutes, slotDuration, scheduleDays = [], onSelect, onStart, onEnd, onSkip, onNoShow, onAddWalkIn, onRefresh, isSyncing, onViewRecords, followUpStack = [], onClearFollowUp } = props;
  const waiting = queue.filter((item) => item.status === 'WAITING').length;
  const inSession = queue.filter((item) => item.status === 'IN_SESSION' || item.status === 'PAUSED').length;
  const completed = queue.filter((item) => item.status === 'COMPLETED').length;
  const late = queue.filter((item) => item.status === 'LATE').length;
  const queueWindows = useMemo(() => buildQueueWindows(queue, queueBlockMinutes, slotDuration, scheduleDays), [queue, queueBlockMinutes, slotDuration, scheduleDays]);
  const patientMap = useMemo(() => new Map(patients.map((patient) => [patient.id, patient])), [patients]);
  const [activeWindowId, setActiveWindowId] = useState<string | null>(queueWindows[0]?.id ?? null);

  useEffect(() => {
    if (!queueWindows.length) {
      setActiveWindowId(null);
      return;
    }

    if (!activeWindowId || !queueWindows.some((window) => window.id === activeWindowId)) {
      setActiveWindowId(queueWindows[0].id);
    }
  }, [queueWindows, activeWindowId]);

  const activeWindow = queueWindows.find((window) => window.id === activeWindowId) ?? queueWindows[0] ?? null;
  const [walkInOpen, setWalkInOpen] = useState(false);

  return (
    <>
    <div className="flex gap-6 h-full overflow-hidden">
      <section className="flex-1 flex min-h-0 flex-col p-4 md:p-6 overflow-hidden rounded-[24px] bg-[#011424]/85 backdrop-blur-md border border-white/5 shadow-2xl queue-shell">
        <QueueToolbar 
          waitingCount={waiting + late} 
          completedCount={completed} 
          queueWindowCount={queueWindows.length} 
          onAddWalkIn={() => setWalkInOpen(true)} 
          onRefresh={onRefresh}
          isSyncing={isSyncing}
        />
        <QueueSummary waiting={waiting} inSession={inSession} completed={completed} late={late} />

        <div className="queue-workspace mt-5 flex min-h-0 flex-1 flex-col rounded-[32px] border border-white/5 bg-slate-950/45 p-3 shadow-inner">
          <div className="rounded-[24px] border border-wire/8 bg-slate-950/28 p-3">
            <div className="queue-window-strip flex gap-2 overflow-x-auto pb-1">
              {queueWindows.map((window) => (
                <button
                  key={window.id}
                  type="button"
                  onClick={() => setActiveWindowId(window.id)}
                  className={[
                    'queue-window-pill min-w-[168px] rounded-2xl border px-4 py-2 text-left text-sm transition-[transform,background-color,border-color,box-shadow] duration-200 ease-out',
                    activeWindowId === window.id
                      ? 'border-neon/30 bg-neonSoft text-white shadow-[0_12px_30px_rgba(82,255,157,0.08)]'
                      : 'border-wire/10 bg-white/[0.02] text-white/80 hover:border-wire/20 hover:bg-white/[0.035]'
                  ].join(' ')}
                >
                  <div className="font-semibold">{window.title}</div>
                  <div className="mt-1 text-xs text-mist">{window.label}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="queue-scroll scroll-skin mt-3 min-h-[360px] flex-1 overflow-auto pr-1">
            {activeWindow ? (
              <div key={activeWindow.id} className="rounded-[26px] border border-wire/8 bg-slate-950/22 p-3">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div>
                    <h3 className="text-sm font-semibold uppercase tracking-[0.22em] text-neon/80">{activeWindow.title}</h3>
                    <p className="text-sm text-mist">{activeWindow.label}</p>
                  </div>
                  <span className="chip border-wire/10 bg-slate-950/30 text-white/75">{activeWindow.appointments.length} patients</span>
                </div>

                <div key={activeWindow.id} className="queue-card-stack space-y-3">
                  {activeWindow.appointments.map((appointment, index) => (
                    <div
                      key={appointment.id}
                      className="queue-wave-item"
                      style={{ animationDelay: `${index * 55}ms` }}
                    >
                      <QueueCard
                        appointment={appointment}
                        patient={patientMap.get(appointment.patientId)}
                        active={activeAppointmentId === appointment.id}
                        queueLabel={`Queue ${index + 1}`}
                        queueWindowLabel={activeWindow.label}
                        onOpen={() => onSelect(appointment.id)}
                        onStart={() => onStart(appointment.id)}
                        onEnd={() => onEnd(appointment.id)}
                        onSkip={() => onSkip(appointment.id)}
                        onNoShow={() => onNoShow(appointment.id)}
                        onViewRecords={onViewRecords}
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[280px] items-center justify-center rounded-[26px] border border-dashed border-wire/10 bg-white/[0.02] p-6 text-center">
                <div>
                  <p className="text-lg font-semibold text-white">No appointments in queue</p>
                  <p className="mt-2 text-sm text-mist">Add a walk-in or refresh the schedule to load the latest patient flow.</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Record Stack Column */}
      <aside className="w-80 flex flex-col gap-4 min-h-0">
        <section className="flex-1 flex flex-col p-5 rounded-[24px] bg-[#011424]/85 backdrop-blur-md border border-white/5 shadow-2xl overflow-hidden">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
              <Database size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Record Stack</h3>
              <p className="text-[10px] text-mist font-medium uppercase tracking-widest">Follow-up Queue</p>
            </div>
            {followUpStack.length > 0 && (
              <span className="ml-auto px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 text-[10px] font-bold border border-purple-500/30">
                {followUpStack.length}
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto scroll-skin pr-1 space-y-3">
            {followUpStack.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center p-6 opacity-40">
                <div className="w-12 h-12 rounded-full border-2 border-dashed border-mist/30 flex items-center justify-center mb-3">
                  <Database size={20} className="text-mist" />
                </div>
                <p className="text-xs font-medium text-mist">Stack is empty</p>
                <p className="text-[10px] text-mist/60 mt-1">Reception requests will appear here</p>
              </div>
            ) : (
              followUpStack.map((item, index) => (
                <button
                  key={`${item.patientId}-${item.timestamp}`}
                  onClick={() => {
                    onViewRecords?.(item.patientId);
                    onClearFollowUp?.(item.patientId);
                  }}
                  className="w-full group relative flex flex-col p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06] hover:bg-purple-500/[0.08] hover:border-purple-500/30 transition-all duration-300 text-left animate-slide-in-right"
                  style={{ animationDelay: `${index * 80}ms` }}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-bold text-white group-hover:text-purple-200 transition-colors">{item.name}</p>
                      <p className="text-[10px] font-mono text-mist mt-0.5">{item.meiosisId}</p>
                    </div>
                    <div className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-mist group-hover:text-purple-400 group-hover:border-purple-500/30 group-hover:bg-purple-500/10 transition-all">
                      <ArrowRight size={14} />
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded-md bg-white/5 text-[9px] font-bold text-mist/80 uppercase tracking-tighter">Follow-up</span>
                    <span className="text-[9px] text-mist/50 ml-auto">
                      {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  
                  {/* Progress Glow */}
                  <div className="absolute inset-0 rounded-2xl bg-gradient-to-r from-purple-500/0 via-purple-500/0 to-purple-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              ))
            )}
          </div>
        </section>
      </aside>
    </div>
    <WalkInDialog
      open={walkInOpen}
      onClose={() => setWalkInOpen(false)}
      onAddWalkIn={onAddWalkIn}
    />
    </>
  );
}

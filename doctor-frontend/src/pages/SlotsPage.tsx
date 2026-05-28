import { useState, useEffect, useCallback } from 'react';
import {
  CalendarClock, Loader2, CheckCircle2, AlertTriangle,
  RefreshCw, Calendar, ChevronDown, ChevronUp,
  ClipboardList, Activity, Clock,
} from 'lucide-react';
import { apiUrl, getAuthHeader } from '../lib/api';
import { CURRENT_DOCTOR } from '../config/doctorProfile';

interface Slot {
  id:          string;
  slotKey:     string;
  startAt:     string;
  endAt:       string;
  slotDuration: number;
  status:      'AVAILABLE' | 'BOOKED' | 'CANCELLED';
  appointments?: { id: string; patientId: string; patient?: { name: string } }[];
}

interface GenerationLog {
  id:           string;
  rangeStart:   string;
  rangeEnd:     string;
  slotsCreated: number;
  slotsSkipped: number;
  triggeredBy:  string;
  createdAt:    string;
}

interface SlotsData {
  slots:          Slot[];
  lastGeneration: GenerationLog | null;
}

const STATUS_STYLES: Record<string, string> = {
  AVAILABLE:  'bg-neon/10 border-neon/20 text-neon',
  BOOKED:     'bg-amber-400/10 border-amber-400/20 text-amber-300',
  CANCELLED:  'bg-red-500/10 border-red-500/20 text-red-400',
};

/**
 * Slot times are stored in UTC, matching exactly what the doctor configured
 * (e.g. "09:00" in the config → stored as 09:00 UTC → displayed as "09:00 AM").
 * We MUST use timeZone:'UTC' here to keep config ↔ display consistent.
 */
function formatSlotTime(dateStr: string) {
  return new Date(dateStr).toLocaleTimeString('en-US', {
    hour:   '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: 'UTC',
  });
}

/**
 * Date label for a UTC date key (YYYY-MM-DD).
 * We append T00:00:00Z so it's parsed as UTC midnight.
 */
function formatDayLabel(dateStr: string) {
  return new Date(dateStr + 'T00:00:00Z').toLocaleDateString('en-US', {
    weekday: 'long',
    month:   'short',
    day:     'numeric',
    timeZone: 'UTC',
  });
}

function formatLogDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-US', {
    year:  'numeric',
    month: 'short',
    day:   'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Group slots by their UTC date.
 * Slot startAt is UTC; slice to get YYYY-MM-DD in UTC.
 */
function groupSlotsByDate(slots: Slot[]): [string, Slot[]][] {
  const groups: Record<string, Slot[]> = {};
  for (const slot of slots) {
    // toISOString() is always UTC — the date key is correct
    const dateKey = new Date(slot.startAt).toISOString().slice(0, 10);
    if (!groups[dateKey]) groups[dateKey] = [];
    groups[dateKey].push(slot);
  }
  return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
}

/** Today and tomorrow in UTC. */
function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}
function tomorrowUTC() {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
}

// ────────────────────────────────────────────────────────────────────────────

function SlotCard({ slot, index, visible }: { slot: Slot; index: number; visible: boolean }) {
  const patient = slot.appointments?.[0]?.patient;

  return (
    <div
      className="flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-all"
      style={{
        borderColor: slot.status === 'AVAILABLE' ? 'rgba(82,255,157,0.12)'  :
                     slot.status === 'BOOKED'    ? 'rgba(251,191,36,0.15)'  :
                                                   'rgba(239,68,68,0.12)',
        background:  slot.status === 'AVAILABLE' ? 'rgba(82,255,157,0.03)'  :
                     slot.status === 'BOOKED'    ? 'rgba(251,191,36,0.05)'  :
                                                   'rgba(239,68,68,0.03)',
        opacity:         visible ? 1 : 0,
        transform:       visible ? 'translateY(0) scale(1)' : 'translateY(10px) scale(0.97)',
        transitionDuration:  '450ms',
        transitionTimingFunction: 'cubic-bezier(0.22,1,0.36,1)',
        transitionDelay: `${Math.min(index * 25, 700)}ms`,
      }}
    >
      {/* Time — displayed in UTC so it matches what the doctor configured */}
      <div className="text-center min-w-[64px] shrink-0">
        <div className="text-[11px] font-black text-white font-mono tracking-tight">
          {formatSlotTime(slot.startAt)}
        </div>
        <div className="text-[9px] text-mist/40 mt-0.5">
          → {formatSlotTime(slot.endAt)}
        </div>
      </div>

      {/* Duration badge */}
      <div className="px-2 py-0.5 rounded-lg bg-white/[0.04] border border-wire/8 text-[9px] text-mist font-mono shrink-0">
        {slot.slotDuration}m
      </div>

      {/* Patient name if booked */}
      {patient && (
        <div className="text-[10px] text-amber-200/80 truncate flex-1">{patient.name}</div>
      )}

      {/* Status badge */}
      <div className="ml-auto shrink-0">
        <span className={`px-2 py-0.5 rounded-lg border text-[9px] font-black uppercase tracking-wide ${STATUS_STYLES[slot.status] || ''}`}>
          {slot.status}
        </span>
      </div>

      {/* Canonical slot key (small, desktop only) */}
      <div className="hidden xl:block text-[8px] text-mist/15 font-mono max-w-[200px] truncate">
        {slot.slotKey}
      </div>
    </div>
  );
}

function SkeletonSlot() {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-wire/6 px-3 py-2.5 animate-pulse bg-white/[0.01]">
      <div className="w-16 h-8 rounded-lg bg-white/[0.04]" />
      <div className="w-8 h-5 rounded-lg bg-white/[0.03]" />
      <div className="ml-auto w-18 h-4 rounded-lg bg-white/[0.03]" />
    </div>
  );
}

function DayGroup({
  date,
  slots,
  visible,
  globalOffset,
}: {
  date:         string;
  slots:        Slot[];
  visible:      boolean;
  globalOffset: number;
}) {
  const [expanded, setExpanded] = useState(true);

  const available = slots.filter(s => s.status === 'AVAILABLE').length;
  const booked    = slots.filter(s => s.status === 'BOOKED').length;

  const today    = todayUTC();
  const tomorrow = tomorrowUTC();
  const label    = date === today    ? 'Today'
                 : date === tomorrow ? 'Tomorrow'
                 : formatDayLabel(date);

  return (
    <div
      className="rounded-2xl border border-wire/8 bg-white/[0.012] overflow-hidden"
      style={{
        opacity:             visible ? 1 : 0,
        transform:           visible ? 'translateY(0)' : 'translateY(18px)',
        transitionDuration:  '600ms',
        transitionTimingFunction: 'cubic-bezier(0.22,1,0.36,1)',
        transitionDelay:     `${Math.min(globalOffset * 70, 500)}ms`,
      }}
    >
      {/* Day header */}
      <button
        type="button"
        onClick={() => setExpanded(v => !v)}
        className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-white/[0.015] transition-colors"
      >
        <div className="flex items-center gap-3">
          <Calendar className="w-4 h-4 text-mist/40 shrink-0" />
          <div className="text-left">
            <div className="text-sm font-bold text-white">{label}</div>
            <div className="text-[10px] text-mist/40 mt-0.5 font-mono">{date}</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-lg bg-neon/8 border border-neon/12 text-neon text-[10px] font-bold">
            {available} free
          </span>
          {booked > 0 && (
            <span className="px-2 py-0.5 rounded-lg bg-amber-400/8 border border-amber-400/12 text-amber-300 text-[10px] font-bold">
              {booked} booked
            </span>
          )}
          <span className="px-2 py-0.5 rounded-lg bg-white/[0.03] border border-wire/8 text-mist text-[10px] font-mono">
            {slots.length} total
          </span>
          {expanded
            ? <ChevronUp  className="w-4 h-4 text-mist/30 ml-1" />
            : <ChevronDown className="w-4 h-4 text-mist/30 ml-1" />
          }
        </div>
      </button>

      {/* Slot list */}
      {expanded && (
        <div className="px-4 pb-4 space-y-1.5">
          {slots.map((slot, idx) => (
            <SlotCard key={slot.id} slot={slot} index={idx} visible={visible} />
          ))}
        </div>
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────

export function SlotsPage() {
  const doctorId = CURRENT_DOCTOR.id;

  const [data, setData]           = useState<SlotsData | null>(null);
  const [logs, setLogs]           = useState<GenerationLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [animVisible, setAnimVisible] = useState(false);
  const [showLogs, setShowLogs]   = useState(false);
  const [toast, setToast]         = useState<{ ok: boolean; msg: string } | null>(null);

  const showToast = (ok: boolean, msg: string) => {
    setToast({ ok, msg });
    setTimeout(() => setToast(null), 5000);
  };

  const loadSlots = useCallback(async (silent = false) => {
    if (!silent) { setAnimVisible(false); setIsLoading(true); }
    try {
      const [slotsRes, logsRes] = await Promise.all([
        fetch(apiUrl(`/slots/${doctorId}`), { headers: getAuthHeader() }),
        fetch(apiUrl(`/slots/logs/${doctorId}?limit=30`), { headers: getAuthHeader() }),
      ]);

      if (slotsRes.ok) setData(await slotsRes.json());
      if (logsRes.ok)  setLogs(await logsRes.json());
    } catch (err) {
      console.error('[SlotsPage] Failed to load:', err);
    } finally {
      setIsLoading(false);
      setTimeout(() => setAnimVisible(true), 60);
    }
  }, [doctorId]);

  useEffect(() => { loadSlots(); }, [loadSlots]);

  // ── Listen for a custom event from ClinicScheduleSettings after generation ──
  useEffect(() => {
    const handler = () => loadSlots(true);
    window.addEventListener('meiosis:slots-generated', handler);
    return () => window.removeEventListener('meiosis:slots-generated', handler);
  }, [loadSlots]);

  const groupedSlots   = data ? groupSlotsByDate(data.slots) : [];
  const lastGen        = data?.lastGeneration || logs[0] || null;
  const totalSlots     = data?.slots.length ?? 0;
  const availableCount = data?.slots.filter(s => s.status === 'AVAILABLE').length ?? 0;
  const bookedCount    = data?.slots.filter(s => s.status === 'BOOKED').length ?? 0;

  return (
    <div className="h-full flex flex-col gap-5 overflow-auto scroll-skin pb-6">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-neon" />
            Appointment Slots
          </h2>
          <p className="text-xs text-mist mt-0.5">
            Next 7 days · Auto-generated from your clinic schedule
          </p>
        </div>

        {/* Refresh only — generation is in Settings */}
        <button
          type="button"
          onClick={() => loadSlots()}
          disabled={isLoading}
          title="Refresh slots"
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-wire/10 bg-white/[0.02] text-mist hover:text-white hover:border-wire/20 transition-all disabled:opacity-40"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* ── Toast ──────────────────────────────────────────────────────── */}
      {toast && (
        <div className={`flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold border ${
          toast.ok ? 'bg-neon/10 border-neon/20 text-neon' : 'bg-red-500/10 border-red-500/20 text-red-300'
        }`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {toast.msg}
        </div>
      )}

      {/* ── Stats Row ──────────────────────────────────────────────────── */}
      {!isLoading && data && (
        <div
          className="grid grid-cols-3 gap-3 transition-all duration-500"
          style={{ opacity: animVisible ? 1 : 0, transform: animVisible ? 'none' : 'translateY(8px)' }}
        >
          <div className="rounded-2xl border border-wire/10 bg-white/[0.02] p-4 text-center">
            <div className="text-2xl font-black text-white font-mono">{totalSlots}</div>
            <div className="text-[10px] text-mist mt-1 uppercase tracking-wider">Total Slots</div>
          </div>
          <div className="rounded-2xl border border-neon/12 bg-neon/[0.02] p-4 text-center">
            <div className="text-2xl font-black text-neon font-mono">{availableCount}</div>
            <div className="text-[10px] text-neon/50 mt-1 uppercase tracking-wider">Available</div>
          </div>
          <div className="rounded-2xl border border-amber-400/12 bg-amber-400/[0.02] p-4 text-center">
            <div className="text-2xl font-black text-amber-300 font-mono">{bookedCount}</div>
            <div className="text-[10px] text-amber-400/50 mt-1 uppercase tracking-wider">Booked</div>
          </div>
        </div>
      )}

      {/* ── Last Generation Info ────────────────────────────────────────── */}
      {lastGen && !isLoading && (
        <div
          className="flex items-center gap-3 rounded-xl border border-wire/8 bg-white/[0.01] px-4 py-3 transition-all duration-500"
          style={{ opacity: animVisible ? 1 : 0 }}
        >
          <Activity className="w-3.5 h-3.5 text-mist/30 shrink-0" />
          <div className="text-[11px] text-mist/60 flex-1">
            Last run{' '}
            <span className="text-white/80 font-semibold">{new Date(lastGen.createdAt).toLocaleString()}</span>
            {' · '}
            <span className="text-neon font-semibold">{lastGen.slotsCreated}</span> created
            {' · '}
            <span className={`font-semibold ${lastGen.triggeredBy === 'MANUAL' ? 'text-neon' : 'text-sky'}`}>
              {lastGen.triggeredBy}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[9px] text-mist/30 font-mono shrink-0">
            <Clock className="w-3 h-3" />
            All times in clinic time (UTC)
          </div>
        </div>
      )}

      {/* ── Slot Groups ────────────────────────────────────────────────── */}
      {isLoading ? (
        <div className="space-y-4">
          {[0, 1, 2].map(i => (
            <div key={i} className="rounded-2xl border border-wire/8 bg-white/[0.01] p-4 space-y-2">
              <div className="flex items-center gap-3 mb-3">
                <div className="h-4 w-4 rounded-full bg-white/[0.04] animate-pulse" />
                <div className="h-4 w-28 rounded-lg bg-white/[0.04] animate-pulse" />
              </div>
              {[0, 1, 2, 3, 4].map(j => <SkeletonSlot key={j} />)}
            </div>
          ))}
        </div>
      ) : groupedSlots.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <CalendarClock className="w-14 h-14 text-mist/12 mb-5" />
          <p className="text-lg font-bold text-white/50">No slots generated yet</p>
          <p className="text-sm text-mist/30 mt-2 max-w-sm leading-relaxed">
            Go to <strong className="text-white/50">Settings → Clinic Slot Engine</strong> to configure your schedule and generate slots.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {groupedSlots.map(([date, slots], i) => (
            <DayGroup
              key={date}
              date={date}
              slots={slots}
              visible={animVisible}
              globalOffset={i}
            />
          ))}
        </div>
      )}

      {/* ── Audit Log ──────────────────────────────────────────────────── */}
      {logs.length > 0 && !isLoading && (
        <div className="rounded-2xl border border-wire/8 bg-white/[0.01] mt-2">
          <button
            type="button"
            onClick={() => setShowLogs(v => !v)}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-white/[0.015] transition-colors"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-white/70">
              <ClipboardList className="w-4 h-4 text-mist/40" />
              Generation Audit Log
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.03] border border-wire/8 text-[9px] text-mist font-mono">
                {logs.length} runs
              </span>
            </div>
            {showLogs
              ? <ChevronUp   className="w-4 h-4 text-mist/30" />
              : <ChevronDown className="w-4 h-4 text-mist/30" />
            }
          </button>

          {showLogs && (
            <div className="px-4 pb-4 overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="text-left text-mist/30 uppercase tracking-widest text-[9px]">
                    <th className="pb-3 pr-5 font-semibold">Run Date</th>
                    <th className="pb-3 pr-5 font-semibold">Range</th>
                    <th className="pb-3 pr-5 font-semibold">Created</th>
                    <th className="pb-3 pr-5 font-semibold">Skipped</th>
                    <th className="pb-3 font-semibold">Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-wire/5">
                  {logs.map(log => (
                    <tr key={log.id} className="hover:bg-white/[0.01] transition-colors">
                      <td className="py-2.5 pr-5 text-white/60 font-mono">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 pr-5 text-mist/40 font-mono text-[9px]">
                        {formatLogDate(log.rangeStart)} → {formatLogDate(log.rangeEnd)}
                      </td>
                      <td className="py-2.5 pr-5">
                        <span className="text-neon font-black">{log.slotsCreated}</span>
                      </td>
                      <td className="py-2.5 pr-5 text-mist/40">{log.slotsSkipped}</td>
                      <td className="py-2.5">
                        <span className={`px-2 py-0.5 rounded-lg border text-[9px] font-black uppercase ${
                          log.triggeredBy === 'MANUAL'
                            ? 'bg-neon/8 border-neon/15 text-neon'
                            : 'bg-sky/8 border-sky/15 text-sky'
                        }`}>
                          {log.triggeredBy}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import {
  CalendarClock, Zap, Loader2, CheckCircle2, AlertTriangle,
  RefreshCw, Calendar, Clock, ChevronDown, ChevronUp,
  ClipboardList, Sparkles, Activity,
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

function formatTime(dateStr: string) {
  return new Date(dateStr).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit', hour12: true,
  });
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-US', {
    weekday: 'long', month: 'short', day: 'numeric',
  });
}

function formatDateShort(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
  });
}

function groupSlotsByDate(slots: Slot[]): [string, Slot[]][] {
  const groups: Record<string, Slot[]> = {};
  for (const slot of slots) {
    const dateKey = new Date(slot.startAt).toISOString().slice(0, 10);
    if (!groups[dateKey]) groups[dateKey] = [];
    groups[dateKey].push(slot);
  }
  return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b));
}

function SlotCard({ slot, index, visible }: { slot: Slot; index: number; visible: boolean }) {
  const patient = slot.appointments?.[0]?.patient;
  return (
    <div
      className="flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-all duration-500"
      style={{
        borderColor: slot.status === 'AVAILABLE' ? 'rgba(82,255,157,0.12)' :
                     slot.status === 'BOOKED'    ? 'rgba(251,191,36,0.15)' :
                                                   'rgba(239,68,68,0.12)',
        background:  slot.status === 'AVAILABLE' ? 'rgba(82,255,157,0.03)' :
                     slot.status === 'BOOKED'    ? 'rgba(251,191,36,0.05)' :
                                                   'rgba(239,68,68,0.03)',
        opacity:        visible ? 1 : 0,
        transform:      visible ? 'translateY(0) scale(1)' : 'translateY(12px) scale(0.97)',
        transitionDelay: `${Math.min(index * 30, 800)}ms`,
      }}
    >
      {/* Time */}
      <div className="text-center min-w-[58px]">
        <div className="text-[11px] font-bold text-white font-mono">{formatTime(slot.startAt)}</div>
        <div className="text-[9px] text-mist/40">→ {formatTime(slot.endAt)}</div>
      </div>

      {/* Duration badge */}
      <div className="px-2 py-0.5 rounded-lg bg-white/[0.04] border border-wire/8 text-[9px] text-mist font-mono shrink-0">
        {slot.slotDuration}m
      </div>

      {/* Patient name if booked */}
      {patient && (
        <div className="text-[10px] text-amber-200/80 truncate flex-1">{patient.name}</div>
      )}

      <div className="ml-auto">
        <span className={`px-2 py-0.5 rounded-lg border text-[9px] font-black uppercase tracking-wide ${STATUS_STYLES[slot.status] || ''}`}>
          {slot.status}
        </span>
      </div>

      {/* Slot key — truncated */}
      <div className="hidden lg:block text-[8px] text-mist/20 font-mono max-w-[180px] truncate">
        {slot.slotKey}
      </div>
    </div>
  );
}

function SkeletonSlot() {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-wire/6 px-3 py-2.5 animate-pulse bg-white/[0.015]">
      <div className="w-14 h-7 rounded-lg bg-white/[0.04]" />
      <div className="w-8 h-5 rounded-lg bg-white/[0.03]" />
      <div className="ml-auto w-16 h-4 rounded-lg bg-white/[0.03]" />
    </div>
  );
}

function DayGroup({
  date,
  slots,
  visible,
  globalOffset,
}: {
  date: string;
  slots: Slot[];
  visible: boolean;
  globalOffset: number;
}) {
  const [expanded, setExpanded] = useState(true);
  const available = slots.filter(s => s.status === 'AVAILABLE').length;
  const booked    = slots.filter(s => s.status === 'BOOKED').length;

  const today     = new Date().toISOString().slice(0, 10);
  const tomorrow  = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const label = date === today ? 'Today' : date === tomorrow ? 'Tomorrow' : formatDate(date + 'T00:00:00Z');

  return (
    <div
      className="rounded-2xl border border-wire/8 bg-white/[0.015] overflow-hidden transition-all duration-700"
      style={{
        opacity:        visible ? 1 : 0,
        transform:      visible ? 'translateY(0)' : 'translateY(20px)',
        transitionDelay: `${Math.min(globalOffset * 80, 600)}ms`,
      }}
    >
      {/* Day header */}
      <button
        type="button"
        onClick={() => setExpanded(v => !v)}
        className="w-full flex items-center justify-between px-5 py-3 hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3">
          <Calendar className="w-4 h-4 text-mist/50 shrink-0" />
          <div className="text-left">
            <div className="text-sm font-bold text-white">{label}</div>
            <div className="text-[10px] text-mist/50 mt-0.5">{date}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-[10px]">
            <span className="px-2 py-0.5 rounded-lg bg-neon/10 border border-neon/15 text-neon font-bold">{available} free</span>
            {booked > 0 && (
              <span className="px-2 py-0.5 rounded-lg bg-amber-400/10 border border-amber-400/15 text-amber-300 font-bold">{booked} booked</span>
            )}
            <span className="px-2 py-0.5 rounded-lg bg-white/[0.04] border border-wire/10 text-mist font-mono">{slots.length} total</span>
          </div>
          {expanded ? <ChevronUp className="w-4 h-4 text-mist/40" /> : <ChevronDown className="w-4 h-4 text-mist/40" />}
        </div>
      </button>

      {/* Slots */}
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

export function SlotsPage() {
  const doctorId = CURRENT_DOCTOR.id;

  const [data, setData]               = useState<SlotsData | null>(null);
  const [logs, setLogs]               = useState<GenerationLog[]>([]);
  const [isLoading, setIsLoading]     = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [animVisible, setAnimVisible] = useState(false);
  const [toast, setToast]             = useState<{ ok: boolean; msg: string } | null>(null);
  const [showLogs, setShowLogs]       = useState(false);
  const [generatingProgress, setGeneratingProgress] = useState(0);

  const showToast = (ok: boolean, msg: string) => {
    setToast({ ok, msg });
    setTimeout(() => setToast(null), 5000);
  };

  const loadSlots = useCallback(async () => {
    setAnimVisible(false);
    setIsLoading(true);
    try {
      const [slotsRes, logsRes] = await Promise.all([
        fetch(apiUrl(`/slots/${doctorId}`), { headers: getAuthHeader() }),
        fetch(apiUrl(`/slots/logs/${doctorId}?limit=20`), { headers: getAuthHeader() }),
      ]);

      if (slotsRes.ok) {
        const d = await slotsRes.json();
        setData(d);
      }
      if (logsRes.ok) {
        setLogs(await logsRes.json());
      }
    } catch (err) {
      console.error('[SlotsPage] Failed to load slots:', err);
    } finally {
      setIsLoading(false);
      // Staggered reveal animation
      setTimeout(() => setAnimVisible(true), 80);
    }
  }, [doctorId]);

  useEffect(() => { loadSlots(); }, [loadSlots]);

  const handleGenerate = async () => {
    setIsGenerating(true);
    setGeneratingProgress(0);

    // Simulated progress animation while waiting for API
    const progressInterval = setInterval(() => {
      setGeneratingProgress(p => Math.min(p + Math.random() * 12, 88));
    }, 200);

    try {
      const res = await fetch(apiUrl(`/slots/generate/${doctorId}`), {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body:    JSON.stringify({ triggeredBy: 'MANUAL', lookaheadDays: 7 }),
      });
      clearInterval(progressInterval);
      setGeneratingProgress(100);

      if (!res.ok) throw new Error('Generation failed');
      const result = await res.json();
      showToast(true, `✓ ${result.slotsCreated} slots generated · ${result.slotsSkipped} protected.`);
      // Reload with animation
      await loadSlots();
    } catch (err: any) {
      clearInterval(progressInterval);
      showToast(false, err.message || 'Generation failed.');
    } finally {
      setTimeout(() => {
        setIsGenerating(false);
        setGeneratingProgress(0);
      }, 600);
    }
  };

  const groupedSlots = data ? groupSlotsByDate(data.slots) : [];
  const lastGen      = data?.lastGeneration || logs[0] || null;
  const totalSlots   = data?.slots.length ?? 0;
  const availableCount = data?.slots.filter(s => s.status === 'AVAILABLE').length ?? 0;
  const bookedCount    = data?.slots.filter(s => s.status === 'BOOKED').length ?? 0;

  return (
    <div className="h-full flex flex-col gap-5 overflow-auto scroll-skin">

      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-neon" />
            Appointment Slots
          </h2>
          <p className="text-xs text-mist mt-0.5">
            Showing the next 7 days · Auto-generated from your clinic schedule
          </p>
        </div>
        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-black bg-neon/10 border border-neon/25 text-neon hover:bg-neon/20 hover:shadow-[0_0_24px_rgba(82,255,157,0.2)] transition-all disabled:opacity-50 disabled:cursor-wait"
        >
          {isGenerating
            ? <Loader2 className="w-4 h-4 animate-spin" />
            : <Zap className="w-4 h-4" />
          }
          {isGenerating ? 'Generating…' : 'Regenerate Slots'}
        </button>
      </div>

      {/* ── Generation Progress Bar ─────────────────────────────────────── */}
      {isGenerating && (
        <div className="rounded-2xl border border-neon/20 bg-neon/5 px-5 py-4 space-y-2">
          <div className="flex items-center gap-2 text-sm text-neon font-semibold">
            <Sparkles className="w-4 h-4 animate-pulse" />
            Generating appointment slots for the next 7 days…
          </div>
          <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
            <div
              className="h-full rounded-full bg-neon transition-all duration-300 ease-out shadow-[0_0_8px_rgba(82,255,157,0.5)]"
              style={{ width: `${generatingProgress}%` }}
            />
          </div>
          <p className="text-[10px] text-neon/50">
            {generatingProgress < 90 ? 'Processing clinic schedule & breaks…' : 'Finalising and saving to database…'}
          </p>
        </div>
      )}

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
          <div className="rounded-2xl border border-wire/10 bg-white/[0.025] p-4 text-center">
            <div className="text-2xl font-black text-white font-mono">{totalSlots}</div>
            <div className="text-[10px] text-mist mt-1 uppercase tracking-wider">Total Slots</div>
          </div>
          <div className="rounded-2xl border border-neon/15 bg-neon/[0.025] p-4 text-center">
            <div className="text-2xl font-black text-neon font-mono">{availableCount}</div>
            <div className="text-[10px] text-neon/60 mt-1 uppercase tracking-wider">Available</div>
          </div>
          <div className="rounded-2xl border border-amber-400/15 bg-amber-400/[0.025] p-4 text-center">
            <div className="text-2xl font-black text-amber-300 font-mono">{bookedCount}</div>
            <div className="text-[10px] text-amber-400/60 mt-1 uppercase tracking-wider">Booked</div>
          </div>
        </div>
      )}

      {/* ── Last Generation Info ────────────────────────────────────────── */}
      {lastGen && !isLoading && (
        <div
          className="flex items-center gap-3 rounded-xl border border-wire/8 bg-white/[0.015] px-4 py-3 transition-all duration-500"
          style={{ opacity: animVisible ? 1 : 0 }}
        >
          <Activity className="w-4 h-4 text-mist/40 shrink-0" />
          <div className="text-[11px] text-mist/70 flex-1">
            Last generated{' '}
            <span className="text-white font-semibold">{lastGen.slotsCreated} slots</span>
            {' '}on{' '}
            <span className="text-white font-semibold">
              {new Date(lastGen.createdAt).toLocaleString()}
            </span>
            {' '}· Triggered by <span className={`font-semibold ${lastGen.triggeredBy === 'MANUAL' ? 'text-neon' : 'text-sky'}`}>{lastGen.triggeredBy}</span>
          </div>
          <button
            type="button"
            onClick={loadSlots}
            className="text-mist/30 hover:text-white transition-colors"
            title="Refresh"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── Slot Groups ────────────────────────────────────────────────── */}
      {isLoading ? (
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="rounded-2xl border border-wire/8 bg-white/[0.015] p-4 space-y-2">
              <div className="h-5 w-32 rounded-lg bg-white/[0.04] animate-pulse" />
              <div className="space-y-1.5">
                {[...Array(4)].map((_, j) => <SkeletonSlot key={j} />)}
              </div>
            </div>
          ))}
        </div>
      ) : groupedSlots.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-20 text-center">
          <CalendarClock className="w-12 h-12 text-mist/20 mb-4" />
          <p className="text-lg font-semibold text-white/60">No slots generated yet</p>
          <p className="text-sm text-mist/40 mt-2 max-w-xs">
            Configure your clinic schedule in Settings, then click "Regenerate Slots" to create your first batch.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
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
      {logs.length > 0 && (
        <div className="rounded-2xl border border-wire/8 bg-white/[0.01]">
          <button
            type="button"
            onClick={() => setShowLogs(v => !v)}
            className="w-full flex items-center justify-between px-5 py-4 hover:bg-white/[0.02] transition-colors"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <ClipboardList className="w-4 h-4 text-mist/50" />
              Generation Audit Log
              <span className="px-2 py-0.5 rounded-lg bg-white/[0.04] border border-wire/8 text-[9px] text-mist font-mono">{logs.length}</span>
            </div>
            {showLogs ? <ChevronUp className="w-4 h-4 text-mist/40" /> : <ChevronDown className="w-4 h-4 text-mist/40" />}
          </button>

          {showLogs && (
            <div className="px-4 pb-4 overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="text-left text-mist/40 uppercase tracking-widest text-[9px]">
                    <th className="pb-3 pr-4 font-semibold">Run Date</th>
                    <th className="pb-3 pr-4 font-semibold">Range</th>
                    <th className="pb-3 pr-4 font-semibold">Created</th>
                    <th className="pb-3 pr-4 font-semibold">Skipped</th>
                    <th className="pb-3 font-semibold">Triggered By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-wire/5">
                  {logs.map(log => (
                    <tr key={log.id} className="hover:bg-white/[0.015] transition-colors">
                      <td className="py-2 pr-4 text-white/70 font-mono">{new Date(log.createdAt).toLocaleDateString()}</td>
                      <td className="py-2 pr-4 text-mist/60 font-mono text-[9px]">
                        {new Date(log.rangeStart).toLocaleDateString()} → {new Date(log.rangeEnd).toLocaleDateString()}
                      </td>
                      <td className="py-2 pr-4">
                        <span className="text-neon font-bold">{log.slotsCreated}</span>
                      </td>
                      <td className="py-2 pr-4 text-mist/50">{log.slotsSkipped}</td>
                      <td className="py-2">
                        <span className={`px-2 py-0.5 rounded-lg border text-[9px] font-black uppercase ${
                          log.triggeredBy === 'MANUAL'
                            ? 'bg-neon/10 border-neon/20 text-neon'
                            : 'bg-sky/10 border-sky/20 text-sky'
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

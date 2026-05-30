import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  CalendarClock, CheckCircle2, AlertTriangle,
  RefreshCw, Activity, Clock, Sparkles, User, ChevronLeft, ChevronRight,
  Layers, ClipboardList, ChevronDown, ChevronUp, Ban, ShieldAlert, X,
} from 'lucide-react';
import { apiUrl, getAuthHeader } from '../lib/api';
import { CURRENT_DOCTOR } from '../config/doctorProfile';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Slot {
  id:           string;
  slotKey:      string;
  startAt:      string;
  endAt:        string;
  slotDuration: number;
  status:       'AVAILABLE' | 'BOOKED' | 'CANCELLED' | 'EXPIRED';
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
  autoAdvanced?:  boolean;
  lookaheadDays?: number;
}

type StatusFilter = 'ALL' | 'AVAILABLE' | 'BOOKED' | 'CANCELLED' | 'EXPIRED';

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmt12(dateStr: string) {
  return new Date(dateStr).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function groupSlotsByDate(slots: Slot[]): Map<string, Slot[]> {
  const map = new Map<string, Slot[]>();
  for (const slot of slots) {
    const m   = slot.slotKey?.match(/-(\d{4}-\d{2}-\d{2})-/);
    const key = m ? m[1] : new Date(slot.startAt).toLocaleDateString('en-CA');
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(slot);
  }
  return map;
}

function todayKey() { return new Date().toLocaleDateString('en-CA'); }

const STATUS_CFG = {
  AVAILABLE: { label: 'Available', dot: '#52ff9d',  bg: 'rgba(255,255,255,0.02)', border: 'rgba(255,255,255,0.07)', text: 'rgba(255,255,255,0.5)' },
  BOOKED:    { dot: '#fbbf24', bg: 'rgba(251,191,36,0.08)',   border: 'rgba(251,191,36,0.22)',   text: '#fcd34d'  },
  CANCELLED: { dot: '#ef4444', bg: 'rgba(239,68,68,0.06)',    border: 'rgba(239,68,68,0.15)',    text: '#f87171'  },
  EXPIRED:   { dot: '#71717a', bg: 'rgba(113,113,122,0.06)',  border: 'rgba(113,113,122,0.15)',  text: '#a1a1aa'  },
} as const;

// ── OTP Cancel Modal ──────────────────────────────────────────────────────────

function CancelDayModal({
  dateKey,
  dayLabel,
  availableCount,
  onConfirm,
  onClose,
}: {
  dateKey:        string;
  dayLabel:       string;
  availableCount: number;
  onConfirm:      (otp: string) => Promise<void>;
  onClose:        () => void;
}) {
  const [otp,      setOtp]      = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const inputRef               = useRef<HTMLInputElement>(null);

  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 80); }, []);

  const handleSubmit = async () => {
    if (otp.length !== 4) { setError('OTP must be 4 digits.'); return; }
    setLoading(true);
    setError('');
    try {
      await onConfirm(otp);
    } catch (e: any) {
      setError(e.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(2,8,18,0.72)', backdropFilter: 'blur(8px)' }}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm mx-4 rounded-3xl p-6 space-y-5"
        style={{
          background: 'linear-gradient(160deg, rgba(25,12,18,0.98) 0%, rgba(15,8,25,0.98) 100%)',
          border:     '1px solid rgba(239,68,68,0.25)',
          boxShadow:  '0 0 60px rgba(239,68,68,0.12), 0 24px 48px rgba(0,0,0,0.5)',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Close */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 w-7 h-7 rounded-xl flex items-center justify-center text-mist/40 hover:text-white hover:bg-white/[0.05] transition-all"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Icon */}
        <div className="flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
            style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.25)' }}
          >
            <ShieldAlert className="w-5 h-5 text-red-400" />
          </div>
          <div>
            <div className="text-sm font-black text-white">Cancel Day Slots</div>
            <div className="text-[10px] text-mist/50 mt-0.5">{dayLabel} · {dateKey}</div>
          </div>
        </div>

        {/* Warning */}
        <div
          className="rounded-xl p-3 space-y-1.5"
          style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.12)' }}
        >
          <div className="text-[11px] font-bold text-red-300 flex items-center gap-1.5">
            <Ban className="w-3.5 h-3.5" />
            Permanent & Irreversible
          </div>
          <p className="text-[10px] text-red-400/70 leading-relaxed">
            This will permanently cancel <strong className="text-red-300">{availableCount} available slot{availableCount !== 1 ? 's' : ''}</strong> for {dayLabel}.
            Cancelled slots <em>cannot be regenerated</em>, even when slots are re-generated for this period.
          </p>
        </div>

        {/* OTP Input */}
        <div className="space-y-2">
          <label className="text-[10px] font-bold text-mist/60 uppercase tracking-wider">
            Enter 4-digit Authorisation Code
          </label>
          <input
            ref={inputRef}
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={otp}
            onChange={e => { setOtp(e.target.value.replace(/\D/g, '').slice(0, 4)); setError(''); }}
            onKeyDown={e => { if (e.key === 'Enter') handleSubmit(); }}
            placeholder="● ● ● ●"
            className="w-full text-center text-2xl font-black font-mono tracking-[0.5em] rounded-xl border px-4 py-3 outline-none transition-all"
            style={{
              background:  'rgba(255,255,255,0.03)',
              border:      `1px solid ${error ? 'rgba(239,68,68,0.4)' : 'rgba(108,156,204,0.12)'}`,
              color:       '#ffffff',
              letterSpacing: '0.5em',
            }}
          />
          {error && (
            <p className="text-[10px] text-red-400 text-center font-semibold">{error}</p>
          )}
        </div>

        {/* Buttons */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl text-xs font-bold border border-wire/10 bg-white/[0.02] text-mist/60 hover:text-white transition-all"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading || otp.length !== 4}
            className="flex-1 py-2.5 rounded-xl text-xs font-black transition-all disabled:opacity-40"
            style={{
              background: 'linear-gradient(135deg, rgba(239,68,68,0.3) 0%, rgba(220,38,38,0.2) 100%)',
              border:     '1px solid rgba(239,68,68,0.35)',
              color:      '#fca5a5',
            }}
          >
            {loading ? 'Verifying…' : 'Cancel Slots'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Slot Pill ─────────────────────────────────────────────────────────────────

function SlotPill({ slot, idx, visible }: { slot: Slot; idx: number; visible: boolean }) {
  const cfg     = STATUS_CFG[slot.status];
  const patient = slot.appointments?.[0]?.patient;

  return (
    <div
      className="group relative flex flex-col gap-3 rounded-2xl cursor-default select-none transition-all duration-200 hover:scale-[1.02] hover:z-10"
      style={{
        background:  cfg.bg,
        border:      `1px solid ${cfg.border}`,
        padding:     '18px 16px 16px',
        opacity:     visible ? 1 : 0,
        transform:   visible ? 'translateY(0) scale(1)' : 'translateY(16px) scale(0.95)',
        transition:  `opacity 420ms cubic-bezier(.22,1,.36,1) ${Math.min(idx * 35, 700)}ms,
                      transform 420ms cubic-bezier(.22,1,.36,1) ${Math.min(idx * 35, 700)}ms`,
        boxShadow:   `inset 0 1px 0 rgba(255,255,255,0.05)`,
      }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLDivElement).style.boxShadow = `0 10px 30px ${cfg.dot}14, inset 0 1px 0 rgba(255,255,255,0.07)`;
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLDivElement).style.boxShadow = `inset 0 1px 0 rgba(255,255,255,0.05)`;
      }}
    >
      {/* Status dot */}
      <div className="flex items-start justify-between">
        <span
          className="inline-block w-2 h-2 rounded-full mt-1 shrink-0"
          style={{ background: cfg.dot, boxShadow: `0 0 7px ${cfg.dot}` }}
        />
        <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: cfg.text }}>
          {slot.status === 'AVAILABLE' ? 'Free' : slot.status.charAt(0) + slot.status.slice(1).toLowerCase()}
        </span>
      </div>

      {/* Time — big and prominent */}
      <div>
        <div className="text-xl font-black font-mono tracking-tight text-white leading-none">
          {fmt12(slot.startAt)}
        </div>
        <div className="text-sm text-white/35 font-mono mt-1">
          — {fmt12(slot.endAt)}
        </div>
      </div>

      {/* Duration */}
      <div
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl self-start"
        style={{ background: `${cfg.dot}12`, border: `1px solid ${cfg.dot}22` }}
      >
        <Clock className="w-3 h-3" style={{ color: cfg.dot }} />
        <span className="text-xs font-bold" style={{ color: cfg.dot }}>{slot.slotDuration} min</span>
      </div>

      {/* Patient name if booked */}
      {patient && (
        <div className="flex items-center gap-2 pt-1 border-t border-white/[0.05]">
          <User className="w-3.5 h-3.5 text-amber-300/70 shrink-0" />
          <span className="text-sm text-amber-200/80 font-semibold truncate">{patient.name}</span>
        </div>
      )}
    </div>
  );
}

function SkeletonPill() {
  return (
    <div className="flex flex-col gap-4 rounded-2xl animate-pulse border border-white/[0.04] bg-white/[0.015]" style={{ padding: '18px 16px 16px' }}>
      <div className="h-2 w-6 rounded-full bg-white/[0.05]" />
      <div className="space-y-2">
        <div className="h-6 w-28 rounded-lg bg-white/[0.06]" />
        <div className="h-4 w-20 rounded-lg bg-white/[0.03]" />
      </div>
      <div className="h-6 w-16 rounded-xl bg-white/[0.04]" />
    </div>
  );
}

// ── Day Tab ───────────────────────────────────────────────────────────────────

function DayTab({
  dateKey, slots, isActive, onClick, animIdx, visible,
}: {
  dateKey: string; slots: Slot[]; isActive: boolean;
  onClick: () => void; animIdx: number; visible: boolean;
}) {
  const today    = todayKey();
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA');
  const d        = new Date(dateKey + 'T00:00:00Z');
  const weekday  = dateKey === today ? 'Today' : dateKey === tomorrow ? 'Tmrw' : d.toLocaleDateString('en-US', { weekday: 'short' });
  const dayNum   = d.toLocaleDateString('en-US', { day: 'numeric' });
  const month    = d.toLocaleDateString('en-US', { month: 'short' });

  const available = slots.filter(s => s.status === 'AVAILABLE').length;
  const total     = slots.length;
  const cancelled = slots.every(s => s.status === 'CANCELLED');
  const fillPct   = total > 0 ? Math.round(((total - available) / total) * 100) : 0;

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative flex flex-col items-center gap-1 pt-4 pb-3 px-4 rounded-2xl transition-all duration-200 shrink-0 min-w-[88px]"
      style={{
        opacity:    visible ? 1 : 0,
        transform:  visible ? 'translateY(0)' : 'translateY(-10px)',
        transition: `opacity 300ms ease ${animIdx * 40}ms, transform 300ms cubic-bezier(.22,1,.36,1) ${animIdx * 40}ms`,
        background: isActive
          ? 'linear-gradient(160deg, rgba(82,255,157,0.14) 0%, rgba(82,255,157,0.05) 100%)'
          : cancelled ? 'rgba(239,68,68,0.05)' : 'rgba(255,255,255,0.025)',
        border: isActive
          ? '1px solid rgba(82,255,157,0.3)'
          : cancelled ? '1px solid rgba(239,68,68,0.15)' : '1px solid rgba(108,156,204,0.09)',
        boxShadow: isActive ? '0 0 24px rgba(82,255,157,0.1), inset 0 1px 0 rgba(255,255,255,0.07)' : 'none',
      }}
    >
      {/* Weekday */}
      <span className="text-[11px] font-bold uppercase tracking-wider"
        style={{ color: cancelled ? '#f87171' : isActive ? '#52ff9d' : 'rgba(140,161,180,0.65)' }}>
        {weekday}
      </span>
      {/* Day number — large */}
      <span className="text-2xl font-black font-mono leading-none"
        style={{ color: cancelled ? '#f87171' : isActive ? '#ffffff' : 'rgba(255,255,255,0.55)' }}>
        {dayNum}
      </span>
      {/* Month */}
      <span className="text-[10px] font-semibold"
        style={{ color: cancelled ? 'rgba(239,68,68,0.55)' : isActive ? 'rgba(82,255,157,0.65)' : 'rgba(140,161,180,0.4)' }}>
        {cancelled ? 'OFF' : month}
      </span>
      {/* Fill bar */}
      <div className="w-full h-1 rounded-full overflow-hidden mt-1.5" style={{ background: 'rgba(255,255,255,0.05)' }}>
        <div className="h-full rounded-full transition-all duration-500"
          style={{
            width: `${fillPct}%`,
            background: cancelled ? '#ef4444' : available === 0 ? '#71717a' : '#52ff9d',
          }}
        />
      </div>
      {/* Slot count */}
      <span className="text-[9px] font-mono font-semibold mt-0.5"
        style={{ color: cancelled ? 'rgba(239,68,68,0.5)' : isActive ? 'rgba(82,255,157,0.65)' : 'rgba(140,161,180,0.35)' }}>
        {cancelled ? '—' : `${available}/${total}`}
      </span>
      {/* Active dot */}
      {isActive && (
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full"
          style={{ background: '#52ff9d', boxShadow: '0 0 8px #52ff9d' }} />
      )}
    </button>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export function SlotsPage({ isActive }: { isActive?: boolean }) {
  const doctorId = CURRENT_DOCTOR.id;

  const [data,         setData]         = useState<SlotsData | null>(null);
  const [logs,         setLogs]         = useState<GenerationLog[]>([]);
  const [isLoading,    setIsLoading]    = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [animVisible,  setAnimVisible]  = useState(false);
  const [activeDate,   setActiveDate]   = useState<string | null>(null);
  const [filter,       setFilter]       = useState<StatusFilter>('ALL');
  const [showLogs,     setShowLogs]     = useState(false);
  const [toast,        setToast]        = useState<{ ok: boolean; msg: string; icon?: 'sparkle' } | null>(null);
  const [cancelModal,  setCancelModal]  = useState<{ dateKey: string; label: string; count: number } | null>(null);

  const toastTimer  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dayStripRef = useRef<HTMLDivElement>(null);

  const showToast = useCallback((ok: boolean, msg: string, icon?: 'sparkle') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ ok, msg, icon });
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);

  const loadSlots = useCallback(async (silent = false, showResult = false) => {
    if (!silent) { setAnimVisible(false); setIsLoading(true); }
    else setIsRefreshing(true);

    try {
      const [slotsRes, logsRes] = await Promise.all([
        fetch(apiUrl(`/slots/${doctorId}`), { headers: getAuthHeader() }),
        fetch(apiUrl(`/slots/logs/${doctorId}?limit=30`), { headers: getAuthHeader() }),
      ]);
      if (slotsRes.ok) {
        const json: SlotsData = await slotsRes.json();
        setData(json);
        if (json.autoAdvanced) showToast(true, '✦ Today\'s slots exhausted — auto-generated next available day.', 'sparkle');
        else if (showResult)   showToast(true, 'Slots refreshed.');
      } else if (showResult) showToast(false, 'Failed to load slots.');
      if (logsRes.ok) setLogs(await logsRes.json());
    } catch {
      if (showResult) showToast(false, 'Network error.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
      setTimeout(() => setAnimVisible(true), 60);
    }
  }, [doctorId, showToast]);

  useEffect(() => { loadSlots(false); }, [loadSlots]);

  useEffect(() => {
    if (isActive) {
      loadSlots(true);
    }
  }, [isActive, loadSlots]);

  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent;
      loadSlots(true).then(() => {
        if (ce.detail?.slotsCreated !== undefined)
          showToast(true, `✓ ${ce.detail.slotsCreated} slots generated for ${ce.detail.lookaheadDays ?? 7} days.`);
      });
    };
    const errHandler = (e: Event) => showToast(false, (e as CustomEvent).detail?.message || 'Generation failed.');
    window.addEventListener('meiosis:slots-generated', handler);
    window.addEventListener('meiosis:slots-generation-failed', errHandler);
    return () => {
      window.removeEventListener('meiosis:slots-generated', handler);
      window.removeEventListener('meiosis:slots-generation-failed', errHandler);
    };
  }, [loadSlots, showToast]);

  // Computed
  const grouped = useMemo<Map<string, Slot[]>>(() => data ? groupSlotsByDate(data.slots) : new Map(), [data]);
  const sortedDates = useMemo(() => [...grouped.keys()].sort(), [grouped]);

  useEffect(() => {
    if (sortedDates.length === 0) return;
    setActiveDate(prev => {
      if (prev && grouped.has(prev)) return prev;
      const today = todayKey();
      return sortedDates.includes(today) ? today : sortedDates[0];
    });
  }, [sortedDates, grouped]);

  const activeDayData: Slot[] = activeDate ? grouped.get(activeDate) ?? [] : [];
  const activeDateSlots  = filter === 'ALL' ? activeDayData : activeDayData.filter(s => s.status === filter);
  const activeAvail      = activeDayData.filter(s => s.status === 'AVAILABLE').length;
  const activeBooked     = activeDayData.filter(s => s.status === 'BOOKED').length;
  const activeExpired    = activeDayData.filter(s => s.status === 'EXPIRED').length;
  const activeCancelled  = activeDayData.filter(s => s.status === 'CANCELLED').length;
  const totalSlots       = data?.slots.length ?? 0;
  const totalAvail       = data?.slots.filter(s => s.status === 'AVAILABLE').length ?? 0;
  const totalBooked      = data?.slots.filter(s => s.status === 'BOOKED').length ?? 0;
  const lastGen          = data?.lastGeneration || logs[0] || null;
  const lookaheadDays    = data?.lookaheadDays ?? 7;

  const scrollStrip = (dir: 'left' | 'right') => {
    dayStripRef.current?.scrollBy({ left: dir === 'left' ? -200 : 200, behavior: 'smooth' });
  };

  // Format active date label
  const activeDayLabel = useMemo(() => {
    if (!activeDate) return '';
    const today    = todayKey();
    const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA');
    if (activeDate === today)    return 'Today';
    if (activeDate === tomorrow) return 'Tomorrow';
    return new Date(activeDate + 'T00:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  }, [activeDate]);

  const dayIsCancelled = activeDayData.length > 0 && activeDayData.every(s => s.status === 'CANCELLED');
  const canCancelDay   = activeDate && activeAvail > 0;

  // ── Cancel day handler ──────────────────────────────────────────────────
  const handleCancelDay = async (otp: string) => {
    if (!activeDate) return;
    const res = await fetch(apiUrl(`/slots/cancel-day/${doctorId}`), {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
      body:    JSON.stringify({ dateKey: activeDate, otp }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'Cancellation failed.');
    setCancelModal(null);
    showToast(true, `${json.cancelled} slot(s) permanently cancelled for ${activeDayLabel}.`);
    await loadSlots(true);
  };

  const filters = [
    { label: 'All',      value: 'ALL'       as StatusFilter, count: activeDayData.length },
    { label: 'Free',     value: 'AVAILABLE' as StatusFilter, count: activeAvail },
    { label: 'Booked',   value: 'BOOKED'    as StatusFilter, count: activeBooked },
    { label: 'Expired',  value: 'EXPIRED'   as StatusFilter, count: activeExpired },
    { label: 'Cancelled', value: 'CANCELLED' as StatusFilter, count: activeCancelled },
  ];

  return (
    <>
      {/* ── OTP Cancel Modal ──────────────────────────────────────────── */}
      {cancelModal && (
        <CancelDayModal
          dateKey={cancelModal.dateKey}
          dayLabel={cancelModal.label}
          availableCount={cancelModal.count}
          onConfirm={handleCancelDay}
          onClose={() => setCancelModal(null)}
        />
      )}

      <div className="h-full flex flex-col overflow-hidden">

        {/* ── Fixed Header ───────────────────────────────────────────── */}
        <div className="shrink-0 flex flex-col gap-4">

          {/* Title + global stats */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-[22px] flex items-center justify-center shrink-0"
                style={{ background: 'rgba(82,255,157,0.1)', border: '1px solid rgba(82,255,157,0.2)' }}>
                <CalendarClock className="w-7 h-7 text-neon animate-pulse" />
              </div>
              <div>
                <h2 className="text-3xl md:text-4xl font-black text-white leading-tight tracking-tight">Appointment Slots</h2>
                <p className="text-sm text-mist/50 mt-1">
                  Auto-generated · {lookaheadDays}-day window
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {!isLoading && data && (
                <div className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-xl border border-wire/8 bg-white/[0.02]">
                  <span className="text-sm font-black text-neon font-mono">{totalAvail}</span>
                  <span className="text-xs text-mist/50">free</span>
                  <span className="text-mist/20 mx-0.5">·</span>
                  <span className="text-sm font-black text-amber-300 font-mono">{totalBooked}</span>
                  <span className="text-xs text-mist/50">booked</span>
                  <span className="text-mist/20 mx-0.5">·</span>
                  <span className="text-sm font-black text-white/50 font-mono">{totalSlots}</span>
                  <span className="text-xs text-mist/50">total</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => loadSlots(true, true)}
                disabled={isLoading || isRefreshing}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border border-wire/10 bg-white/[0.02] text-mist hover:text-white hover:border-wire/20 transition-all disabled:opacity-40"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                {isRefreshing ? 'Syncing…' : 'Sync'}
              </button>
            </div>
          </div>

          {/* Toast */}
          <div
            className="overflow-hidden transition-all duration-300"
            style={{ maxHeight: toast ? '60px' : '0px', opacity: toast ? 1 : 0 }}
          >
            {toast && (
              <div className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                toast.ok ? 'bg-neon/8 border-neon/15 text-neon' : 'bg-red-500/8 border-red-500/15 text-red-300'
              }`}>
                {toast.ok
                  ? toast.icon === 'sparkle'
                    ? <Sparkles className="w-3.5 h-3.5 shrink-0" />
                    : <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                {toast.msg}
              </div>
            )}
          </div>

          {/* ── Day Strip ────────────────────────────────────────────── */}
          {!isLoading && sortedDates.length > 0 && (
            <div className="relative">
              <div className="absolute left-0 top-0 bottom-0 w-10 z-10 pointer-events-none"
                style={{ background: 'linear-gradient(to right, var(--doctor-bg-start), transparent)' }} />
              <div className="absolute right-0 top-0 bottom-0 w-10 z-10 pointer-events-none"
                style={{ background: 'linear-gradient(to left, var(--doctor-bg-start), transparent)' }} />

              <div className="flex items-center gap-2">
                <button type="button" onClick={() => scrollStrip('left')}
                  className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center border border-wire/8 bg-white/[0.02] text-mist/50 hover:text-white hover:border-wire/20 transition-all">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div ref={dayStripRef} className="flex gap-2.5 overflow-x-auto flex-1 no-scrollbar py-1.5"
                  style={{ scrollSnapType: 'x mandatory' }}>
                  {sortedDates.map((dk, i) => (
                    <DayTab
                      key={dk} dateKey={dk} slots={grouped.get(dk) ?? []}
                      isActive={dk === activeDate}
                      onClick={() => { setActiveDate(dk); setFilter('ALL'); }}
                      animIdx={i} visible={animVisible}
                    />
                  ))}
                </div>
                <button type="button" onClick={() => scrollStrip('right')}
                  className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center border border-wire/8 bg-white/[0.02] text-mist/50 hover:text-white hover:border-wire/20 transition-all">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* ── Active Day Header + Filters + Cancel Day ──────────────── */}
          {!isLoading && activeDate && (
            <div
              className="flex items-center justify-between gap-3 flex-wrap"
              style={{
                opacity:    animVisible ? 1 : 0,
                transform:  animVisible ? 'none' : 'translateY(6px)',
                transition: 'opacity 300ms ease 150ms, transform 300ms ease 150ms',
              }}
            >
              {/* Filter chips */}
              <div className="flex items-center gap-2 flex-wrap">
                {filters.filter(f => f.count > 0 || f.value === 'ALL').map(f => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setFilter(f.value)}
                    className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all duration-200"
                    style={
                      filter === f.value
                        ? {
                            background: f.value === 'ALL'       ? 'rgba(255,255,255,0.08)' :
                                        f.value === 'AVAILABLE' ? 'rgba(82,255,157,0.12)' :
                                        f.value === 'BOOKED'    ? 'rgba(251,191,36,0.12)' :
                                        f.value === 'CANCELLED' ? 'rgba(239,68,68,0.1)'   :
                                                                  'rgba(113,113,122,0.12)',
                            border: `1px solid ${
                              f.value === 'ALL'       ? 'rgba(255,255,255,0.12)'  :
                              f.value === 'AVAILABLE' ? 'rgba(82,255,157,0.28)'   :
                              f.value === 'BOOKED'    ? 'rgba(251,191,36,0.3)'    :
                              f.value === 'CANCELLED' ? 'rgba(239,68,68,0.25)'    :
                                                        'rgba(113,113,122,0.25)'
                            }`,
                            color: f.value === 'ALL'       ? '#fff'    :
                                   f.value === 'AVAILABLE' ? '#52ff9d' :
                                   f.value === 'BOOKED'    ? '#fcd34d' :
                                   f.value === 'CANCELLED' ? '#f87171' :
                                                              '#a1a1aa',
                          }
                        : {
                            background: 'rgba(255,255,255,0.02)',
                            border:     '1px solid rgba(108,156,204,0.07)',
                            color:      'rgba(140,161,180,0.55)',
                          }
                    }
                  >
                    {f.label}
                    <span className="font-mono text-[9px] opacity-70">{f.count}</span>
                  </button>
                ))}
              </div>

              {/* Right side: slot count + Cancel Day */}
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5 text-xs text-mist/40 font-mono">
                  <Layers className="w-3.5 h-3.5" />
                  {activeDayData.length} slots
                </div>

                {dayIsCancelled ? (
                  <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold"
                    style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)', color: '#f87171' }}>
                    <Ban className="w-3.5 h-3.5" /> Day Off
                  </span>
                ) : canCancelDay && (
                  <button
                    type="button"
                    onClick={() => activeDate && setCancelModal({
                      dateKey: activeDate,
                      label:   activeDayLabel,
                      count:   activeAvail,
                    })}
                    className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all hover:scale-[1.02] active:scale-[0.98]"
                    style={{
                      background: 'rgba(239,68,68,0.07)',
                      border:     '1px solid rgba(239,68,68,0.2)',
                      color:      '#f87171',
                    }}
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Cancel Day
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Divider */}
          {!isLoading && <div className="h-px" style={{ background: 'rgba(108,156,204,0.07)' }} />}
        </div>

        {/* ── Scrollable Slot Grid ──────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto no-scrollbar pt-3 pb-4">

          {isLoading ? (
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))' }}>
              {Array.from({ length: 12 }).map((_, i) => <SkeletonPill key={i} />)}
            </div>
          ) : sortedDates.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full py-16 text-center">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-4"
                style={{ background: 'rgba(82,255,157,0.05)', border: '1px solid rgba(82,255,157,0.08)' }}>
                <CalendarClock className="w-8 h-8 text-neon/20" />
              </div>
              <p className="text-sm font-bold text-white/40 mb-1">No slots generated yet</p>
              <p className="text-[11px] text-mist/25 max-w-xs leading-relaxed">
                Go to <span className="text-white/35 font-semibold">Settings → Clinic Slot Engine</span> to configure and generate your schedule.
              </p>
            </div>
          ) : dayIsCancelled ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
                style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)' }}>
                <Ban className="w-7 h-7 text-red-400/50" />
              </div>
              <p className="text-sm font-bold text-red-400/60 mb-1">Day Cancelled</p>
              <p className="text-[11px] text-red-400/30 max-w-xs leading-relaxed">
                All slots for {activeDayLabel} have been permanently cancelled and cannot be restored.
              </p>
            </div>
          ) : activeDateSlots.length === 0 && filter !== 'ALL' ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <p className="text-sm text-mist/30">No {filter.toLowerCase()} slots on this day.</p>
              <button type="button" onClick={() => setFilter('ALL')}
                className="mt-3 text-xs text-neon/60 hover:text-neon underline underline-offset-2 transition-colors">
                Show all
              </button>
            </div>
          ) : (
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', maxWidth: '100%' }}>
              {activeDateSlots.map((slot, idx) => (
                <SlotPill key={slot.id} slot={slot} idx={idx} visible={animVisible} />
              ))}
            </div>
          )}

          {/* ── Last generation info + Audit Log ─────────────────────── */}
          {!isLoading && (lastGen || logs.length > 0) && (
            <div className="mt-6 rounded-2xl border border-wire/8 overflow-hidden"
              style={{ background: 'rgba(255,255,255,0.01)' }}>

              {lastGen && (
                <div className="flex items-center gap-2.5 px-4 py-3 border-b border-wire/5">
                  <Activity className="w-3 h-3 text-mist/25 shrink-0" />
                  <div className="text-[10px] text-mist/50 flex-1 flex items-center gap-2 flex-wrap">
                    <span>Last run</span>
                    <span className="text-white/60 font-semibold">{new Date(lastGen.createdAt).toLocaleString()}</span>
                    <span className="text-neon/70 font-bold">{lastGen.slotsCreated} created</span>
                    <span className={`font-semibold ${lastGen.triggeredBy === 'MANUAL' ? 'text-neon/60' : 'text-sky/60'}`}>
                      {lastGen.triggeredBy}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[9px] text-mist/25 font-mono shrink-0">
                    <Clock className="w-2.5 h-2.5" />IST
                  </div>
                </div>
              )}

              {logs.length > 0 && (
                <>
                  <button type="button" onClick={() => setShowLogs(v => !v)}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/[0.01] transition-colors">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-mist/50">
                      <ClipboardList className="w-3.5 h-3.5" />
                      Audit Log
                      <span className="px-1.5 py-0.5 rounded-md bg-white/[0.03] border border-wire/8 text-[9px] text-mist/40 font-mono">
                        {logs.length}
                      </span>
                    </div>
                    {showLogs ? <ChevronUp className="w-3.5 h-3.5 text-mist/25" /> : <ChevronDown className="w-3.5 h-3.5 text-mist/25" />}
                  </button>

                  {showLogs && (
                    <div className="px-4 pb-4 overflow-x-auto">
                      <table className="w-full text-[10px] border-collapse">
                        <thead>
                          <tr className="text-left text-mist/25 uppercase tracking-widest text-[8px]">
                            <th className="pb-2.5 pr-4 font-semibold">When</th>
                            <th className="pb-2.5 pr-4 font-semibold">Range</th>
                            <th className="pb-2.5 pr-4 font-semibold">Created</th>
                            <th className="pb-2.5 pr-4 font-semibold">Skipped</th>
                            <th className="pb-2.5 font-semibold">Source</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-wire/5">
                          {logs.map(log => (
                            <tr key={log.id} className="hover:bg-white/[0.008] transition-colors">
                              <td className="py-2 pr-4 text-white/50 font-mono text-[9px]">
                                {new Date(log.createdAt).toLocaleString()}
                              </td>
                              <td className="py-2 pr-4 text-mist/35 font-mono text-[8px]">
                                {new Date(log.rangeStart).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                {' → '}
                                {new Date(log.rangeEnd).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                              </td>
                              <td className="py-2 pr-4">
                                <span className="text-neon/80 font-black">{log.slotsCreated}</span>
                              </td>
                              <td className="py-2 pr-4 text-mist/35">{log.slotsSkipped}</td>
                              <td className="py-2">
                                <span className={`px-1.5 py-0.5 rounded-md border text-[8px] font-black uppercase ${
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
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

/**
 * DoctorSlotPage.tsx
 *
 * Premium Doctor Appointment Slot Selection screen.
 * Wired to the real backend slot engine:
 *   - GET  /api/slots/:doctorId?status=AVAILABLE&from=ISO&to=ISO  → real slots per day
 *   - POST /api/appointments                                      → creates a real booking
 *
 * UI sections:
 *   - Top sticky bar   : doctor info + sticky date-pill calendar strip
 *   - Middle           : time slot grid grouped by Morning / Afternoon / Evening
 *   - Slide-up sheet   : appointment summary + swipe-to-book
 *   - Payment overlay  : mock payment → booking confirmed receipt
 */

import {
  useState, useRef, useCallback, useEffect, useMemo,
} from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion';
import {
  ArrowLeft, Star, Clock, CreditCard, Smartphone, Banknote,
  Building2, Calendar, CheckCircle2, ChevronRight,
  Loader2, AlertCircle, UserCircle2, MapPin, RefreshCw,
} from 'lucide-react';
import { apiUrl, getAuthHeader } from '../lib/api';

// ── Types ─────────────────────────────────────────────────────────────────────

/** Raw slot record from GET /slots/:doctorId */
interface RawSlot {
  id          : string;
  startAt     : string;   // ISO string UTC
  endAt       : string;
  slotDuration: number;
  slotKey     : string;
  status      : 'AVAILABLE' | 'BOOKED' | 'EXPIRED' | 'CANCELLED';
}

/** Enriched slot used in UI */
interface SlotItem {
  id      : string;
  startAt : Date;
  endAt   : Date;
  timeStr : string;   // formatted in IST e.g. "09:30 AM"
  period  : 'morning' | 'afternoon' | 'evening';
  dateKey : string;   // YYYY-MM-DD in IST
}

interface DoctorInfo {
  name         : string;
  specialty    : string;
  hospital     : string;
  rating       : number;
  consultFee   : number;
  qualification: string;
}

interface DoctorSlotPageProps {
  onBack   : () => void;
  doctorId : string | null;
  onRefresh?: () => void;
  onNavigate?: (section: string) => void;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const DAYS_SHORT   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // UTC+5:30

/** Convert a UTC Date to IST for display purposes */
function toIST(utcDate: Date): Date {
  return new Date(utcDate.getTime() + IST_OFFSET_MS);
}

/** Format time from a UTC Date into IST 12-hour string */
function formatTimeIST(utcDate: Date): string {
  const ist  = toIST(utcDate);
  let h      = ist.getUTCHours();
  const m    = ist.getUTCMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h          = h % 12 || 12;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')} ${ampm}`;
}

/** Determine period (morning/afternoon/evening) from IST hour */
function getPeriod(utcDate: Date): SlotItem['period'] {
  const h = toIST(utcDate).getUTCHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
}

/** Get YYYY-MM-DD key in IST from a UTC Date */
function getISTDateKey(utcDate: Date): string {
  const ist = toIST(utcDate);
  const y   = ist.getUTCFullYear();
  const m   = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d   = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Build a calendar of upcoming days (up to `count`) starting from today IST */
function buildCalendarDays(count = 30): { date: Date; key: string }[] {
  const result: { date: Date; key: string }[] = [];
  // "today" in IST
  const nowIST = toIST(new Date());
  const todayIST = new Date(Date.UTC(
    nowIST.getUTCFullYear(),
    nowIST.getUTCMonth(),
    nowIST.getUTCDate(),
  ));
  for (let i = 0; i < count; i++) {
    const d = new Date(todayIST);
    d.setUTCDate(todayIST.getUTCDate() + i);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    result.push({ date: d, key });
  }
  return result;
}

/** Parse raw backend slots into enriched SlotItems */
function parseSlots(rawSlots: RawSlot[]): SlotItem[] {
  return rawSlots.map(s => {
    const startAt = new Date(s.startAt);
    const endAt   = new Date(s.endAt);
    return {
      id     : s.id,
      startAt,
      endAt,
      timeStr: formatTimeIST(startAt),
      period : getPeriod(startAt),
      dateKey: getISTDateKey(startAt),
    };
  });
}

const DEMO_DOCTOR: DoctorInfo = {
  name         : 'Doctor',
  specialty    : 'Specialist',
  hospital     : 'MEIOSIS Clinic',
  rating       : 5.0,
  consultFee   : 500,
  qualification: 'MBBS',
};

// ── SwipeSlider ───────────────────────────────────────────────────────────────

function SwipeSlider({ onComplete, loading }: { onComplete: () => void; loading?: boolean }) {
  const trackRef        = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(false);
  const x               = useMotionValue(0);
  const [trackWidth, setTrackWidth] = useState(0);

  const THUMB_W = 56;
  const maxX    = Math.max(0, trackWidth - THUMB_W - 8);

  const bgProgress = useTransform(x, [0, maxX], [0, 1]);

  useEffect(() => {
    const measure = () => {
      if (trackRef.current) setTrackWidth(trackRef.current.offsetWidth);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const handleDragEnd = useCallback(() => {
    if (x.get() >= maxX * 0.88) {
      setDone(true);
      setTimeout(onComplete, 400);
    } else {
      x.set(0);
    }
  }, [maxX, onComplete, x]);

  return (
    <div
      ref={trackRef}
      className="relative w-full h-14 rounded-full overflow-hidden select-none"
      style={{
        background: 'rgba(255,255,255,0.06)',
        border    : '1px solid rgba(255,255,255,0.08)',
        opacity   : loading ? 0.5 : 1,
        pointerEvents: loading ? 'none' : 'auto',
      }}
    >
      <motion.div
        className="absolute inset-0 rounded-full"
        style={{
          background: 'linear-gradient(90deg, rgba(82,255,157,0.18) 0%, rgba(82,255,157,0.06) 100%)',
          opacity   : bgProgress,
        }}
      />
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {loading ? (
          <span className="flex items-center gap-2 text-white/50 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Booking…
          </span>
        ) : done ? (
          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="flex items-center gap-2 text-neon font-semibold text-sm"
          >
            <CheckCircle2 className="w-4 h-4" /> Confirmed!
          </motion.div>
        ) : (
          <span className="text-white/40 text-sm font-medium tracking-wide">
            Swipe to Book →
          </span>
        )}
      </div>
      {!done && !loading && (
        <motion.div
          drag="x"
          dragConstraints={{ left: 0, right: maxX }}
          dragElastic={0}
          dragMomentum={false}
          onDragEnd={handleDragEnd}
          style={{ x, left: 4, top: 4 }}
          className="absolute w-12 h-12 rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing touch-none z-10"
          whileDrag={{ scale: 1.08 }}
          transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        >
          <div
            className="w-12 h-12 rounded-full flex items-center justify-center shadow-lg"
            style={{
              background: 'var(--doctor-accent, #52ff9d)',
              boxShadow : '0 0 20px rgba(82,255,157,0.5), 0 4px 16px rgba(0,0,0,0.4)',
            }}
          >
            <ChevronRight className="w-5 h-5 text-slate-950" />
          </div>
        </motion.div>
      )}
    </div>
  );
}

// ── SlotPill ──────────────────────────────────────────────────────────────────

function SlotPill({
  slot, isSelected, onSelect,
}: { slot: SlotItem; isSelected: boolean; onSelect: (s: SlotItem) => void }) {
  return (
    <button
      onClick={() => onSelect(slot)}
      className={`slot-pill transition-all duration-200 ${
        isSelected ? 'slot-pill-selected' : 'slot-pill-available'
      }`}
      aria-pressed={isSelected}
      aria-label={`Book ${slot.timeStr}`}
    >
      <span className={`text-[14px] leading-tight tracking-wide ${
        isSelected ? 'text-slate-950 font-bold' : 'text-white/80 font-medium'
      }`}>
        {slot.timeStr}
      </span>
    </button>
  );
}

// ── SlotGroup ─────────────────────────────────────────────────────────────────

function SlotGroup({
  label, slots, selectedSlot, onSelect,
}: {
  label       : string;
  slots       : SlotItem[];
  selectedSlot: SlotItem | null;
  onSelect    : (s: SlotItem) => void;
}) {
  if (slots.length === 0) return null;
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-4 mt-2">
        <span className="text-white/90 text-base font-bold tracking-wide">
          {label}
        </span>
        <span className="text-white/40 text-xs font-medium">{slots.length} slots</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {slots.map(s => (
          <SlotPill
            key={s.id}
            slot={s}
            isSelected={selectedSlot?.id === s.id}
            onSelect={onSelect}
          />
        ))}
      </div>
    </div>
  );
}

// ── ConfirmSheet ──────────────────────────────────────────────────────────────

function ConfirmSheet({
  slot, doctor, onClose, onSwipePay, booking,
}: {
  slot      : SlotItem;
  doctor    : DoctorInfo;
  onClose   : () => void;
  onSwipePay: (method: string) => void;
  booking   : boolean;
}) {
  const [payMode, setPayMode] = useState<'UPI'|'Card'|'Cash'>('UPI');
  const istDate = toIST(slot.startAt);
  const dateStr = `${DAYS_SHORT[istDate.getUTCDay()]}, ${istDate.getUTCDate()} ${MONTHS_SHORT[istDate.getUTCMonth()]}`;
  const total   = doctor.consultFee;

  return createPortal(
    <motion.div
      className="fixed inset-0 z-50 flex flex-col justify-end"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.div
        className="absolute inset-0"
        style={{ background: 'rgba(1,10,20,0.76)', backdropFilter: 'blur(10px)' }}
        onClick={onClose}
      />
      <motion.div
        className="relative z-10 rounded-t-[32px] flex flex-col overflow-hidden"
        style={{
          background: 'linear-gradient(180deg, #04111d 0%, #031525 100%)',
          borderTop : '1px solid rgba(82,255,157,0.12)',
          maxHeight : '92vh',
        }}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 36 }}
      >
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-white/15" />
        </div>

        <div className="overflow-y-auto flex-1 px-5 pb-6 pt-2">
          <div className="mb-5">
            <p className="text-white/40 text-xs font-medium uppercase tracking-widest mb-1">
              Appointment Summary
            </p>
            <h2 className="text-white text-2xl font-bold tracking-tight leading-tight">
              {dateStr} · {slot.timeStr}
            </h2>
          </div>

          {/* Doctor pill */}
          <div
            className="flex items-center gap-3 p-3.5 rounded-2xl mb-4"
            style={{
              background: 'rgba(82,255,157,0.05)',
              border    : '1px solid rgba(82,255,157,0.1)',
            }}
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
              style={{ background: 'rgba(82,255,157,0.1)' }}
            >
              <UserCircle2 className="w-5 h-5 text-neon" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-white font-semibold text-sm leading-tight">{doctor.name}</p>
              <p className="text-neon text-xs mt-0.5">{doctor.specialty}</p>
            </div>
            <div className="flex items-center gap-0.5 flex-shrink-0">
              <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
              <span className="text-amber-300 text-xs font-medium">{doctor.rating.toFixed(1)}</span>
            </div>
          </div>

          {/* Info rows */}
          <div className="space-y-2.5 mb-5">
            <InfoRow icon={<Building2 className="w-4 h-4" />} label="Clinic"    value={doctor.hospital} />
            <InfoRow icon={<Calendar className="w-4 h-4" />}  label="Date"      value={dateStr} />
            <InfoRow icon={<Clock className="w-4 h-4" />}     label="Time"      value={slot.timeStr} />
            <InfoRow icon={<MapPin className="w-4 h-4" />}    label="Mode"      value="In-person" accent />
          </div>

          <div className="h-px bg-white/[0.05] mb-4" />

          {/* Payment summary */}
          <div className="mb-5">
            <p className="text-white/40 text-xs uppercase tracking-widest mb-3">Payment Summary</p>
            <div className="space-y-2">
              <PayRow label="Consultation Fee" value={`₹${doctor.consultFee.toLocaleString()}`} />
              <div className="h-px bg-white/[0.05] my-2" />
              <PayRow label="Total" value={`₹${total.toLocaleString()}`} bold />
            </div>
          </div>

          {/* Payment mode */}
          <div
            className="flex items-center gap-3 p-3.5 rounded-2xl mb-6 overflow-x-auto no-scrollbar"
            style={{
              background: 'rgba(255,255,255,0.03)',
              border    : '1px solid rgba(255,255,255,0.06)',
            }}
          >
            <p className="text-white/40 text-xs uppercase tracking-widest flex-shrink-0">Pay via</p>
            <div className="flex items-center gap-2 ml-auto">
              <button 
                onClick={() => setPayMode('UPI')}
                className={`pay-mode-btn ${payMode === 'UPI' ? 'pay-mode-active' : ''}`}
              >
                <Smartphone className="w-3.5 h-3.5" /> UPI
              </button>
              <button 
                onClick={() => setPayMode('Card')}
                className={`pay-mode-btn ${payMode === 'Card' ? 'pay-mode-active' : ''}`}
              >
                <CreditCard className="w-3.5 h-3.5" /> Card
              </button>
              <button 
                onClick={() => setPayMode('Cash')}
                className={`pay-mode-btn ${payMode === 'Cash' ? 'pay-mode-active' : ''}`}
              >
                <Banknote className="w-3.5 h-3.5" /> Cash
              </button>
            </div>
          </div>

          <SwipeSlider onComplete={() => onSwipePay(payMode)} loading={booking} />

          <p className="text-white/20 text-[10px] text-center mt-3 leading-relaxed">
            By continuing you agree to the MEIOSIS Appointment Terms.
          </p>
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}

function InfoRow({
  icon, label, value, accent,
}: { icon: React.ReactNode; label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-white/25 flex-shrink-0">{icon}</span>
      <span className="text-white/35 text-xs w-16 flex-shrink-0">{label}</span>
      <span className={`text-sm font-medium truncate ${accent ? 'text-neon' : 'text-white'}`}>{value}</span>
    </div>
  );
}

function PayRow({
  label, value, muted, bold,
}: { label: string; value: string; muted?: boolean; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className={`text-sm ${muted ? 'text-white/30' : 'text-white/60'}`}>{label}</span>
      <span className={`text-sm ${bold ? 'text-white font-bold' : muted ? 'text-white/30' : 'text-white/80'}`}>
        {value}
      </span>
    </div>
  );
}

// ── Payment / Booking Confirmed Screen ────────────────────────────────────────

function BookingConfirmedScreen({
  slot, doctor, appointmentId, onDone,
}: {
  slot         : SlotItem;
  doctor       : DoctorInfo;
  appointmentId: string;
  onDone       : () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDone();
    }, 10000);
    return () => clearTimeout(timer);
  }, [onDone]);

  const istDate = toIST(slot.startAt);
  const dateStr = `${DAYS_SHORT[istDate.getUTCDay()]}, ${istDate.getUTCDate()} ${MONTHS_SHORT[istDate.getUTCMonth()]}`;
  const total   = doctor.consultFee;

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center p-6"
      style={{ background: 'linear-gradient(180deg, #031525 0%, #04111d 100%)' }}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
    >
      <motion.div
        className="flex flex-col items-center gap-6 w-full max-w-sm"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 280, damping: 28, delay: 0.1 }}
      >
        <motion.div
          className="w-24 h-24 rounded-full flex items-center justify-center"
          style={{
            background: 'rgba(82,255,157,0.12)',
            border    : '2px solid rgba(82,255,157,0.3)',
            boxShadow : '0 0 40px rgba(82,255,157,0.2)',
          }}
          initial={{ scale: 0.5 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 350, damping: 22 }}
        >
          <CheckCircle2 className="w-12 h-12 text-neon" />
        </motion.div>

        <div className="text-center">
          <p className="text-white text-2xl font-bold tracking-tight mb-1">Booking Confirmed!</p>
          <p className="text-neon text-sm font-medium">Your appointment is secured</p>
        </div>

        {/* Receipt card */}
        <div
          className="w-full rounded-2xl p-5 space-y-3"
          style={{
            background: 'rgba(255,255,255,0.04)',
            border    : '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <ReceiptRow label="Doctor"  value={doctor.name} />
          <ReceiptRow label="Date"    value={dateStr} />
          <ReceiptRow label="Time"    value={slot.timeStr} />
          <ReceiptRow label="Clinic"  value={doctor.hospital} />
          <div className="h-px bg-white/[0.06]" />
          <ReceiptRow label="Paid"    value={`₹${total.toLocaleString()}`} highlight />
          <ReceiptRow
            label="Appt ID"
            value={appointmentId.slice(-8).toUpperCase()}
            mono
          />
        </div>

        <button
          onClick={onDone}
          className="w-full h-12 rounded-full font-semibold text-slate-950 transition-all active:scale-95"
          style={{
            background: 'var(--doctor-accent, #52ff9d)',
            boxShadow : '0 8px 24px rgba(82,255,157,0.3)',
          }}
        >
          Done
        </button>
      </motion.div>
    </motion.div>,
    document.body
  );
}

function ReceiptRow({
  label, value, highlight, mono,
}: { label: string; value: string; highlight?: boolean; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-white/40 text-xs">{label}</span>
      <span className={`text-xs font-medium truncate max-w-[55%] ${
        highlight ? 'text-neon font-bold' :
        mono      ? 'text-white/50 font-mono' : 'text-white'
      }`}>{value}</span>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export function DoctorSlotPage({ onBack, doctorId, onRefresh, onNavigate }: DoctorSlotPageProps) {
  const calendarDays = useMemo(() => buildCalendarDays(30), []);
  const [selectedDateKey, setSelectedDateKey] = useState<string>(calendarDays[0].key);
  const [selectedSlot, setSelectedSlot]       = useState<SlotItem | null>(null);
  const [showSheet, setShowSheet]             = useState(false);
  const [confirmedApptId, setConfirmedApptId] = useState<string | null>(null);

  // Doctor info
  const [doctor, setDoctor]               = useState<DoctorInfo>(DEMO_DOCTOR);
  const [loadingDoctor, setLoadingDoctor] = useState(false);

  // Slots fetched per selected date
  const [allSlots, setAllSlots]       = useState<Map<string, SlotItem[]>>(new Map());
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotError, setSlotError]       = useState<string | null>(null);
  const [hasConfig, setHasConfig]       = useState(true);

  // Booking
  const [booking, setBooking]     = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);

  const calendarScrollRef = useRef<HTMLDivElement>(null);
  const activeDayRef      = useRef<HTMLButtonElement>(null);

  // ── Fetch doctor info ────────────────────────────────────────────────────
  useEffect(() => {
    if (!doctorId) return;
    setLoadingDoctor(true);
    fetch(apiUrl(`/doctors/${doctorId}`), { headers: getAuthHeader() })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data) {
          setDoctor({
            name         : data.name         ?? DEMO_DOCTOR.name,
            specialty    : data.specialty    ?? DEMO_DOCTOR.specialty,
            hospital     : data.facilityName ?? data.hospital ?? DEMO_DOCTOR.hospital,
            rating       : data.rating       ?? DEMO_DOCTOR.rating,
            consultFee   : data.consultFee   ?? DEMO_DOCTOR.consultFee,
            qualification: data.qualification ?? DEMO_DOCTOR.qualification,
          });
        }
      })
      .catch(() => {})
      .finally(() => setLoadingDoctor(false));
  }, [doctorId]);

  // ── Fetch real slots for a date ──────────────────────────────────────────
  const fetchSlots = useCallback(async (dateKey: string, isBackground = false) => {
    if (!doctorId) return;
    // Don't use cached data when background polling
    if (!isBackground && allSlots.has(dateKey)) return;

    if (!isBackground) {
      setLoadingSlots(true);
      setSlotError(null);
    }

    try {
      // Build IST day range as UTC ISO strings for the existing /slots/:doctorId endpoint.
      // IST midnight = UTC midnight - 5h30m = UTC (day-1) 18:30:00
      const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
      const [y, m, d] = dateKey.split('-').map(Number);
      const istMidnightUTC = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
      const fromUTC  = new Date(istMidnightUTC.getTime() - IST_OFFSET_MS);
      const toUTC    = new Date(fromUTC.getTime() + 24 * 60 * 60 * 1000);

      const params = new URLSearchParams({
        status : 'AVAILABLE',
        from   : fromUTC.toISOString(),
        to     : toUTC.toISOString(),
      });

      const res = await fetch(
        apiUrl(`/slots/${doctorId}?${params.toString()}`),
        { headers: getAuthHeader() },
      );

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setSlotError(body.error ?? 'Could not load slots. Please try again.');
        return;
      }

      const data = await res.json();
      // data.slots = array of slot records; data.lookaheadDays present if config exists
      setHasConfig(true); // existing endpoint doesn't return hasConfig, assume true if OK

      const parsed = parseSlots(data.slots ?? []);
      setAllSlots(prev => new Map(prev).set(dateKey, parsed));
    } catch {
      if (!isBackground) {
        setSlotError('Network error — check your connection and try again.');
      }
    } finally {
      if (!isBackground) {
        setLoadingSlots(false);
      }
    }
  }, [doctorId, allSlots]);

  // Fetch whenever selectedDateKey changes
  useEffect(() => {
    fetchSlots(selectedDateKey);
    
    // Setup real-time polling for slot updates
    const interval = setInterval(() => {
      fetchSlots(selectedDateKey, true);
    }, 3000); // Poll every 3 seconds
    
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDateKey, doctorId]);

  // Scroll active day pill into view
  useEffect(() => {
    if (activeDayRef.current && calendarScrollRef.current) {
      const container = calendarScrollRef.current;
      const el        = activeDayRef.current;
      const offset    = el.offsetLeft - container.clientWidth / 2 + el.offsetWidth / 2;
      container.scrollTo({ left: offset, behavior: 'smooth' });
    }
  }, [selectedDateKey]);

  // ── Slot lists for active date ───────────────────────────────────────────
  const slotsForDate = useMemo(
    () => allSlots.get(selectedDateKey) ?? null,
    [allSlots, selectedDateKey],
  );

  const morningSlots   = useMemo(() => slotsForDate?.filter(s => s.period === 'morning')   ?? [], [slotsForDate]);
  const afternoonSlots = useMemo(() => slotsForDate?.filter(s => s.period === 'afternoon') ?? [], [slotsForDate]);
  const eveningSlots   = useMemo(() => slotsForDate?.filter(s => s.period === 'evening')   ?? [], [slotsForDate]);
  const totalAvailable = (morningSlots.length + afternoonSlots.length + eveningSlots.length);

  const selectedDateObj = useMemo(
    () => calendarDays.find(d => d.key === selectedDateKey)?.date ?? new Date(),
    [calendarDays, selectedDateKey],
  );

  // ── Date shown in top header ─────────────────────────────────────────────
  const selectedDateIST = toIST(selectedDateObj);

  // ── Book appointment ─────────────────────────────────────────────────────
  const handleBook = useCallback(async (method: string) => {
    if (!selectedSlot || !doctorId) return;

    // Get patient ID from session
    let patientId: string | null = null;
    try {
      const s = JSON.parse(localStorage.getItem('meiosis_auth_session_v1') || '{}');
      patientId = s.patientId ?? s.userId ?? s.id ?? null;
    } catch { /* ignore */ }

    if (!patientId) {
      setBookError('Could not determine your patient ID. Please log in again.');
      return;
    }

    setBooking(true);
    setBookError(null);

    try {
      const res = await fetch(apiUrl('/appointments'), {
        method : 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body   : JSON.stringify({
          patientId,
          doctorId,
          appointmentSlotId: selectedSlot.id,
          title            : 'Consultation',
          mode             : 'IN_PERSON',
          paymentMethod    : method.toUpperCase(),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setBookError(data.error ?? 'Booking failed. The slot may have just been taken.');
        setBooking(false);
        return;
      }

      // Mark that slot as gone in local cache
      setAllSlots(prev => {
        const updated = new Map(prev);
        const list    = updated.get(selectedDateKey) ?? [];
        updated.set(selectedDateKey, list.filter(s => s.id !== selectedSlot.id));
        return updated;
      });

      setShowSheet(false);
      setConfirmedApptId(data.id ?? 'confirmed');
      if (onRefresh) {
        onRefresh();
      }
    } catch {
      setBookError('Network error — please check your connection.');
      setBooking(false);
    }
  }, [selectedSlot, doctorId, selectedDateKey]);

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div
      className="min-h-screen flex flex-col relative overflow-x-hidden"
      style={{ background: 'linear-gradient(180deg, var(--doctor-bg-start) 0%, var(--doctor-bg-end) 100%)' }}
    >
      {/* Ambient glows */}
      <div
        className="pointer-events-none fixed top-0 right-0 w-[400px] h-[400px] -translate-y-1/2 translate-x-1/2"
        style={{ background: 'radial-gradient(circle, rgba(82,255,157,0.07) 0%, transparent 70%)' }}
      />
      <div
        className="pointer-events-none fixed bottom-0 left-0 w-[350px] h-[350px] translate-y-1/2 -translate-x-1/2"
        style={{ background: 'radial-gradient(circle, rgba(131,212,255,0.06) 0%, transparent 70%)' }}
      />

      {/* ── TOP BAR ──────────────────────────────────────────────────────── */}
      <div
        className="sticky top-0 z-30 px-5 pt-5 pb-0"
        style={{
          background     : 'rgba(3,21,37,0.92)',
          backdropFilter : 'blur(20px)',
          borderBottom   : '1px solid rgba(255,255,255,0.04)',
        }}
      >
        {/* Nav row */}
        <div className="flex items-center gap-3.5 mb-4">
          <button
            onClick={onBack}
            className="w-9 h-9 rounded-full flex items-center justify-center text-white active:scale-95 transition-transform flex-shrink-0"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)' }}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex-1 min-w-0">
            {loadingDoctor ? (
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 text-neon animate-spin" />
                <span className="text-white/50 text-sm">Loading…</span>
              </div>
            ) : (
              <>
                <h1 className="text-white text-[17px] font-bold tracking-tight leading-tight truncate">
                  {doctor.name}
                </h1>
                <p className="text-white/35 text-[11px] flex items-center gap-1 mt-0.5">
                  <span className="text-neon">{doctor.specialty}</span>
                  <span className="text-white/20 mx-0.5">·</span>
                  <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400" />
                  <span className="text-amber-300">{doctor.rating.toFixed(1)}</span>
                </p>
              </>
            )}
          </div>

          <div
            className="flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold text-slate-950"
            style={{ background: 'var(--doctor-accent, #52ff9d)' }}
          >
            ₹{doctor.consultFee}
          </div>
        </div>

        {/* ── DATE CALENDAR STRIP ─────────────────────────────────────── */}
        <div
          className="rounded-[24px] overflow-hidden mb-0"
          style={{
            background   : 'rgba(255,255,255,0.03)',
            border       : '1px solid rgba(255,255,255,0.06)',
            paddingBottom: '12px',
          }}
        >
          {/* Month + slot count */}
          <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between">
            <p className="text-white/60 text-xs font-semibold uppercase tracking-widest">
              {MONTHS_SHORT[selectedDateIST.getUTCMonth()]} {selectedDateIST.getUTCFullYear()}
            </p>
            {slotsForDate !== null && (
              <span
                className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                style={{
                  background: totalAvailable > 0 ? 'rgba(82,255,157,0.1)' : 'rgba(255,255,255,0.04)',
                  color     : totalAvailable > 0 ? 'var(--doctor-accent)' : 'rgba(255,255,255,0.3)',
                }}
              >
                {totalAvailable > 0 ? `${totalAvailable} slots open` : 'No slots'}
              </span>
            )}
          </div>

          {/* Day pills */}
          <div
            ref={calendarScrollRef}
            className="flex gap-2 px-4 overflow-x-auto no-scrollbar"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {calendarDays.map(({ date, key }, idx) => {
              const isActive = key === selectedDateKey;
              const dayIST   = toIST(date);
              return (
                <button
                  key={key}
                  ref={isActive ? (activeDayRef as any) : undefined}
                  onClick={() => { setSelectedDateKey(key); setSelectedSlot(null); }}
                  className="flex-shrink-0 flex flex-col items-center py-2.5 px-2 rounded-[18px] transition-all duration-200 active:scale-95"
                  style={
                    isActive
                      ? { background: 'var(--doctor-accent, #52ff9d)', minWidth: '46px' }
                      : { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', minWidth: '46px' }
                  }
                >
                  <span
                    className="text-[10px] font-semibold uppercase tracking-wide mb-1.5"
                    style={{ color: isActive ? '#031525' : 'rgba(255,255,255,0.4)' }}
                  >
                    {DAYS_SHORT[dayIST.getUTCDay()]}
                  </span>
                  <span
                    className="text-[17px] font-bold leading-none"
                    style={{ color: isActive ? '#031525' : 'rgba(255,255,255,0.9)' }}
                  >
                    {dayIST.getUTCDate()}
                  </span>
                  {idx === 0 && (
                    <div
                      className="w-1 h-1 rounded-full mt-1.5"
                      style={{ background: isActive ? '#031525' : 'var(--doctor-accent)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── SLOT GRID ────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto px-5 pt-5 pb-32">

        {/* Book error banner */}
        <AnimatePresence>
          {bookError && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-4 flex items-start gap-3 p-3.5 rounded-2xl"
              style={{
                background: 'rgba(248,113,113,0.08)',
                border    : '1px solid rgba(248,113,113,0.25)',
              }}
            >
              <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-red-300 text-sm font-medium">{bookError}</p>
              </div>
              <button onClick={() => setBookError(null)} className="text-red-400/60 text-xs hover:text-red-300">
                ✕
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Loading */}
        {loadingSlots && slotsForDate === null && (
          <div className="flex flex-col items-center justify-center pt-16 gap-4">
            <motion.div
              className="w-12 h-12 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(82,255,157,0.08)', border: '1px solid rgba(82,255,157,0.15)' }}
              animate={{ scale: [1, 1.1, 1], opacity: [1, 0.7, 1] }}
              transition={{ duration: 1.6, repeat: Infinity }}
            >
              <Loader2 className="w-6 h-6 text-neon animate-spin" />
            </motion.div>
            <p className="text-white/40 text-sm">Loading available slots…</p>
          </div>
        )}

        {/* Error */}
        {slotError && !loadingSlots && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center gap-4 pt-16 text-center"
          >
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.2)' }}
            >
              <AlertCircle className="w-7 h-7 text-red-400" />
            </div>
            <div>
              <p className="text-white/70 text-sm font-semibold mb-1">Could not load slots</p>
              <p className="text-white/35 text-xs max-w-[220px] leading-relaxed">{slotError}</p>
            </div>
            <button
              onClick={() => { setAllSlots(new Map()); fetchSlots(selectedDateKey); }}
              className="flex items-center gap-2 text-neon text-sm font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </motion.div>
        )}

        {/* No config — doctor hasn't set up slots */}
        {!loadingSlots && !slotError && slotsForDate !== null && !hasConfig && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center gap-4 pt-16 text-center"
          >
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
            >
              <Calendar className="w-7 h-7 text-white/20" />
            </div>
            <div>
              <p className="text-white/60 text-sm font-semibold mb-1">Schedule Not Configured</p>
              <p className="text-white/30 text-xs max-w-[220px] leading-relaxed">
                This doctor has not yet configured their appointment schedule. Please check back later or contact the clinic.
              </p>
            </div>
          </motion.div>
        )}

        {/* Empty — configured but no slots on this day */}
        {!loadingSlots && !slotError && slotsForDate !== null && hasConfig && totalAvailable === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center gap-4 pt-16 text-center"
          >
            <div
              className="w-14 h-14 rounded-full flex items-center justify-center"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
            >
              <Clock className="w-7 h-7 text-white/20" />
            </div>
            <div>
              <p className="text-white/60 text-sm font-semibold mb-1">No Available Slots</p>
              <p className="text-white/30 text-xs max-w-[220px] leading-relaxed">
                All slots on this day are booked or unavailable. Try a different date.
              </p>
            </div>
          </motion.div>
        )}

        {/* Slot groups */}
        {!loadingSlots && !slotError && slotsForDate !== null && totalAvailable > 0 && (
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedDateKey}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
            >
              <SlotGroup
                label="Morning"
                slots={morningSlots}
                selectedSlot={selectedSlot}
                onSelect={s => { setSelectedSlot(s); setShowSheet(true); setBookError(null); }}
              />
              <SlotGroup
                label="Afternoon"
                slots={afternoonSlots}
                selectedSlot={selectedSlot}
                onSelect={s => { setSelectedSlot(s); setShowSheet(true); setBookError(null); }}
              />
              <SlotGroup
                label="Evening"
                slots={eveningSlots}
                selectedSlot={selectedSlot}
                onSelect={s => { setSelectedSlot(s); setShowSheet(true); setBookError(null); }}
              />

              {/* Legend */}
              <div
                className="flex items-center gap-3 mt-5 pt-4 px-1"
                style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}
              >
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ background: 'rgba(82,255,157,0.5)' }} />
                  <span className="text-white/30 text-[10px]">Available</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ background: 'rgba(82,255,157,0.9)' }} />
                  <span className="text-white/30 text-[10px]">Selected</span>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* ── CONFIRM SHEET ─────────────────────────────────────────────────── */}
      <AnimatePresence>
        {showSheet && selectedSlot && (
          <ConfirmSheet
            slot={selectedSlot}
            doctor={doctor}
            onClose={() => { setShowSheet(false); setBookError(null); }}
            onSwipePay={handleBook}
            booking={booking}
          />
        )}
      </AnimatePresence>

      {/* ── BOOKING CONFIRMED ─────────────────────────────────────────────── */}
      <AnimatePresence>
        {confirmedApptId && selectedSlot && (
          <BookingConfirmedScreen
            slot={selectedSlot}
            doctor={doctor}
            appointmentId={confirmedApptId}
            onDone={() => { 
              setConfirmedApptId(null); 
              if (onNavigate) {
                onNavigate('appointments');
              } else {
                onBack(); 
              }
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

export default DoctorSlotPage;

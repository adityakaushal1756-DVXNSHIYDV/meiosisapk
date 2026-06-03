/**
 * FilterBottomSheet.tsx
 *
 * A gesture-responsive, drag-to-dismiss bottom sheet for the MEIOSIS
 * doctor-selection filter system. Features:
 *   - Framer Motion drag gesture with snap/dismiss threshold
 *   - 28px top-corner radius + pill drag handle
 *   - Distance Radius Slider (4 snap points)
 *   - Hospital Hub multi-select chips (horizontal scroll)
 *   - Consultation Type segmented control
 *   - Specialty multi-select chips
 *   - Sticky "Show X Doctors" CTA with reactive count
 */

import { useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion';
import {
  X, MapPin, Building2, Video, UserCheck, Stethoscope,
  SlidersHorizontal, Wifi
} from 'lucide-react';

// ── Types ────────────────────────────────────────────────────────────────────

export type RadiusOption = '5km' | '15km' | 'city' | 'global';
export type ConsultMode  = 'IN_PERSON' | 'TELECONSULT' | 'ALL';

export interface FilterState {
  radius    : RadiusOption;
  hubs      : string[];
  mode      : ConsultMode;
  specialties: string[];
}

interface FilterBottomSheetProps {
  isOpen        : boolean;
  onClose       : () => void;
  filters       : FilterState;
  onFiltersChange: (filters: FilterState) => void;
  /** Live-computed count from the parent before hitting the API */
  previewCount  : number;
  onApply       : () => void;
  /** Options fetched from /api/doctors/search/options */
  availableHubs       : string[];
  availableSpecialties: string[];
}

// ── Constants ─────────────────────────────────────────────────────────────────

/** Ordered radius snap points for the slider */
const RADIUS_STEPS: { value: RadiusOption; label: string; subLabel: string }[] = [
  { value: '5km',    label: '5 km',       subLabel: 'Immediate vicinity' },
  { value: '15km',   label: '15 km',      subLabel: 'Extended neighbourhood' },
  { value: 'city',   label: 'Entire City',subLabel: 'City-wide search' },
  { value: 'global', label: 'Global',     subLabel: 'Telehealth anywhere' },
];

const CONSULT_MODES: { value: ConsultMode; label: string; icon: any }[] = [
  { value: 'IN_PERSON',  label: 'In-Person',  icon: UserCheck },
  { value: 'TELECONSULT',label: 'Telehealth', icon: Video },
  { value: 'ALL',        label: 'Both',       icon: SlidersHorizontal },
];

/** Fallback hub list shown when the API hasn't loaded options yet */
const FALLBACK_HUBS = [
  'Apollo Hospital', 'Max Healthcare', 'Fortis Hospital',
  'AIIMS', 'Medanta', 'Manipal Hospital', 'Narayana Health',
];

/** Fallback specialty list */
const FALLBACK_SPECIALTIES = [
  'Cardiology', 'Dermatology', 'Neurology', 'Orthopedics',
  'Pediatrics', 'General Medicine', 'ENT', 'Ophthalmology',
  'Psychiatry', 'Oncology', 'Endocrinology',
];

// ── Sub-components ────────────────────────────────────────────────────────────

/** Single snap-point slider for distance radius */
function RadiusSlider({
  value,
  onChange,
}: {
  value   : RadiusOption;
  onChange: (v: RadiusOption) => void;
}) {
  const currentIndex = RADIUS_STEPS.findIndex(s => s.value === value);
  const currentStep  = RADIUS_STEPS[currentIndex];

  return (
    <div className="filter-sheet-radius-wrap">
      {/* Snap-point labels */}
      <div className="flex justify-between mb-2.5">
        {RADIUS_STEPS.map((step, i) => (
          <span
            key={step.value}
            className={`text-[10px] font-semibold transition-all duration-200 cursor-pointer ${
              i === currentIndex
                ? 'text-neon scale-105'
                : 'text-white/30 hover:text-white/60'
            }`}
            onClick={() => onChange(step.value)}
          >
            {step.label}
          </span>
        ))}
      </div>

      {/* Custom range input */}
      <div className="relative">
        {/* Track background */}
        <div className="filter-slider-track">
          {/* Filled portion */}
          <div
            className="filter-slider-fill"
            style={{ width: `${(currentIndex / (RADIUS_STEPS.length - 1)) * 100}%` }}
          />
          {/* Snap point dots */}
          {RADIUS_STEPS.map((_, i) => (
            <div
              key={i}
              className={`filter-slider-dot ${i <= currentIndex ? 'active' : ''}`}
              style={{ left: `${(i / (RADIUS_STEPS.length - 1)) * 100}%` }}
              onClick={() => onChange(RADIUS_STEPS[i].value)}
            />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={RADIUS_STEPS.length - 1}
          step={1}
          value={currentIndex}
          onChange={e => onChange(RADIUS_STEPS[Number(e.target.value)].value)}
          className="filter-slider-input"
          aria-label="Search radius"
        />
      </div>

      {/* Active label */}
      <div className="mt-3 flex items-center gap-2">
        <MapPin className="w-3.5 h-3.5 text-neon flex-shrink-0" />
        <span className="text-white text-sm font-semibold">{currentStep.label}</span>
        <span className="text-white/40 text-xs">— {currentStep.subLabel}</span>
        {value === 'global' && (
          <span className="ml-auto flex items-center gap-1 text-[10px] text-sky font-medium">
            <Wifi className="w-3 h-3" /> Telehealth enabled
          </span>
        )}
      </div>
    </div>
  );
}

/** Horizontally-scrolling multi-select chip row */
function ChipRow({
  items,
  selected,
  onToggle,
  emptyLabel = 'No options available',
}: {
  items      : string[];
  selected   : string[];
  onToggle   : (item: string) => void;
  emptyLabel?: string;
}) {
  const list = items.length > 0 ? items : [];

  if (list.length === 0) {
    return (
      <p className="text-white/25 text-xs py-2 px-1">{emptyLabel}</p>
    );
  }

  return (
    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar -mx-1 px-1">
      {list.map(item => {
        const isActive = selected.includes(item);
        return (
          <button
            key={item}
            onClick={() => onToggle(item)}
            className={`filter-chip flex-shrink-0 ${isActive ? 'filter-chip-active' : ''}`}
          >
            {item}
          </button>
        );
      })}
    </div>
  );
}

/** Segmented control for consultation mode */
function SegmentedControl({
  value,
  onChange,
}: {
  value   : ConsultMode;
  onChange: (v: ConsultMode) => void;
}) {
  return (
    <div className="filter-segment-wrap">
      {CONSULT_MODES.map(mode => {
        const Icon     = mode.icon;
        const isActive = mode.value === value;
        return (
          <button
            key={mode.value}
            onClick={() => onChange(mode.value)}
            className={`filter-segment-btn ${isActive ? 'filter-segment-btn-active' : ''}`}
          >
            <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-slate-950' : 'text-white/50'}`} />
            <span>{mode.label}</span>
          </button>
        );
      })}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

export function FilterBottomSheet({
  isOpen,
  onClose,
  filters,
  onFiltersChange,
  previewCount,
  onApply,
  availableHubs,
  availableSpecialties,
}: FilterBottomSheetProps) {
  const sheetRef   = useRef<HTMLDivElement>(null);
  const dragY      = useMotionValue(0);
  const sheetOpacity = useTransform(dragY, [0, 300], [1, 0]);

  // Derive display lists (fall back to hardcoded defaults if API hasn't loaded)
  const hubs       = availableHubs.length       > 0 ? availableHubs       : FALLBACK_HUBS;
  const specialties = availableSpecialties.length > 0 ? availableSpecialties : FALLBACK_SPECIALTIES;

  // Active filter count badge
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.radius !== 'city')       count++;
    if (filters.hubs.length > 0)         count += filters.hubs.length;
    if (filters.mode !== 'ALL')           count++;
    if (filters.specialties.length > 0)  count += filters.specialties.length;
    return count;
  }, [filters]);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const setRadius = useCallback((radius: RadiusOption) => {
    onFiltersChange({ ...filters, radius });
  }, [filters, onFiltersChange]);

  const toggleHub = useCallback((hub: string) => {
    const next = filters.hubs.includes(hub)
      ? filters.hubs.filter(h => h !== hub)
      : [...filters.hubs, hub];
    onFiltersChange({ ...filters, hubs: next });
  }, [filters, onFiltersChange]);

  const setMode = useCallback((mode: ConsultMode) => {
    onFiltersChange({ ...filters, mode });
  }, [filters, onFiltersChange]);

  const toggleSpecialty = useCallback((spec: string) => {
    const next = filters.specialties.includes(spec)
      ? filters.specialties.filter(s => s !== spec)
      : [...filters.specialties, spec];
    onFiltersChange({ ...filters, specialties: next });
  }, [filters, onFiltersChange]);

  const resetAll = useCallback(() => {
    onFiltersChange({ radius: 'city', hubs: [], mode: 'ALL', specialties: [] });
  }, [onFiltersChange]);

  // ── Drag-to-dismiss logic ─────────────────────────────────────────────────
  const handleDragEnd = useCallback((_: any, info: { offset: { y: number }; velocity: { y: number } }) => {
    const shouldClose = info.offset.y > 180 || info.velocity.y > 600;
    if (shouldClose) onClose();
    else dragY.set(0);
  }, [onClose, dragY]);

  // Prevent body scroll when sheet is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <>
          {/* ── Backdrop ──────────────────────────────────────────────── */}
          <motion.div
            key="backdrop"
            className="filter-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
          />

          {/* ── Sheet ────────────────────────────────────────────────── */}
          <motion.div
            key="sheet"
            ref={sheetRef}
            className="filter-sheet-container"
            style={{ y: dragY, opacity: sheetOpacity }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 340, damping: 34, mass: 0.8 }}
            drag="y"
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0, bottom: 0.35 }}
            onDragEnd={handleDragEnd}
          >
            {/* Drag Handle */}
            <div className="filter-sheet-handle-wrap">
              <div className="filter-sheet-handle" />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between px-5 pb-4 pt-1">
              <div className="flex items-center gap-2.5">
                <SlidersHorizontal className="w-4 h-4 text-neon" />
                <h2 className="text-white font-bold text-base tracking-tight">
                  Refine Search
                </h2>
                {activeFilterCount > 0 && (
                  <span className="filter-active-badge">{activeFilterCount}</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {activeFilterCount > 0 && (
                  <button
                    onClick={resetAll}
                    className="text-white/40 text-xs font-medium hover:text-white/70 transition-colors px-2 py-1"
                  >
                    Reset
                  </button>
                )}
                <button
                  onClick={onClose}
                  className="w-7 h-7 rounded-full bg-white/8 flex items-center justify-center hover:bg-white/12 transition-colors"
                >
                  <X className="w-3.5 h-3.5 text-white/60" />
                </button>
              </div>
            </div>

            {/* ── Scrollable Body ───────────────────────────────────── */}
            <div className="filter-sheet-body">

              {/* 1 · Distance Radius */}
              <div className="filter-section">
                <div className="filter-section-label">
                  <MapPin className="w-3.5 h-3.5 text-neon/70" />
                  <span>Search Radius</span>
                </div>
                <RadiusSlider value={filters.radius} onChange={setRadius} />
              </div>

              <div className="filter-divider" />

              {/* 2 · Consultation Type */}
              <div className="filter-section">
                <div className="filter-section-label">
                  <Video className="w-3.5 h-3.5 text-sky/70" />
                  <span>Consultation Type</span>
                </div>
                <SegmentedControl value={filters.mode} onChange={setMode} />
              </div>

              <div className="filter-divider" />

              {/* 3 · Hospital Hubs */}
              <div className="filter-section">
                <div className="filter-section-label">
                  <Building2 className="w-3.5 h-3.5 text-white/50" />
                  <span>Hospital Hubs</span>
                  {filters.hubs.length > 0 && (
                    <span className="ml-auto text-neon text-[10px] font-semibold">
                      {filters.hubs.length} selected
                    </span>
                  )}
                </div>
                <ChipRow
                  items={hubs}
                  selected={filters.hubs}
                  onToggle={toggleHub}
                  emptyLabel="No hospitals available"
                />
              </div>

              <div className="filter-divider" />

              {/* 4 · Specialty */}
              <div className="filter-section">
                <div className="filter-section-label">
                  <Stethoscope className="w-3.5 h-3.5 text-white/50" />
                  <span>Specialty</span>
                  {filters.specialties.length > 0 && (
                    <span className="ml-auto text-neon text-[10px] font-semibold">
                      {filters.specialties.length} selected
                    </span>
                  )}
                </div>
                <ChipRow
                  items={specialties}
                  selected={filters.specialties}
                  onToggle={toggleSpecialty}
                  emptyLabel="No specialties available"
                />
              </div>

              {/* Bottom padding so content isn't hidden behind sticky button */}
              <div className="h-6" />
            </div>

            {/* ── Sticky Apply Button ───────────────────────────────── */}
            <div className="filter-sheet-footer">
              <button
                onClick={() => { onApply(); onClose(); }}
                className="filter-apply-btn"
                id="filter-apply-btn"
              >
                <span className="filter-apply-icon">
                  <Stethoscope className="w-4 h-4" />
                </span>
                <span>
                  Show{' '}
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={previewCount}
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.18 }}
                      className="inline-block font-extrabold tabular-nums"
                    >
                      {previewCount}
                    </motion.span>
                  </AnimatePresence>{' '}
                  Doctor{previewCount !== 1 ? 's' : ''}
                </span>
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body
  );
}

import { useState, useEffect, useCallback } from 'react';
import {
  Clock, Plus, Trash2, Coffee, Save, Zap, ChevronUp, ChevronDown,
  CheckCircle2, AlertTriangle, Loader2, Calendar, Activity,
} from 'lucide-react';
import { apiUrl, getAuthHeader } from '../../lib/api';
import { CURRENT_DOCTOR } from '../../config/doctorProfile';

interface Break {
  label: string;
  start: string;
  end:   string;
}

interface ClinicConfig {
  clinicOpenTime:    string;
  clinicCloseTime:   string;
  minutesPerPatient: number;
  workingDays:       number[];
  breaks:            Break[];
  isActive?:         boolean;
  _isDefault?:       boolean;
}

interface PreviewData {
  totalSlots:  number;
  slotsPerDay: { date: string; count: number }[];
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const DEFAULT_CONFIG: ClinicConfig = {
  clinicOpenTime:    '09:00',
  clinicCloseTime:   '18:00',
  minutesPerPatient: 15,
  workingDays:       [1, 2, 3, 4, 5],
  breaks:            [{ label: 'Lunch Break', start: '13:00', end: '14:00' }],
};

// Debounce helper
function useDebounce<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function ClinicScheduleSettings() {
  const doctorId = CURRENT_DOCTOR.id;

  const [config, setConfig]         = useState<ClinicConfig>(DEFAULT_CONFIG);
  const [savedConfig, setSavedConfig] = useState<ClinicConfig | null>(null);
  const [isDirty, setIsDirty]       = useState(false);
  const [isSaving, setIsSaving]     = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoading, setIsLoading]   = useState(true);
  const [toast, setToast]           = useState<{ ok: boolean; msg: string } | null>(null);
  const [preview, setPreview]       = useState<PreviewData | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const debouncedConfig = useDebounce(config, 600);

  // ── Load existing config ────────────────────────────────────────────────
  useEffect(() => {
    setIsLoading(true);
    fetch(apiUrl(`/slots/config/${doctorId}`), { headers: getAuthHeader() })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data) {
          setConfig({
            clinicOpenTime:    data.clinicOpenTime    || DEFAULT_CONFIG.clinicOpenTime,
            clinicCloseTime:   data.clinicCloseTime   || DEFAULT_CONFIG.clinicCloseTime,
            minutesPerPatient: data.minutesPerPatient || DEFAULT_CONFIG.minutesPerPatient,
            workingDays:       Array.isArray(data.workingDays) ? data.workingDays : DEFAULT_CONFIG.workingDays,
            breaks:            Array.isArray(data.breaks) ? data.breaks : DEFAULT_CONFIG.breaks,
          });
          if (!data._isDefault) setSavedConfig(data);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoading(false));
  }, [doctorId]);

  // ── Track dirty state ───────────────────────────────────────────────────
  useEffect(() => {
    if (!savedConfig) { setIsDirty(true); return; }
    const changed = JSON.stringify(config) !== JSON.stringify({
      clinicOpenTime:    savedConfig.clinicOpenTime,
      clinicCloseTime:   savedConfig.clinicCloseTime,
      minutesPerPatient: savedConfig.minutesPerPatient,
      workingDays:       savedConfig.workingDays,
      breaks:            savedConfig.breaks,
    });
    setIsDirty(changed);
  }, [config, savedConfig]);

  // ── Live preview (debounced) ────────────────────────────────────────────
  useEffect(() => {
    setPreviewLoading(true);
    const configStr = encodeURIComponent(JSON.stringify(debouncedConfig));
    fetch(apiUrl(`/slots/preview/${doctorId}?config=${configStr}`), { headers: getAuthHeader() })
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) setPreview(data); })
      .catch(() => {})
      .finally(() => setPreviewLoading(false));
  }, [debouncedConfig, doctorId]);

  const showToast = (ok: boolean, msg: string) => {
    setToast({ ok, msg });
    setTimeout(() => setToast(null), 4000);
  };

  // ── Save config ─────────────────────────────────────────────────────────
  const handleSave = async () => {
    setIsSaving(true);
    try {
      const res = await fetch(apiUrl(`/slots/config/${doctorId}`), {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body:    JSON.stringify(config),
      });
      if (!res.ok) throw new Error('Failed to save config');
      const saved = await res.json();
      setSavedConfig(saved);
      setIsDirty(false);
      showToast(true, 'Clinic schedule saved successfully.');
    } catch (err: any) {
      showToast(false, err.message || 'Failed to save.');
    } finally {
      setIsSaving(false);
    }
  };

  // ── Generate slots ──────────────────────────────────────────────────────
  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const res = await fetch(apiUrl(`/slots/generate/${doctorId}`), {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body:    JSON.stringify({ triggeredBy: 'MANUAL', lookaheadDays: 7 }),
      });
      if (!res.ok) throw new Error('Generation failed');
      const result = await res.json();
      showToast(true, `✓ Generated ${result.slotsCreated} slots · ${result.slotsSkipped} protected (booked).`);
      // Notify other components (like SlotsPage) to refresh their data
      window.dispatchEvent(new Event('meiosis:slots-generated'));
    } catch (err: any) {
      showToast(false, err.message || 'Slot generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  // ── Break helpers ───────────────────────────────────────────────────────
  const addBreak = () => {
    setConfig(prev => ({
      ...prev,
      breaks: [...prev.breaks, { label: 'Break', start: '12:00', end: '13:00' }],
    }));
  };

  const removeBreak = (index: number) => {
    setConfig(prev => ({ ...prev, breaks: prev.breaks.filter((_, i) => i !== index) }));
  };

  const updateBreak = (index: number, field: keyof Break, value: string) => {
    setConfig(prev => ({
      ...prev,
      breaks: prev.breaks.map((b, i) => i === index ? { ...b, [field]: value } : b),
    }));
  };

  const toggleWorkingDay = (day: number) => {
    setConfig(prev => ({
      ...prev,
      workingDays: prev.workingDays.includes(day)
        ? prev.workingDays.filter(d => d !== day)
        : [...prev.workingDays, day].sort((a, b) => a - b),
    }));
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-neon" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-neon" />
            Clinic Schedule Engine
          </h3>
          <p className="text-xs text-mist mt-0.5">
            Configure per-clinic slot generation. Slots for the next 7 days are auto-generated.
          </p>
        </div>
        {isDirty && (
          <span className="px-2 py-0.5 rounded-lg text-[9px] font-black uppercase tracking-widest bg-amber-400/10 text-amber-300 border border-amber-400/20 animate-pulse">
            Unsaved
          </span>
        )}
      </div>

      {/* Toast */}
      {toast && (
        <div className={`flex items-center gap-2 p-3 rounded-xl text-xs font-semibold border transition-all
          ${toast.ok ? 'bg-neon/10 border-neon/20 text-neon' : 'bg-red-500/10 border-red-500/20 text-red-300'}`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {toast.msg}
        </div>
      )}

      {/* Clinic Hours */}
      <div className="rounded-2xl border border-wire/10 bg-white/[0.03] p-4 space-y-4">
        <div className="text-[10px] font-bold uppercase tracking-widest text-mist flex items-center gap-2">
          <Clock className="w-3 h-3" /> Clinic Hours
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] text-mist block mb-1">Opens At</label>
            <input
              type="time"
              value={config.clinicOpenTime}
              onChange={e => setConfig(prev => ({ ...prev, clinicOpenTime: e.target.value }))}
              className="w-full bg-white/5 border border-wire/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-neon/50 focus:ring-1 focus:ring-neon/20 transition-all"
            />
          </div>
          <div>
            <label className="text-[10px] text-mist block mb-1">Closes At</label>
            <input
              type="time"
              value={config.clinicCloseTime}
              onChange={e => setConfig(prev => ({ ...prev, clinicCloseTime: e.target.value }))}
              className="w-full bg-white/5 border border-wire/10 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-neon/50 focus:ring-1 focus:ring-neon/20 transition-all"
            />
          </div>
        </div>
      </div>

      {/* Minutes Per Patient — Slider */}
      <div className="rounded-2xl border border-wire/10 bg-white/[0.03] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-mist flex items-center gap-2">
              <Clock className="w-3 h-3" /> Time Per Patient
            </div>
            <p className="text-[9px] text-mist/50 mt-0.5">Drag to preview · click Save to commit</p>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-2xl font-black text-neon font-mono">{config.minutesPerPatient}</span>
            <span className="text-xs text-mist">min</span>
          </div>
        </div>

        <input
          type="range"
          min={5}
          max={90}
          step={5}
          value={config.minutesPerPatient}
          onChange={e => setConfig(prev => ({ ...prev, minutesPerPatient: Number(e.target.value) }))}
          className="w-full h-2 rounded-full appearance-none cursor-pointer"
          style={{
            background: `linear-gradient(to right, rgb(82,255,157) 0%, rgb(82,255,157) ${((config.minutesPerPatient - 5) / 85) * 100}%, rgba(255,255,255,0.08) ${((config.minutesPerPatient - 5) / 85) * 100}%, rgba(255,255,255,0.08) 100%)`
          }}
        />

        <div className="flex justify-between text-[9px] text-mist/40">
          <span>5 min</span>
          <span>30 min</span>
          <span>60 min</span>
          <span>90 min</span>
        </div>
      </div>

      {/* Working Days */}
      <div className="rounded-2xl border border-wire/10 bg-white/[0.03] p-4 space-y-3">
        <div className="text-[10px] font-bold uppercase tracking-widest text-mist flex items-center gap-2">
          <Calendar className="w-3 h-3" /> Working Days
        </div>
        <div className="flex gap-2 flex-wrap">
          {DAY_LABELS.map((label, day) => {
            const active = config.workingDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => toggleWorkingDay(day)}
                className={`w-10 h-10 rounded-xl text-xs font-black transition-all ${
                  active
                    ? 'bg-neon/20 border border-neon/40 text-neon shadow-[0_0_12px_rgba(82,255,157,0.2)]'
                    : 'bg-white/[0.03] border border-wire/10 text-mist hover:border-wire/30'
                }`}
              >
                {label[0]}
              </button>
            );
          })}
        </div>
        <p className="text-[9px] text-mist/40">
          {config.workingDays.map(d => DAY_LABELS[d]).join(' · ')} · {config.workingDays.length} days/week
        </p>
      </div>

      {/* Breaks */}
      <div className="rounded-2xl border border-wire/10 bg-white/[0.03] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-bold uppercase tracking-widest text-mist flex items-center gap-2">
            <Coffee className="w-3 h-3" /> Clinic Breaks
          </div>
          <button
            type="button"
            onClick={addBreak}
            className="flex items-center gap-1 text-[10px] text-neon hover:text-white border border-neon/20 hover:border-neon/50 px-2 py-1 rounded-lg transition-all"
          >
            <Plus className="w-3 h-3" /> Add Break
          </button>
        </div>

        {config.breaks.length === 0 ? (
          <p className="text-[10px] text-mist/40 italic">No breaks configured — continuous session.</p>
        ) : (
          <div className="space-y-2">
            {config.breaks.map((br, idx) => (
              <div key={idx} className="flex items-center gap-2 p-3 rounded-xl bg-white/[0.02] border border-wire/8">
                <input
                  type="text"
                  placeholder="Break label"
                  value={br.label}
                  onChange={e => updateBreak(idx, 'label', e.target.value)}
                  className="flex-1 bg-transparent text-xs text-white outline-none placeholder-mist/30"
                />
                <input
                  type="time"
                  value={br.start}
                  onChange={e => updateBreak(idx, 'start', e.target.value)}
                  className="bg-white/5 border border-wire/10 rounded-lg px-2 py-1 text-xs text-white outline-none focus:border-sky/40 w-24"
                />
                <span className="text-mist/40 text-xs">→</span>
                <input
                  type="time"
                  value={br.end}
                  onChange={e => updateBreak(idx, 'end', e.target.value)}
                  className="bg-white/5 border border-wire/10 rounded-lg px-2 py-1 text-xs text-white outline-none focus:border-sky/40 w-24"
                />
                <button
                  type="button"
                  onClick={() => removeBreak(idx)}
                  className="text-mist/30 hover:text-red-400 transition-colors p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Preview Card */}
      <div className="rounded-2xl border border-neon/10 bg-neon/[0.02] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-bold uppercase tracking-widest text-neon/60">Live Preview</div>
          {previewLoading && <Loader2 className="w-3 h-3 animate-spin text-neon/40" />}
        </div>
        {preview ? (
          <div className="space-y-2">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black text-neon font-mono">{preview.totalSlots}</span>
              <span className="text-xs text-mist">slots over 7 days</span>
            </div>
            <div className="flex gap-1 flex-wrap">
              {preview.slotsPerDay.map(({ date, count }) => (
                <div key={date} className="flex flex-col items-center bg-neon/5 border border-neon/10 rounded-xl px-2 py-1.5 min-w-[40px]">
                  <span className="text-[9px] text-mist/50">
                    {new Date(date + 'T00:00:00Z').toLocaleDateString('en', { weekday: 'short' })}
                  </span>
                  <span className="text-xs font-black text-neon">{count}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-[10px] text-mist/40">Calculating...</p>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={!isDirty || isSaving}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black transition-all ${
            isDirty && !isSaving
              ? 'bg-white text-ink hover:scale-[1.02] active:scale-[0.98] shadow-white/10'
              : 'bg-white/[0.04] text-mist/30 border border-wire/10 cursor-not-allowed'
          }`}
        >
          {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          Save Config
        </button>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={isGenerating}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black bg-neon/10 border border-neon/20 text-neon hover:bg-neon/20 hover:border-neon/40 transition-all disabled:opacity-40"
        >
          {isGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
          {isGenerating ? 'Generating...' : 'Generate Slots Now'}
        </button>
      </div>

      {/* Validity note */}
      <p className="text-[9px] text-mist/30 leading-relaxed">
        Slot generation only affects today and future dates. Past appointment slots are immutable and will never be changed regardless of config updates.
      </p>
    </div>
  );
}

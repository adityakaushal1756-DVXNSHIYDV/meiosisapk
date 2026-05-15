import { useState, Fragment, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Download, User, Stethoscope, Calendar, Pill } from 'lucide-react';
import type { Prescription } from '../types';

const TIMING_SLOTS = ['Breakfast', 'Lunch', 'Dinner', 'Night'] as const;

function patternLabel(code: string | undefined): string {
  if (!code || !/^[01]{4}$/.test(code)) return code || '—';
  const slots = code.split('').map((b, i) => b === '1' ? TIMING_SLOTS[i] : null).filter(Boolean);
  return slots.length ? slots.join(' + ') : '—';
}

function fmtDate(value?: string): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function MetaTile({
  label, value, icon: Icon,
}: {
  label: string; value: string; icon?: any;
}) {
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-5 py-4 backdrop-blur-md transition-all hover:border-white/[0.12] hover:bg-white/[0.05] hover:shadow-[0_8px_20px_rgba(0,0,0,0.2)]">
      {Icon && (
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.05] text-white/40">
          <Icon size={18} strokeWidth={1.5} />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-mist/40">{label}</p>
        <p className="mt-1 truncate text-[15px] font-bold text-white/90">{value || '—'}</p>
      </div>
    </div>
  );
}

interface NoteSection {
  label: string;
  value: string;
  isComplaint?: boolean;
  severity?: string;
  duration?: string;
}

function parseDoctorNote(note: string): NoteSection[] {
  if (!note?.trim()) return [];
  const PREFIXES = [
    { prefix: 'Chief Complaint: ', label: 'Chief Complaint' },
    { prefix: 'Subjective: ',      label: 'Subjective'      },
    { prefix: 'Assessment: ',      label: 'Assessment'      },
    { prefix: 'Added Note: ',      label: 'Added Note'      },
    { prefix: 'Severity: ',        label: 'Severity'        },
    { prefix: 'Plan: ',            label: 'Plan'            },
    { prefix: 'Vitals \u2014 ',    label: 'Vitals'          },
  ];
  const sections: NoteSection[] = [];
  note.split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed) return;
    for (const { prefix, label } of PREFIXES) {
      if (trimmed.startsWith(prefix)) {
        const raw = trimmed.slice(prefix.length).trim();
        if (label === 'Chief Complaint') {
          const parts = raw.split(' | ');
          const text = parts[0] || raw;
          let severity: string | undefined;
          let duration: string | undefined;
          parts.slice(1).forEach(p => {
            const part = p.trim();
            if (part.startsWith('severity:')) severity = part.slice(9).trim();
            if (part.startsWith('duration:')) duration = part.slice(9).trim();
          });
          sections.push({ label, value: text.trim(), isComplaint: true, severity, duration });
        } else {
          const existing = sections.find(s => s.label === label && !s.isComplaint);
          if (existing) existing.value += ' ' + raw;
          else sections.push({ label, value: raw });
        }
        return;
      }
    }
    if (sections.length > 0) sections[sections.length - 1].value += ' ' + trimmed;
  });
  return sections.filter(s => s.value.trim());
}

interface PrescriptionDetailDrawerProps {
  prescription: Prescription | null;
  isOpen: boolean;
  onClose: () => void;
}

export function PrescriptionDetailDrawer({ prescription, isOpen, onClose }: PrescriptionDetailDrawerProps) {
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());

  // Auto-expand all medication instructions on load
  useEffect(() => {
    if (prescription?.items) {
      const ids = new Set<string>();
      prescription.items.forEach(item => {
        if (item.reason) ids.add(item.id);
      });
      setExpandedNotes(ids);
    }
  }, [prescription]);

  function toggleNote(id: string) {
    setExpandedNotes(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  if (!prescription) return null;

  const isActive = prescription.status === 'ACTIVE' || prescription.isActive;
  const statusLabel = isActive ? 'Active' : (prescription.status || 'Completed');
  const dateRange = `${fmtDate(prescription.startDate)}${prescription.endDate ? ` → ${fmtDate(prescription.endDate)}` : ''}`;

  const handleDownloadPDF = () => {
    alert("PDF generation is disabled pending system redesign.");
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm"
          />

          {/* Modal Container */}
          <div
            className="fixed inset-0 z-[160] flex items-start justify-center overflow-y-auto px-4 py-8 backdrop-blur-sm"
            onClick={onClose}
          >
            {/* Modal Content */}
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="relative w-full max-w-[1000px] bg-[#0d1520] border border-white/[0.08] rounded-[32px] shadow-[0_32px_100px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Header */}
            <div className="border-b border-white/[0.07] px-6 py-6 md:px-8 md:py-8">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-neon/70">
                    MEIOSIS PRESCRIPTION
                  </p>
                  <h3 className="mt-2 text-xl md:text-[24px] font-bold tracking-tight text-white">
                    {prescription.title || 'Consultation Record'}
                  </h3>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className="flex items-center gap-3">
                    <span className={`rounded-full px-4 py-1.5 text-[11px] font-bold tracking-wide ${
                      isActive
                        ? 'bg-neon/[0.13] text-neon shadow-[0_0_15px_rgba(0,255,163,0.1)]'
                        : 'bg-white/[0.07] text-white/55'
                    }`}>
                      {statusLabel}
                    </span>
                    <button
                      onClick={onClose}
                      className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-mist hover:text-white transition-all active:scale-90"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <span className="text-[12px] font-medium text-mist/65">{dateRange}</span>
                </div>
              </div>
            </div>

            {/* Content Scroll Area */}
            <div className="flex-1 overflow-y-auto scroll-skin p-6 md:p-8">
              <div className="space-y-6">
                {/* Meta tiles */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <MetaTile label="Attending Physician" value={prescription.doctor?.name ?? '—'} icon={User} />
                  <MetaTile label="Clinical Specialty"  value={prescription.doctor?.specialty ?? '—'} icon={Stethoscope} />
                  <MetaTile label="Encounter Date"      value={fmtDate(prescription.startDate) ?? '—'} icon={Calendar} />
                </div>

                {/* Medications table */}
                <div className="border border-white/[0.07] bg-white/[0.01] rounded-2xl p-6">
                  <p className="mb-4 text-[13px] font-bold uppercase tracking-[0.14em] text-white/90 flex items-center gap-2">
                    <Pill className="w-4 h-4 text-neon" /> Medications
                  </p>
                  {prescription.items.length === 0 ? (
                    <p className="text-[13px] italic text-mist/50">No medicines prescribed.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-[12px]">
                        <thead>
                          <tr>
                            {['MEDICINE', 'DOSE', 'TIMING CODE', 'DURATION', ''].map((h) => (
                              <th
                                key={h}
                                className="pb-2 pr-3 text-left text-[9px] font-semibold uppercase tracking-[0.14em] text-mist/55 last:pr-0 last:w-7"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {prescription.items.map((item) => (
                            <Fragment key={item.id}>
                              <tr className="border-t border-white/[0.05]">
                                <td className="py-3 pr-3 text-neon leading-snug">
                                  <span className="font-semibold">{item.medicine}</span>
                                </td>
                                <td className="py-3 pr-3 text-white/75">{item.dose || '—'}</td>
                                <td className="py-3 pr-3 text-white/75">
                                  {/^[01]{4}$/.test(item.frequency ?? '') ? (
                                    <span>
                                      <span className="font-mono text-[10px] text-white/35 mr-1">{item.frequency}</span>
                                      {patternLabel(item.frequency)}
                                    </span>
                                  ) : (item.frequency || item.timing || '—')}
                                </td>
                                <td className="py-3 pr-3 text-white/75">
                                  {item.durationDays ? `${item.durationDays} Days` : `${prescription.durationDays} Days`}
                                </td>
                                <td className="py-3 text-right">
                                  {item.reason && (
                                    <button
                                      type="button"
                                      onClick={() => toggleNote(item.id)}
                                      className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-white/[0.15] text-[13px] font-bold leading-none text-mist/50 transition-colors hover:border-neon/40 hover:text-neon"
                                    >
                                      {expandedNotes.has(item.id) ? '−' : '+'}
                                    </button>
                                  )}
                                </td>
                              </tr>
                              {expandedNotes.has(item.id) && item.reason && (
                                <tr>
                                  <td colSpan={5} className="pb-3 pt-0">
                                    <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2">
                                      <p className="text-[11px] leading-5 text-mist/70">{item.reason}</p>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="mt-3.5 text-center text-[10px] italic text-mist/40">
                    Note: Brand names are provided for representation/understanding only and do not act as a formal prescription or recommendation.
                  </p>
                </div>

                {/* Clinical Notes */}
                {prescription.doctorNote && (
                  <div className="border border-white/[0.07] bg-white/[0.01] rounded-2xl p-6">
                    <p className="mb-4 text-[13px] font-bold uppercase tracking-[0.14em] text-white/90">
                      📋 Clinical Notes
                    </p>
                    <div className="space-y-8">
                      {(() => {
                        const sections = parseDoctorNote(prescription.doctorNote);
                        const complaints = sections.filter(s => s.isComplaint);
                        const others = sections.filter(s => !s.isComplaint);

                        return (
                          <>
                            {/* ── Symptoms Section ── */}
                            {complaints.length > 0 && (
                              <div className="relative">
                                <div className="mb-4 pl-1">
                                  <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-neon/40">Symptom Profile</h4>
                                </div>
                                
                                {/* Flow Line */}
                                <div className="absolute left-[13px] top-[32px] bottom-0 w-[1.5px] bg-gradient-to-b from-neon/40 via-neon/10 to-transparent z-0" />

                                <div className="space-y-4 relative z-10">
                                  {complaints.map((section, idx) => {
                                    const isSevere = section.severity === 'SEVERE';
                                    const isMild = section.severity === 'MILD';
                                    const sevColor = isSevere ? '#EF4444' : isMild ? '#F97316' : '#22C55E';
                                    const sevBg = isSevere ? 'rgba(239,68,68,0.06)' : isMild ? 'rgba(249,115,22,0.06)' : 'rgba(255,255,255,0.02)';
                                    const sevBorder = isSevere ? 'rgba(239,68,68,0.15)' : isMild ? 'rgba(249,115,22,0.15)' : 'rgba(255,255,255,0.05)';

                                    return (
                                      <div key={idx} className="rounded-xl border p-3.5 transition-all" 
                                        style={{ background: sevBg, borderColor: sevBorder }}>
                                        <div className="flex items-center gap-3">
                                          <div className="w-3.5 h-3.5 rounded-full border-2 border-ink flex items-center justify-center relative flex-shrink-0" style={{ background: sevColor }}>
                                            <div className="absolute inset-0 rounded-full animate-ping opacity-20" style={{ background: sevColor }} />
                                          </div>
                                          <span className="text-[13.5px] leading-relaxed text-white/90 flex-1 font-bold">{section.value}</span>
                                          {section.severity && (
                                            <span className="text-[8px] font-black px-1.5 py-0.5 rounded uppercase tracking-wider flex-shrink-0"
                                              style={{ background: sevColor, color: '#000' }}>
                                              {section.severity}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}

                            {/* ── Conclusion Section ── */}
                            {others.length > 0 && (
                              <div className="space-y-6">
                                <div className="pt-4 pl-1">
                                  <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-neon/40">Clinical Conclusion</h4>
                                </div>
                                <div className="grid grid-cols-1 gap-3">
                                  {others.map((section, idx) => {
                                    const isAssessment = section.label === 'Assessment';
                                    const isAddedNote = section.label === 'Added Note';
                                    
                                    let cardStyle = "bg-white/[0.02] border-white/[0.06]";
                                    let labelStyle = "text-neon/70";
                                    let valueStyle = "text-white/90";

                                    if (isAssessment) {
                                      cardStyle = "bg-neon/[0.05] border-neon/20 shadow-[0_0_20px_rgba(0,255,163,0.03)]";
                                      labelStyle = "text-neon font-black";
                                      valueStyle = "text-white font-bold text-[15px]";
                                    } else if (isAddedNote) {
                                      cardStyle = "bg-sky/[0.05] border-sky/20";
                                      labelStyle = "text-sky font-black";
                                    }

                                    return (
                                      <div key={idx} className={`rounded-2xl border p-5 transition-all ${cardStyle}`}>
                                        <p className={`text-[9px] font-bold uppercase tracking-[0.2em] mb-2 ${labelStyle}`}>
                                          {section.label}
                                        </p>
                                        <p className={`leading-relaxed text-[13.5px] ${valueStyle}`}>
                                          {section.value}
                                        </p>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="border-t border-white/[0.07] p-6 flex gap-3">
              <button
                onClick={handleDownloadPDF}
                className="flex-1 action-btn flex items-center justify-center gap-2 py-3 text-sm"
              >
                <Download size={14} /> Download PDF
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 ghost-btn py-3 text-sm"
              >
                Close
              </button>
            </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

import { useState, Fragment, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Download, User, Stethoscope, Calendar, Pill, ArrowLeft, ChevronLeft } from 'lucide-react';
import type { Prescription } from '../types';
import { PageHeader } from '../components/PageHeader';

const TIMING_SLOTS = ['Morning', 'Lunch', 'Evening', 'Night'] as const;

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

interface NoteSection {
  label: string;
  value: string;
  isComplaint?: boolean;
  severity?: string;
  duration?: string;
}

/** Parse a doctor note line by line — each Chief Complaint: line becomes its own entry */
function parseDoctorNote(note: string): NoteSection[] {
  if (!note?.trim()) return [];

  const PREFIXES: { prefix: string; label: string }[] = [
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
          // Structured: "Fever | severity:MILD | duration:2 days"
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
          if (existing) {
            existing.value += ' ' + raw;
          } else {
            sections.push({ label, value: raw });
          }
        }
        return;
      }
    }

    // Append unrecognised lines to last section
    if (sections.length > 0) {
      sections[sections.length - 1].value += ' ' + trimmed;
    }
  });

  return sections.filter(s => s.value.trim());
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

interface PrescriptionPreviewPageProps {
  prescription: Prescription | null;
  onBack: () => void;
}

export function PrescriptionPreviewPage({ prescription, onBack }: PrescriptionPreviewPageProps) {
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(new Set());

  // Auto-expand all medication instructions on load
  useEffect(() => {
    if (prescription?.items) {
      const ids = new Set<string>();
      prescription.items.forEach(item => {
        if (item.reason && item.reason.toLowerCase().trim() !== 'as prescribed') {
          ids.add(item.id);
        }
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

  if (!prescription) {
    return (
      <div className="patient-page animate-[page-enter_0.4s_ease-out_forwards] w-full min-h-full flex flex-col items-center justify-center">
        <p className="text-mist text-lg mb-4">No prescription selected.</p>
        <button onClick={onBack} className="action-btn py-2 px-4 flex items-center gap-2">
          <ArrowLeft size={16} /> Go Back
        </button>
      </div>
    );
  }

  const isActive = prescription.status === 'ACTIVE' || prescription.isActive;
  const statusLabel = isActive ? 'Active' : (prescription.status || 'Completed');
  const dateRange = `${fmtDate(prescription.startDate)}${prescription.endDate ? ` → ${fmtDate(prescription.endDate)}` : ''}`;

  const handleDownloadPDF = () => {
    alert("PDF generation is disabled pending system redesign.");
  };

  return (
    <div className="patient-page animate-[page-enter_0.4s_ease-out_forwards] w-full min-h-full flex flex-col bg-ink relative">
      <div className="flex-1 p-6 md:p-8 pb-20">
        <div className="max-w-5xl mx-auto space-y-6">
          
          {/* iOS-style Circular Back Button */}
          <div className="flex justify-start">
            <button 
              onClick={onBack} 
              className="back-button-circular flex items-center justify-center w-12 h-12 rounded-full text-white bg-white/[0.06] border border-white/10 hover:bg-white/[0.12] active:scale-95 transition-all shadow-md"
              aria-label="Go Back"
            >
              <ChevronLeft size={30} />
            </button>
          </div>
          
          {/* Heading */}
          <div className="max-w-full mb-2">
            <h1 className="text-3xl lg:text-4xl font-black text-white tracking-tighter uppercase leading-none">
              {prescription.title || 'Prescription Details'}
            </h1>
            <p className="text-mist text-xs lg:text-sm font-medium opacity-60 mt-2">
              {`Detailed Clinical Record • ${prescription.id}`}
            </p>
          </div>
          
          {/* Header Card */}
          <div className="border border-white/[0.07] bg-white/[0.01] rounded-2xl p-6 md:p-8">
            <div className="flex flex-col md:flex-row justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-neon/70">
                  MEIOSIS PRESCRIPTION
                </p>
                <h3 className="mt-2 text-2xl md:text-[32px] font-bold tracking-tight text-white">
                  {prescription.title || 'Consultation Record'}
                </h3>
              </div>
              <div className="flex flex-col items-start md:items-end gap-2">
                <span className={`rounded-full px-4 py-1.5 text-[11px] font-bold tracking-wide ${
                  isActive
                    ? 'bg-neon/[0.13] text-neon shadow-[0_0_15px_rgba(0,255,163,0.1)]'
                    : 'bg-white/[0.07] text-white/55'
                }`}>
                  {statusLabel}
                </span>
                <span className="text-[12px] font-medium text-mist/65">{dateRange}</span>
              </div>
            </div>
          </div>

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
                      {['MEDICINE', 'DOSE', 'TIMING', 'DURATION', ''].map((h) => (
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
                                {patternLabel(item.frequency)}
                              </span>
                            ) : (item.frequency || item.timing || '—')}
                          </td>
                          <td className="py-3 pr-3 text-white/75">
                            {item.durationDays ? `${item.durationDays} Days` : `${prescription.durationDays || 7} Days`}
                          </td>
                          <td className="py-3 text-right">
                            {item.reason && (
                              <button
                                type="button"
                                onClick={() => toggleNote(item.id)}
                                className="inline-flex h-8 w-8 items-center justify-center text-xl font-bold leading-none text-white/70 transition-colors hover:text-neon"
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
                            <h4 className="text-[11px] font-black uppercase tracking-[0.2em] text-neon/40">Symptom Profile</h4>
                          </div>
                          
                          {/* Flow Line */}
                          <div className="absolute left-[21px] top-[40px] bottom-0 w-[2px] bg-gradient-to-b from-neon/40 via-neon/10 to-transparent z-0" />

                          <div className="space-y-4 relative z-10">
                            {complaints.map((section, idx) => {
                              const isSevere = section.severity === 'SEVERE';
                              const isMild = section.severity === 'MILD';
                              const sevColor = isSevere ? '#EF4444' : isMild ? '#F97316' : '#22C55E';
                              const sevBg = isSevere ? 'rgba(239,68,68,0.08)' : isMild ? 'rgba(249,115,22,0.08)' : 'rgba(255,255,255,0.02)';
                              const sevBorder = isSevere ? 'rgba(239,68,68,0.2)' : isMild ? 'rgba(249,115,22,0.2)' : 'rgba(255,255,255,0.06)';

                              return (
                                <div key={idx} className="rounded-xl border p-4 transition-all hover:scale-[1.01] hover:bg-white/[0.04]" 
                                  style={{ background: sevBg, borderColor: sevBorder }}>
                                  <div className="flex items-center gap-4">
                                    <div className="w-4 h-4 rounded-full border-2 border-ink flex items-center justify-center relative flex-shrink-0" style={{ background: sevColor }}>
                                      <div className="absolute inset-0 rounded-full animate-ping opacity-20" style={{ background: sevColor }} />
                                    </div>
                                    <span className="text-[15px] leading-relaxed text-white/90 flex-1 font-bold tracking-tight">{section.value}</span>
                                    {section.severity && (
                                      <span className="text-[9px] font-black px-2 py-0.5 rounded uppercase tracking-wider flex-shrink-0"
                                        style={{ background: sevColor, color: '#000' }}>
                                        {section.severity}
                                      </span>
                                    )}
                                    {section.duration && (
                                      <span className="text-[11px] text-white/40 font-medium italic flex-shrink-0">{section.duration}</span>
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
                            <h4 className="text-[11px] font-black uppercase tracking-[0.2em] text-neon/40">Clinical Conclusion</h4>
                          </div>
                          <div className="grid grid-cols-1 gap-4">
                            {others.map((section, idx) => {
                              const isAssessment = section.label === 'Assessment';
                              const isAddedNote = section.label === 'Added Note';
                              const isSeverity = section.label === 'Severity';

                              let cardStyle = "bg-white/[0.02] border-white/[0.06]";
                              let labelStyle = "text-neon/70";
                              let valueStyle = "text-white/90";

                              if (isAssessment) {
                                cardStyle = "bg-neon/[0.06] border-neon/20 shadow-[0_0_30px_rgba(0,255,163,0.05)]";
                                labelStyle = "text-neon font-black";
                                valueStyle = "text-white font-bold text-lg";
                              } else if (isAddedNote) {
                                cardStyle = "bg-sky/[0.06] border-sky/20";
                                labelStyle = "text-sky font-black";
                              } else if (isSeverity) {
                                const isHigh = section.value.toUpperCase() === 'SEVERE' || section.value.toUpperCase() === 'HIGH';
                                cardStyle = isHigh ? "bg-rose-500/[0.08] border-rose-500/20" : "bg-white/[0.03] border-white/[0.1]";
                                labelStyle = isHigh ? "text-rose-400 font-black" : "text-mist/60 font-black";
                                valueStyle = isHigh ? "text-rose-400 font-black" : "text-white/80";
                              }

                              return (
                                <div key={idx} className={`rounded-2xl border p-6 transition-all ${cardStyle}`}>
                                  <p className={`text-[10px] font-bold uppercase tracking-[0.25em] mb-3 ${labelStyle}`}>
                                    {section.label}
                                  </p>
                                  <p className={`leading-relaxed ${valueStyle}`}>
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


          {/* Actions */}
          <div className="flex gap-4">
            <button
              onClick={handleDownloadPDF}
              className="flex-1 action-btn flex items-center justify-center gap-2 py-3 text-sm"
            >
              <Download size={14} /> Download PDF
            </button>
          </div>

          {/* Footer Message */}
          <div className="mt-40 pb-16 flex flex-col items-start justify-start opacity-85 w-full">
            <div className="text-[36px] xs:text-[48px] sm:text-[80px] md:text-[110px] lg:text-[130px] font-black text-mist/95 tracking-tighter leading-[1.1] text-left max-w-full">
              <div>we just want you</div>
              <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-4">
                <span>at your best.</span>
                <span className="inline-block align-middle shrink-0 animate-pulse translate-y-[0.02em]">
                  <svg 
                    className="w-[1.1em] h-[1.1em] text-rose-600 fill-current drop-shadow-[0_0_15px_rgba(225,29,72,0.25)]" 
                    viewBox="0 0 24 24" 
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                  </svg>
                </span>
              </div>
            </div>
            
            {/* Thin Divider Line */}
            <div className="w-full h-[1px] bg-white/[0.08] my-6" />

            {/* Brand Name */}
            <p className="text-[22px] sm:text-[30px] font-black tracking-[0.25em] text-white/40 uppercase">
              MEIOSIS
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

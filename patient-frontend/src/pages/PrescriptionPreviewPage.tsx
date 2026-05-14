import { useState, Fragment, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Download, User, Stethoscope, Calendar, Pill, ArrowLeft } from 'lucide-react';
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
            if (p.startsWith('severity:')) severity = p.slice(9);
            if (p.startsWith('duration:')) duration = p.slice(9);
          });
          sections.push({ label, value: text, isComplaint: true, severity, duration });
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
      {/* Fixed Back Button */}
      <div className="absolute top-6 right-6 z-20">
        <button onClick={onBack} className="ghost-btn py-2 px-4 flex items-center gap-2 text-white bg-[#0d1520]/80 backdrop-blur-md rounded-xl border border-white/10 shadow-lg">
          <ArrowLeft size={16} /> Back
        </button>
      </div>

      <div className="flex-1 overflow-y-auto scroll-skin p-6 md:p-8">
        <div className="max-w-5xl mx-auto space-y-6">
          
          {/* Heading */}
          <div className="max-w-[calc(100%-120px)] mb-2">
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
              <div className="grid grid-cols-1 gap-4">
                {parseDoctorNote(prescription.doctorNote).map((section, index) => {
                  if (section.isComplaint) {
                    // Render complaint with its own colored indicator
                    const sevColor = section.severity === 'SEVERE' ? '#EF4444' : section.severity === 'MILD' ? '#F97316' : '#22C55E';
                    return (
                      <div key={index} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                        {index === 0 && (
                          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neon/70 mb-2">Chief Complaint</p>
                        )}
                        <div className="flex items-center gap-3">
                          <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: sevColor, boxShadow: `0 0 6px ${sevColor}66` }} />
                          <span className="text-[14px] leading-relaxed text-white/90 flex-1 font-medium">{section.value}</span>
                          {section.severity && section.severity !== 'LOW' && (
                            <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg flex-shrink-0"
                              style={{ background: section.severity === 'SEVERE' ? 'rgba(239,68,68,0.12)' : 'rgba(249,115,22,0.12)', color: sevColor }}>
                              {section.severity}
                            </span>
                          )}
                          {section.duration && (
                            <span className="text-[11px] text-white/40 italic flex-shrink-0">{section.duration}</span>
                          )}
                        </div>
                      </div>
                    );
                  }
                  return (
                    <div key={index} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neon/70 mb-1">
                        {section.label}
                      </p>
                      <p className={`text-[14px] leading-relaxed ${
                        section.label.trim() === 'Severity' && section.value.toUpperCase() === 'SEVERE'
                          ? 'text-red-400 font-bold'
                          : section.label.trim() === 'Severity' && section.value.toUpperCase() === 'HIGH'
                          ? 'text-orange-400 font-bold'
                          : 'text-white/90'
                      }`}>
                        {section.value}
                      </p>
                    </div>
                  );
                })}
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
        </div>
      </div>
    </div>
  );
}

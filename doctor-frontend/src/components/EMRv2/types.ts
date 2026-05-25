import type { HPNoteSnapshot } from '../../types/Patient';

export interface LabEntry {
  id: string;
  label: string;
  value: string;
  unit?: string;
  status?: 'normal' | 'high' | 'low' | 'critical' | 'PENDING';
}

export interface PrescriptionEntry {
  id: string;
  name: string;
  dose: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
  isActive?: boolean;
}

export interface MedicationEntry {
  id: string;
  name: string;
  dose: string;
  ongoing?: boolean;
}

export interface ComplaintEntry {
  text: string;
  severity?: string;
  duration?: string;
}

export interface AppointmentEntry {
  id: string;
  date: string;
  type: string;
  specialty: string;
  doctor: string;
  metrics: string;
  severity?: 'critical' | 'high' | 'mild' | 'low';
  diagnosis?: string;
  notes?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  durationDays?: number;
  adherenceScore?: number;
  /** Structured array — one entry per chief complaint */
  chiefComplaints?: ComplaintEntry[];
  /** Legacy: single flat string (backward-compat) */
  chiefComplaint?: string;
  symptoms?: string;
  plan?: string;
  vitals?: {
    bloodPressure?: string;
    pulse?: string;
    temperature?: string;
    spo2?: string;
    height?: string;
    weight?: string;
  };
  labs: LabEntry[];
  prescriptions: PrescriptionEntry[];
  medications: MedicationEntry[];
  documentPath?: string;
  isHPNote?: boolean;
  hpNoteData?: HPNoteSnapshot;
  isNote?: boolean;
  noteText?: string;
}



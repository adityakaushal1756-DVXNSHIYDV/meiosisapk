import { useState, useMemo, useEffect, memo } from 'react';
import { 
  FileText, 
  Stethoscope, 
  History, 
  User, 
  Calendar, 
  Search, 
  Filter,
  ChevronDown,
  ChevronUp,
  Brain,
  Activity,
  ClipboardList,
  Heart
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { PrescriptionDetailDrawer } from './PrescriptionDetailDrawer';
import type { PatientProfile, Prescription } from '../types';

interface Prescription3TimelineProps {
  data: PatientProfile;
  darkMode?: boolean;
  onSelectPrescription: (prescription: Prescription) => void;
}

type ClinicalEvent = {
  id: string;
  date: Date;
  displayDate: string;
  type: 'EMR' | 'ADDED_NOTE' | 'HP_NOTE';
  doctor: string;
  specialty: string;
  title: string;
  content: any;
  rawNote?: string;
};

export function Prescription3Timeline({ data, darkMode = true, onSelectPrescription }: Prescription3TimelineProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'EMR' | 'NOTE'>('ALL');
  const [visibleCount, setVisibleCount] = useState(20);
  const [selectedPrescription, setSelectedPrescription] = useState<any>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const events = useMemo(() => {
    const results: ClinicalEvent[] = [];

    // 1. Process Prescriptions (EMR)
    (data.prescriptions || []).forEach(rx => {
      if (rx.doctorNote) {
        const date = new Date(rx.startDate);
        results.push({
          id: rx.id,
          date,
          displayDate: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
          type: 'EMR',
          doctor: rx.doctor?.name || 'Unknown Doctor',
          specialty: rx.doctor?.specialty || 'General Practice',
          title: rx.title || 'Consultation Note',
          content: rx.doctorNote,
          rawNote: rx.doctorNote
        });
      }
    });

    // 2. Process HP Notes
    (data.hpNotes || []).forEach(note => {
      const date = new Date(note.noteDate || note.createdAt);
      const isSimple = !!note.noteData?.isSimpleNote;
      
      results.push({
        id: note.id,
        date,
        displayDate: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
        type: isSimple ? 'ADDED_NOTE' : 'HP_NOTE',
        doctor: note.doctor?.name || 'Unknown Doctor',
        specialty: note.doctor?.specialty || 'General Practice',
        title: isSimple ? 'Clinical Note' : (note.title || 'History & Physical'),
        content: note.noteData || {},
        rawNote: isSimple ? note.noteData?.text : undefined
      });
    });

    return results.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [data]);

  const filteredEvents = useMemo(() => {
    return events.filter(e => {
      const matchesSearch = e.doctor.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                            (typeof e.content === 'string' && e.content.toLowerCase().includes(searchQuery.toLowerCase()));
      
      const matchesFilter = filterType === 'ALL' || 
                           (filterType === 'EMR' && e.type === 'EMR') ||
                           (filterType === 'NOTE' && (e.type === 'ADDED_NOTE' || e.type === 'HP_NOTE'));
      
      return matchesSearch && matchesFilter;
    });
  }, [events, searchQuery, filterType]);

  // Batch loading logic: First 20 immediately, then 10 every second after 5s delay
  useEffect(() => {
    if (visibleCount >= filteredEvents.length) return;

    const initialDelay = setTimeout(() => {
      const interval = setInterval(() => {
        setVisibleCount(prev => {
          if (prev >= filteredEvents.length) {
            clearInterval(interval);
            return prev;
          }
          return prev + 10;
        });
      }, 1000); // Load in batches of 10 every second

      return () => clearInterval(interval);
    }, 5000); // Initial 5s delay

    return () => clearTimeout(initialDelay);
  }, [filteredEvents.length, visibleCount]);

  // Reset visible count when search or filter changes to ensure fresh results
  useEffect(() => {
    setVisibleCount(20);
  }, [searchQuery, filterType]);

  const displayedEvents = useMemo(() => {
    return filteredEvents.slice(0, visibleCount);
  }, [filteredEvents, visibleCount]);

  return (
    <div className={`flex flex-col w-full ${darkMode ? 'text-white' : 'text-slate-900'}`}>
      {/* Header Section (Now inside the scrollable container) */}
      <div className="p-6 pb-2 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-0.5">

          <h1 className="text-3xl font-black text-white tracking-tighter uppercase">Clinical Timeline</h1>
          <p className="text-mist text-xs font-medium opacity-60">EMR, clinical notes, and physical evaluations.</p>
        </div>
      </div>

      {/* Search Bar (Now scrolls with content) */}
      <div className="px-6 mb-12">
        <div className="relative w-full max-w-xl mx-auto">
          <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-neon" />
          <input 
            type="text"
            placeholder="Search notes, doctors, or keywords..."
            className="w-full bg-[#0A1118]/80 backdrop-blur-2xl border border-white/10 rounded-full py-3 pl-12 pr-6 text-sm focus:outline-none focus:border-neon/40 transition-all focus:bg-[#0A1118]/95 shadow-[0_20px_50px_rgba(0,0,0,0.5)] text-white placeholder:text-mist/30 tracking-tight"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Timeline Container */}
        <div className="max-w-6xl mx-auto space-y-16 lg:space-y-24 relative px-4 md:px-8">
          {/* The Spine - Now inside the relative container for perfect alignment */}
          <div className="absolute left-[23px] lg:left-[calc(50%-15px)] lg:-translate-x-1/2 top-0 bottom-0 w-[2px] bg-gradient-to-b from-neon/40 via-neon/10 to-transparent z-0" />
          
          {displayedEvents.length > 0 ? (
            displayedEvents.map((event, idx) => (
              <TimelineItem 
                key={event.id} 
                event={event} 
                index={idx} 
                isLeft={idx % 2 === 0} 
                onOpenPrescription={(id) => {
                  const rx = data.prescriptions?.find(p => p.id === id);
                  if (rx) {
                    onSelectPrescription(rx);
                  }
                }}
              />
            ))
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center opacity-40">
              <ClipboardList className="w-12 h-12 mb-4" />
              <p className="text-lg font-medium">No clinical records found</p>
              <p className="text-sm">Try adjusting your search query</p>
            </div>
          )}
          
          {/* Loading Indicator for batches */}
          {visibleCount < filteredEvents.length && (
            <div className="flex justify-center py-10">
              <div className="flex items-center gap-3 px-4 py-2 rounded-full bg-white/5 border border-white/10">
                <div className="w-4 h-4 border-2 border-neon border-t-transparent rounded-full animate-spin" />
                <span className="text-[10px] font-bold text-mist uppercase tracking-widest">Loading history...</span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
}

// Memoized TimelineItem for performance
const TimelineItem = memo(({ event, index, isLeft, onOpenPrescription }: { event: ClinicalEvent; index: number; isLeft: boolean; onOpenPrescription: (id: string) => void }) => {
  const [expanded, setExpanded] = useState(false);

  const getIcon = () => {
    switch (event.type) {
      case 'EMR': return <Heart className="w-4 h-4" />;
      case 'ADDED_NOTE': return <FileText className="w-4 h-4" />;
      case 'HP_NOTE': return <Stethoscope className="w-4 h-4" />;
    }
  };

  const getColor = () => {
    switch (event.type) {
      case 'EMR': return 'text-neon border-neon/40 bg-[#0A1118] shadow-[0_0_20px_rgba(82,255,157,0.15)]';
      case 'ADDED_NOTE': return 'text-amber-400 border-amber-400/40 bg-[#0A1118] shadow-[0_0_20px_rgba(251,191,36,0.15)]';
      case 'HP_NOTE': return 'text-sky border-sky/40 bg-[#0A1118] shadow-[0_0_20px_rgba(56,189,248,0.15)]';
    }
  };

  const getBadgeText = () => {
    switch (event.type) {
      case 'EMR': return 'Doctor Consultation';
      case 'ADDED_NOTE': return 'Clinical Note';
      case 'HP_NOTE': return 'History & Physical';
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -100px 0px" }}
      transition={{ duration: 0.4, delay: Math.min(index * 0.05, 0.3) }}
      className={`relative flex flex-col lg:flex-row items-center gap-6 lg:gap-10 ${isLeft ? 'lg:flex-row' : 'lg:flex-row-reverse'}`}
    >
      {/* Desktop Side Info: Date & Doctor */}
      <div className={`hidden lg:flex flex-col w-1/2 ${isLeft ? 'items-end text-right' : 'items-start text-left'}`}>
        <span className="text-xs font-bold text-mist/60 uppercase tracking-widest mb-1">{event.displayDate}</span>
        <h4 className="text-lg font-bold text-white tracking-tight">
          {event.doctor.startsWith('Dr.') ? event.doctor : `Dr. ${event.doctor}`}
        </h4>
        <span className="text-[10px] font-medium text-mist uppercase tracking-widest opacity-60">{event.specialty}</span>
      </div>

      {/* Marker / Icon - Perfectly centered on the Spine */}
      <div className="lg:static absolute left-[-14px] lg:left-auto z-20 shrink-0 top-0 lg:top-auto">
        <div className={`w-11 h-11 lg:w-12 lg:h-12 rounded-2xl border-2 border-[#1A252F] flex items-center justify-center shadow-2xl transition-transform hover:scale-110 ${getColor()}`}>
          {getIcon()}
        </div>
        {/* Visual Connectors (Desktop) */}
        <div className={`absolute top-1/2 -translate-y-1/2 h-[1px] bg-white/10 hidden lg:block ${isLeft ? 'left-full w-4 lg:w-6' : 'right-full w-4 lg:w-6'}`} />
      </div>

      {/* Content Card */}
      <div className="w-full lg:w-1/2 pl-16 lg:pl-0">
        <div 
          className={`glass-card p-5 md:p-6 border transition-all duration-300 hover:border-white/20 group cursor-pointer ${
            expanded ? 'border-white/20 ring-1 ring-white/10 shadow-2xl bg-white/[0.03]' : 'border-white/5 shadow-lg'
          }`}
          onClick={() => {
            if (event.type === 'EMR') {
              onOpenPrescription(event.id);
            } else {
              setExpanded(!expanded);
            }
          }}
        >
          {/* Mobile Metadata */}
          <div className="flex lg:hidden justify-between items-start mb-4 border-b border-white/5 pb-3">
            <div>
              <span className="text-[10px] font-bold text-mist/60 uppercase tracking-widest block">{event.displayDate}</span>
              <h4 className="text-sm font-bold text-white">
                {event.doctor.startsWith('Dr.') ? event.doctor : `Dr. ${event.doctor}`}
              </h4>
            </div>
            {expanded ? <ChevronUp className="w-4 h-4 text-mist" /> : <ChevronDown className="w-4 h-4 text-mist" />}
          </div>

          <div className="flex items-center gap-2 mb-3">
            <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-widest border ${getColor()}`}>
              {getBadgeText()}
            </span>
            <div className="h-[1px] flex-1 bg-white/5" />
            <div className="hidden lg:block">
               {expanded ? <ChevronUp className="w-4 h-4 text-mist" /> : <ChevronDown className="w-4 h-4 text-mist" />}
            </div>
          </div>

          <h3 className="text-lg md:text-xl font-bold text-white mb-4 group-hover:text-neon transition-colors leading-tight">{event.title}</h3>

          <div className={`relative overflow-hidden transition-all duration-500 ${expanded ? 'max-h-[2000px]' : 'max-h-[120px]'}`}>
            {!expanded && <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-ink/90 to-transparent z-10" />}
            
            <div className="text-sm text-mist/90 leading-relaxed whitespace-pre-wrap">
              {renderContent(event)}
            </div>
          </div>

          {expanded && event.type === 'EMR' && (
             <div className="mt-6 pt-6 border-t border-white/5 flex flex-wrap gap-4">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/5">
                   <Activity className="w-3.5 h-3.5 text-neon" />
                   <span className="text-[10px] font-bold text-mist uppercase tracking-widest">Clinical Record</span>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/5">
                   <Brain className="w-3.5 h-3.5 text-sky" />
                   <span className="text-[10px] font-bold text-mist uppercase tracking-widest">Meiosis Verified</span>
                </div>
             </div>
          )}
        </div>
      </div>
    </motion.div>
  );
});

function renderContent(event: ClinicalEvent) {
  if (event.type === 'EMR' || event.type === 'ADDED_NOTE') {
    return event.rawNote || 'No content provided.';
  }

  if (event.type === 'HP_NOTE') {
    const data = event.content;
    return (
      <div className="space-y-4">
        {data.chiefComplaint && (
          <div>
            <span className="text-[10px] font-bold text-neon uppercase tracking-widest block mb-1">Chief Complaint</span>
            <p className="text-sm text-white italic">"{data.chiefComplaint}"</p>
          </div>
        )}
        {data.historyOfPresentIllness && (
          <div>
            <span className="text-[10px] font-bold text-sky uppercase tracking-widest block mb-1">History of Present Illness</span>
            <p className="text-sm">{data.historyOfPresentIllness}</p>
          </div>
        )}
        {data.assessment && (
          <div>
            <span className="text-[10px] font-bold text-amber-400 uppercase tracking-widest block mb-1">Assessment</span>
            <p className="text-sm">{data.assessment}</p>
          </div>
        )}
        {data.plan && (
          <div className="bg-white/5 p-3 rounded-xl border border-white/10">
            <span className="text-[10px] font-bold text-white uppercase tracking-widest block mb-2 border-b border-white/10 pb-1">Clinical Plan</span>
            <p className="text-sm">{data.plan}</p>
          </div>
        )}
      </div>
    );
  }

  return 'No content available.';
}

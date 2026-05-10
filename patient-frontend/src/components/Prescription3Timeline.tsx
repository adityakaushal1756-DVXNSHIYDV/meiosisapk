import { useState, useMemo } from 'react';
import { 
  StickyNote, 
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
  ClipboardList
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import type { PatientProfile } from '../types';

interface Prescription3TimelineProps {
  data: PatientProfile;
  darkMode?: boolean;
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

export function Prescription3Timeline({ data, darkMode = true }: Prescription3TimelineProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'ALL' | 'EMR' | 'NOTE'>('ALL');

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

  const filteredEvents = events.filter(e => {
    const matchesSearch = e.doctor.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (typeof e.content === 'string' && e.content.toLowerCase().includes(searchQuery.toLowerCase()));
    
    const matchesFilter = filterType === 'ALL' || 
                         (filterType === 'EMR' && e.type === 'EMR') ||
                         (filterType === 'NOTE' && (e.type === 'ADDED_NOTE' || e.type === 'HP_NOTE'));
    
    return matchesSearch && matchesFilter;
  });

  return (
    <div className={`flex flex-col h-full w-full ${darkMode ? 'text-white' : 'text-slate-900'}`}>
      {/* Header & Filters */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-8 px-6 pt-2">
        <div className="relative flex-1 w-full max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-mist/50" />
          <input 
            type="text"
            placeholder="Search notes, doctors, or keywords..."
            className="w-full bg-white/5 border border-white/10 rounded-2xl py-2.5 pl-10 pr-4 text-sm focus:outline-none focus:border-neon/50 transition-colors"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        
        <div className="flex items-center gap-2 bg-white/5 p-1 rounded-2xl border border-white/10">
          {(['ALL', 'EMR', 'NOTE'] as const).map(type => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              className={`px-4 py-1.5 rounded-xl text-[10px] font-bold tracking-widest uppercase transition-all ${
                filterType === type 
                ? 'bg-neon text-ink shadow-[0_0_15px_rgba(82,255,157,0.3)]' 
                : 'text-mist/60 hover:text-white'
              }`}
            >
              {type === 'NOTE' ? 'Notes' : type}
            </button>
          ))}
        </div>
      </div>

      {/* Timeline Container */}
      <div className="flex-1 overflow-y-auto px-4 md:px-6 pb-20 scroll-skin relative">
        {/* The Spine - Hidden on very small, then left-aligned on mobile, then centered on large screens */}
        <div className="absolute left-8 lg:left-1/2 lg:-translate-x-1/2 top-0 bottom-0 w-[1px] bg-gradient-to-b from-neon/40 via-neon/10 to-transparent" />
        
        <div className="max-w-5xl mx-auto space-y-10 lg:space-y-12 relative pt-8">
          {filteredEvents.length > 0 ? (
            filteredEvents.map((event, idx) => (
              <TimelineItem key={event.id} event={event} index={idx} isLeft={idx % 2 === 0} />
            ))
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center opacity-40">
              <ClipboardList className="w-12 h-12 mb-4" />
              <p className="text-lg font-medium">No clinical records found</p>
              <p className="text-sm">Try adjusting your filters or search query</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TimelineItem({ event, index, isLeft }: { event: ClinicalEvent; index: number; isLeft: boolean }) {
  const [expanded, setExpanded] = useState(false);

  const getIcon = () => {
    switch (event.type) {
      case 'EMR': return <Stethoscope className="w-4 h-4 lg:w-5 lg:h-5" />;
      case 'ADDED_NOTE': return <StickyNote className="w-4 h-4 lg:w-5 lg:h-5" />;
      case 'HP_NOTE': return <History className="w-4 h-4 lg:w-5 lg:h-5" />;
    }
  };

  const getColor = () => {
    switch (event.type) {
      case 'EMR': return 'text-neon border-neon/40 bg-neon/10 shadow-[0_0_15px_rgba(82,255,157,0.15)]';
      case 'ADDED_NOTE': return 'text-amber-400 border-amber-400/40 bg-amber-400/10 shadow-[0_0_15px_rgba(251,191,36,0.15)]';
      case 'HP_NOTE': return 'text-sky border-sky/40 bg-sky/10 shadow-[0_0_15px_rgba(56,189,248,0.15)]';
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
      initial={{ opacity: 0, x: isLeft ? -20 : 20 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.6, delay: index * 0.1, ease: "easeOut" }}
      className={`relative flex flex-col lg:flex-row items-center gap-6 lg:gap-8 ${isLeft ? 'lg:flex-row' : 'lg:flex-row-reverse'}`}
    >
      {/* Side Info (Desktop Only) */}
      <div className={`hidden lg:flex flex-col w-1/2 ${isLeft ? 'items-end text-right' : 'items-start text-left'}`}>
        <span className="text-[10px] font-bold text-mist/50 uppercase tracking-widest mb-1">{event.displayDate}</span>
        <h4 className="text-base font-bold text-white tracking-tight leading-tight">Dr. {event.doctor}</h4>
        <span className="text-[9px] font-semibold text-neon uppercase tracking-[0.2em]">{event.specialty}</span>
      </div>

      {/* Center Marker - Repositioned for Mobile */}
      <div className="absolute left-0 lg:static lg:shrink-0 z-20">
        <div className={`w-8 h-8 lg:w-11 lg:h-11 rounded-xl lg:rounded-2xl border border-ink flex items-center justify-center transition-all duration-500 hover:scale-110 ${getColor()}`}>
          {getIcon()}
        </div>
        {/* Connection lines for desktop */}
        <div className={`absolute top-1/2 -translate-y-1/2 h-[1px] bg-white/10 hidden lg:block ${isLeft ? 'left-full w-4' : 'right-full w-4'}`} />
      </div>

      {/* Content Card */}
      <div className="w-full pl-12 lg:pl-0 lg:w-1/2">
        <div 
          className={`glass-card p-4 lg:p-6 border transition-all duration-500 group cursor-pointer ${
            expanded 
            ? 'border-white/20 ring-1 ring-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.5)] bg-white/[0.04]' 
            : 'border-white/5 bg-white/[0.02] hover:bg-white/[0.04] hover:border-white/10'
          }`}
          onClick={() => setExpanded(!expanded)}
        >
          {/* Mobile Metadata - Shown inside card for compact feel */}
          <div className="flex lg:hidden justify-between items-start mb-4 border-b border-white/5 pb-3">
            <div className="space-y-0.5">
              <span className="text-[9px] font-bold text-mist/40 uppercase tracking-[0.2em] block">{event.displayDate}</span>
              <h4 className="text-sm font-black text-white tracking-tight">Dr. {event.doctor}</h4>
              <span className="text-[9px] font-bold text-neon uppercase tracking-widest block opacity-70">{event.specialty}</span>
            </div>
            <div className="h-6 w-[1px] bg-white/10 mx-2" />
            <div className="text-right">
               <span className={`px-2 py-0.5 rounded-md text-[8px] font-black uppercase tracking-widest border whitespace-nowrap ${getColor()}`}>
                 {event.type}
               </span>
            </div>
          </div>

          <div className="flex items-center gap-2 mb-2 lg:mb-3">
            <span className={`hidden lg:inline-block px-2 py-0.5 rounded-md text-[8px] lg:text-[9px] font-bold uppercase tracking-widest border ${getColor()}`}>
              {getBadgeText()}
            </span>
            <div className="h-[1px] flex-1 bg-white/5" />
            {expanded ? <ChevronUp className="w-4 h-4 text-mist" /> : <ChevronDown className="w-4 h-4 text-mist" />}
          </div>

          <h3 className="text-base lg:text-xl font-bold text-white mb-3 lg:mb-4 group-hover:text-neon transition-colors leading-tight">{event.title}</h3>

          <div className={`relative overflow-hidden transition-all duration-500 ${expanded ? 'max-h-[2000px]' : 'max-h-[80px] lg:max-h-[120px]'}`}>
            {!expanded && <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-ink/90 to-transparent z-10" />}
            
            <div className="text-xs lg:text-sm text-mist/80 leading-relaxed whitespace-pre-wrap">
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
}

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

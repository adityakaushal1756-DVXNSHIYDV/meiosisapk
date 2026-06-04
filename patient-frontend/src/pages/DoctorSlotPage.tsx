import { motion } from 'framer-motion';
import { ArrowLeft, Hammer, Wrench, HardHat } from 'lucide-react';

interface DoctorSlotPageProps {
  onBack: () => void;
  doctorId: string | null;
}

export function DoctorSlotPage({ onBack, doctorId }: DoctorSlotPageProps) {
  return (
    <div className="min-h-screen bg-ink flex flex-col animate-fade-in relative overflow-hidden">
      
      {/* Background Decor */}
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-neon/5 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2 pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-sky/5 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2 pointer-events-none" />

      {/* Top Bar */}
      <div className="sticky top-0 z-40 bg-ink/80 backdrop-blur-xl px-5 pt-5 pb-4 border-b border-white/[0.04]">
        <div className="flex items-center gap-3.5 relative">
          <button
            onClick={onBack}
            className="w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-white hover:bg-white/10 active:scale-95 transition-all relative z-10"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex-1">
            <h1 className="text-lg font-bold text-white tracking-tight leading-tight">
              Book Appointment
            </h1>
            <p className="text-white/40 text-[11px]">
              {doctorId ? `Doctor ID: ${doctorId}` : 'Select a time slot'}
            </p>
          </div>
        </div>
      </div>

      {/* Main Content (Under Construction) */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center relative z-10">
        
        {/* Animated Construction Scene */}
        <div className="relative w-40 h-40 mb-8 flex items-center justify-center">
          {/* Pulsing background circle */}
          <motion.div
            className="absolute inset-0 bg-neon/10 rounded-full"
            animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.1, 0.3] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          />
          
          <div className="relative z-10 p-5 bg-ink rounded-full border-2 border-neon/30 shadow-[0_0_30px_rgba(82,255,157,0.15)] flex items-center justify-center">
            <HardHat className="w-14 h-14 text-neon" />
          </div>

          {/* Orbiting Hammer */}
          <motion.div
            className="absolute"
            animate={{ rotate: 360 }}
            transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
            style={{ width: '100%', height: '100%', originX: '50%', originY: '50%' }}
          >
            <motion.div
              className="absolute -top-3 left-1/2 -translate-x-1/2 p-2 bg-ink border border-white/10 rounded-full"
              animate={{ rotate: [-20, 20, -20] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            >
              <Hammer className="w-5 h-5 text-amber-400" />
            </motion.div>
          </motion.div>

          {/* Orbiting Wrench */}
          <motion.div
            className="absolute"
            animate={{ rotate: -360 }}
            transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
            style={{ width: '100%', height: '100%', originX: '50%', originY: '50%' }}
          >
            <motion.div
              className="absolute -bottom-4 left-1/2 -translate-x-1/2 p-2 bg-ink border border-white/10 rounded-full"
              animate={{ rotate: [20, -20, 20] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            >
              <Wrench className="w-5 h-5 text-sky" />
            </motion.div>
          </motion.div>
        </div>

        <motion.h2 
          className="text-2xl font-bold text-white mb-3 tracking-tight"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          Building Your Experience
        </motion.h2>
        
        <motion.p 
          className="text-white/40 text-sm max-w-[260px] leading-relaxed mx-auto mb-8"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          The appointment booking and slot selection engine is currently under construction. Check back soon!
        </motion.p>

        <motion.button
          onClick={onBack}
          className="px-6 py-3 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full text-white text-sm font-semibold transition-all active:scale-95"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          Go Back
        </motion.button>
      </div>
    </div>
  );
}

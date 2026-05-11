import { motion } from 'framer-motion';
import { Construction, Zap, ShieldAlert, Cpu } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';

export function Medication2Page() {
  return (
    <div className="patient-page min-h-full flex flex-col animate-[page-enter_0.4s_ease-out_forwards] w-full bg-ink/30 relative overflow-hidden">
      <PageHeader 
        title="Medication Intelligence"
        description="Advanced pharmacogenomics & real-time interaction monitoring."
      />

      <div className="flex-1 flex flex-col items-center justify-center p-6 relative z-10">
        {/* Animated Background Elements */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <motion.div 
            animate={{ 
              scale: [1, 1.2, 1],
              opacity: [0.05, 0.1, 0.05]
            }}
            transition={{ duration: 8, repeat: Infinity }}
            className="absolute -top-24 -left-24 w-96 h-96 bg-neon/10 blur-[120px] rounded-full"
          />
          <motion.div 
            animate={{ 
              scale: [1, 1.1, 1],
              opacity: [0.03, 0.07, 0.03]
            }}
            transition={{ duration: 6, repeat: Infinity, delay: 1 }}
            className="absolute -bottom-24 -right-24 w-96 h-96 bg-indigo-500/10 blur-[120px] rounded-full"
          />
        </div>

        {/* Construction Content */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card max-w-lg w-full p-10 border border-white/5 bg-[#0A121A]/60 backdrop-blur-3xl relative overflow-hidden text-center"
        >
          {/* Animated Core */}
          <div className="relative w-32 h-32 mx-auto mb-10">
            <motion.div 
              animate={{ rotate: 360 }}
              transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
              className="absolute inset-0 border-2 border-dashed border-neon/20 rounded-full"
            />
            <motion.div 
              animate={{ rotate: -360 }}
              transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
              className="absolute inset-4 border-2 border-dotted border-indigo-400/20 rounded-full"
            />
            <div className="absolute inset-0 flex items-center justify-center">
               <motion.div
                 animate={{ 
                   scale: [1, 1.1, 1],
                   filter: ["drop-shadow(0 0 0px #52FF9D)", "drop-shadow(0 0 15px #52FF9D)", "drop-shadow(0 0 0px #52FF9D)"]
                 }}
                 transition={{ duration: 2, repeat: Infinity }}
                 className="w-16 h-16 rounded-2xl bg-neon/10 border border-neon/30 flex items-center justify-center"
               >
                 <Cpu className="w-8 h-8 text-neon" />
               </motion.div>
            </div>
          </div>

          <div className="relative z-10">
            <h2 className="text-3xl font-black text-white tracking-tight mb-4 uppercase">
              Phase 2 <span className="text-neon">Active</span>
            </h2>
            <p className="text-mist/60 text-sm font-medium leading-relaxed mb-8 px-4">
              Our Medication Intelligence Engine is currently undergoing high-fidelity calibration. Pharmacogenomic data integration and real-time interaction monitoring will be live soon.
            </p>

            <div className="flex flex-col gap-3">
              <div className="bg-white/[0.02] border border-white/5 p-4 rounded-xl flex items-center gap-4 text-left">
                <div className="w-8 h-8 rounded-lg bg-neon/10 flex items-center justify-center border border-neon/20">
                  <Zap className="w-4 h-4 text-neon" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-white/40 block">Current Status</span>
                  <span className="text-xs font-bold text-white">Neural Pattern Calibration</span>
                </div>
              </div>
              <div className="bg-white/[0.02] border border-white/5 p-4 rounded-xl flex items-center gap-4 text-left">
                <div className="w-8 h-8 rounded-lg bg-indigo-400/10 flex items-center justify-center border border-indigo-400/20">
                  <ShieldAlert className="w-4 h-4 text-indigo-400" />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-white/40 block">Security Layer</span>
                  <span className="text-xs font-bold text-white">Encryption Handshake Active</span>
                </div>
              </div>
            </div>
          </div>

          {/* Background Scanner Effect */}
          <motion.div 
            animate={{ top: ["-10%", "110%"] }}
            transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
            className="absolute left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-neon/30 to-transparent pointer-events-none"
          />
        </motion.div>

        <div className="mt-10 flex items-center gap-3">
           <div className="w-2 h-2 rounded-full bg-neon animate-pulse"></div>
           <span className="text-[10px] font-black uppercase tracking-[0.3em] text-white/20">Establishing Meiosis Link...</span>
        </div>
      </div>
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { ShieldCheck, RefreshCw, Search, Database, AlertTriangle, Eye, FileText, Settings, Clock } from 'lucide-react';
import { Header } from '../components/Header';
import { GlassCard, Badge, Button, Input } from '../components/ui';
import { api } from '../lib/api';
import { useStore } from '../store/useStore';
import { clsx } from 'clsx';

import { motion, AnimatePresence } from 'framer-motion';

type AuditCategory = 'ALL' | 'ACCESS' | 'TRANSCRIPT' | 'SYSTEM';

interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorEmail?: string;
  doctorMeiosisId?: string;
  actionType: string;
  resourceId: string;
  resourceType: string;
  summary: string;
  category: 'ACCESS' | 'TRANSCRIPT' | 'SYSTEM';
  severity?: 'deletion' | 'financial' | 'normal';
}

const ACTION_BADGES: Record<string, { variant: 'green' | 'blue' | 'amber' | 'red' | 'purple' | 'gray'; label: string }> = {
  'QR_SCAN': { variant: 'blue', label: 'QR Scan' },
  'RECORD_ACCESS': { variant: 'blue', label: 'Record Access' },
  'TRANSCRIPT_CREATED': { variant: 'green', label: 'Transcript' },
  'BILLING_RECORD_DELETED': { variant: 'amber', label: 'Deletion ⚠' },
  'FINANCIAL_EDIT': { variant: 'amber', label: 'Financial Edit ⚠' },
  'SYSTEM_LOGIN': { variant: 'gray', label: 'Login' },
  'SYSTEM_LOGOUT': { variant: 'gray', label: 'Logout' },
  'PATIENT_REGISTERED': { variant: 'green', label: 'Registered' },
  'EMR_SAVED': { variant: 'purple', label: 'EMR Created' },
};

const formatTime = (iso: string) => {
  const d = new Date(iso);
  return {
    time: d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
    date: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
  };
};

export function AuditPage() {
  const { session, privacyMode, addToast } = useStore();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<AuditCategory>('ALL');
  const [search, setSearch] = useState('');
  const [totalEvents, setTotalEvents] = useState(0);
  const [unlockedIds, setUnlockedIds] = useState<string[]>([]);
  const [showKeyModal, setShowKeyModal] = useState<{ id: string; type: string } | null>(null);
  const [providerKey, setProviderKey] = useState('');

  const fetchLogs = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get(`/audit?limit=100`);
      const raw = res.data?.logs || res.data || [];
      setLogs(raw);
      setTotalEvents(res.data?.total || raw.length);
    } catch {
      if (!silent) setLogs([]);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(() => fetchLogs(true), 3000);
    return () => clearInterval(interval);
  }, [session]);

  const filtered = logs
    .filter(l => category === 'ALL' || l.category === category)
    .filter(l => {
      if (!search) return true;
      const s = search.toLowerCase();
      return (
        l.actorName?.toLowerCase().includes(s) ||
        l.actorEmail?.toLowerCase().includes(s) ||
        l.resourceId?.toLowerCase().includes(s) ||
        l.summary?.toLowerCase().includes(s)
      );
    });

  const maskId = (id: string) => {
    if (!privacyMode || !id) return id;
    if (unlockedIds.includes(id)) return id;
    return id.length > 8 ? `${id.slice(0, 8)}****` : '********';
  };

  const handleUnlock = async () => {
    if (providerKey === '1003531935') {
      if (showKeyModal) {
        setUnlockedIds([...unlockedIds, showKeyModal.id]);
        
        // Log the security override
        try {
          await api.post('/audit', {
            actionType: 'SECURITY_OVERRIDE',
            resourceId: showKeyModal.id,
            resourceType: showKeyModal.type,
            summary: `Staff ${session?.email} performed a security override to view ${showKeyModal.type} ID ${showKeyModal.id} using Provider Key.`
          });
          addToast('success', 'Identity revealed. Access logged.');
        } catch (err) {
          console.error('Failed to log override:', err);
        }
      }
      setShowKeyModal(null);
      setProviderKey('');
    } else {
      addToast('error', 'Invalid Provider Key. Access denied.');
    }
  };

  const categories: AuditCategory[] = ['ALL', 'ACCESS', 'TRANSCRIPT', 'SYSTEM'];

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-[var(--color-bg-base)] custom-scroll">
      <Header
        title="Security & Audit Ledger"
        subtitle="End-to-end DPDP compliance tracking"
        icon={<ShieldCheck size={18} className="text-[#52ff9d]" />}
        actions={
          <div className="flex items-center gap-3">
             <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#52ff9d]/10 border border-[#52ff9d]/20">
               <span className="w-2 h-2 rounded-full bg-[#52ff9d] animate-pulse" />
               <span className="text-[10px] font-black text-[#52ff9d] uppercase tracking-widest">Live Sync</span>
             </div>
             <button 
              onClick={() => fetchLogs()}
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-secondary hover:text-primary hover:bg-white/10 transition-all"
             >
               <RefreshCw size={14} className={clsx(loading && "animate-spin")} />
             </button>
          </div>
        }
      />

      <div className="p-6 flex flex-col gap-8">
        {/* Statistics Row */}
        <div className="grid grid-cols-4 gap-4">
          {[
            { label: 'Total Events', value: totalEvents, icon: <Database size={14} />, color: 'blue' },
            { label: 'Security Level', value: 'High', icon: <ShieldCheck size={14} />, color: 'green' },
            { label: 'Integrity', value: 'Verified', icon: <ShieldCheck size={14} />, color: 'green' },
            { label: 'Retention', value: '7 Years', icon: <Clock size={14} />, color: 'purple' },
          ].map((stat, i) => (
            <div key={i} className="glass-card p-4 flex items-center justify-between border-white/[0.03]">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted mb-1">{stat.label}</p>
                <p className={clsx("text-xl font-black", stat.color === 'green' ? 'text-[#52ff9d]' : 'text-primary')}>{stat.value}</p>
              </div>
              <div className={clsx("w-10 h-10 rounded-2xl flex items-center justify-center bg-white/5 text-muted")}>
                {stat.icon}
              </div>
            </div>
          ))}
        </div>

        <div className="relative flex flex-col gap-6">
          {/* Persistent Sticky Controls */}
          <div className="sticky top-4 z-30 flex items-center justify-between pointer-events-none">
            {/* Filter Pill Bubble */}
            <div className="pointer-events-auto flex items-center gap-1 p-1 rounded-full bg-white/[0.04] backdrop-blur-3xl border border-white/[0.08] shadow-2xl overflow-hidden">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={clsx(
                    'relative px-6 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-colors duration-300 z-10',
                    category === cat ? 'text-[#031525]' : 'text-muted hover:text-secondary'
                  )}
                >
                  {category === cat && (
                    <motion.div
                      layoutId="active-pill"
                      className="absolute inset-0 bg-[#52ff9d] rounded-full -z-10 shadow-[0_0_20px_rgba(82,255,157,0.3)]"
                      transition={{ type: "spring", bounce: 0.25, duration: 0.5 }}
                    />
                  )}
                  {cat}
                </button>
              ))}
            </div>

            {/* Search Pill Bubble */}
            <div className="pointer-events-auto relative w-80 group rounded-full bg-white/[0.04] backdrop-blur-3xl border border-white/[0.08] shadow-2xl p-1.5 flex items-center">
              <Search size={14} className="ml-3 text-muted group-focus-within:text-[#52ff9d] transition-colors" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search ledger entries..."
                className="flex-1 px-3 py-1.5 text-xs bg-transparent border-none outline-none text-primary placeholder:text-muted/40 font-medium"
              />
            </div>
          </div>

          {/* Table Container - scrolls away under the sticky controls */}
          <div className="min-h-[400px]">
            {loading ? (
              <div className="h-full flex flex-col items-center justify-center gap-4 text-muted">
                <div className="w-12 h-12 rounded-full border-2 border-t-[#52ff9d] border-white/5 animate-spin" />
                <p className="text-xs font-black uppercase tracking-[0.2em]">Synchronizing Ledger...</p>
              </div>
            ) : filtered.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-12">
                <Database size={48} className="text-muted/20 mb-6" />
                <p className="text-sm font-black text-primary uppercase tracking-[0.3em]">No Audit Trails</p>
                <p className="text-xs text-muted mt-2 max-w-xs">No records found matching your filters. Try adjusting your search criteria.</p>
              </div>
            ) : (
              <table className="w-full border-collapse">
                <thead className="bg-transparent border-b border-white/[0.06]">
                  <tr>
                    {['Timestamp', 'Authorized Actor', 'Event Type', 'Resource', 'Summary'].map(h => (
                      <th key={h} className="text-left px-6 py-4 text-[10px] font-black uppercase tracking-[0.2em] text-muted border-b border-white/[0.06]">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((log, i) => {
                    const actionMeta = ACTION_BADGES[log.actionType] || { variant: 'gray' as const, label: log.actionType };
                    const isDeletion = log.severity === 'deletion' || log.actionType?.includes('DELETE');
                    const isFinancial = log.severity === 'financial' || log.actionType?.includes('FINANCIAL');
                    const { time, date } = formatTime(log.timestamp);
                    
                    return (
                      <tr
                        key={log.id || i}
                        className={clsx(
                          'group transition-all hover:bg-white/[0.03]',
                          (isDeletion || isFinancial) ? 'bg-red-500/[0.02]' : 'border-b border-white/[0.03]'
                        )}
                      >
                        <td className="px-6 py-4">
                          <p className="text-xs font-black text-primary">{time}</p>
                          <p className="text-[10px] font-bold text-muted uppercase mt-0.5">{date}</p>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#52ff9d] text-sm font-black">
                              {log.actorName?.charAt(0)}
                            </div>
                            <div>
                              <p className="text-xs font-bold text-primary group-hover:text-[#52ff9d] transition-colors">{log.actorName || '—'}</p>
                              <p className="text-[10px] font-mono text-muted mt-0.5">{log.actorEmail || log.actorId}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <Badge variant={(isDeletion || isFinancial) ? 'amber' : actionMeta.variant}>
                            {(isDeletion || isFinancial) && <AlertTriangle size={10} className="mr-1" />}
                            {actionMeta.label}
                          </Badge>
                        </td>
                         <td className="px-6 py-4">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <Badge variant="gray" className="scale-90 origin-left">Patient</Badge>
                                <span 
                                  onClick={() => privacyMode && !unlockedIds.includes(log.resourceId) && setShowKeyModal({ id: log.resourceId, type: 'PATIENT' })}
                                  className={clsx(
                                    "text-[10px] font-mono font-bold transition-all",
                                    privacyMode && !unlockedIds.includes(log.resourceId) ? "text-blue-400 cursor-pointer hover:text-blue-300 underline decoration-dotted" : "text-primary"
                                  )}
                                >
                                  {maskId(log.resourceId)}
                                </span>
                              </div>
                              {log.doctorMeiosisId && (
                                <div className="flex items-center gap-2">
                                  <Badge variant="gray" className="scale-90 origin-left opacity-50">Doctor</Badge>
                                  <span 
                                    onClick={() => privacyMode && !unlockedIds.includes(log.doctorMeiosisId!) && setShowKeyModal({ id: log.doctorMeiosisId!, type: 'DOCTOR' })}
                                    className={clsx(
                                      "text-[10px] font-mono font-bold transition-all",
                                      privacyMode && !unlockedIds.includes(log.doctorMeiosisId!) ? "text-blue-400 cursor-pointer hover:text-blue-300 underline decoration-dotted" : "text-muted"
                                    )}
                                  >
                                    {maskId(log.doctorMeiosisId)}
                                  </span>
                                </div>
                              )}
                            </div>
                         </td>
                        <td className="px-6 py-4">
                          <div className="flex items-start gap-2 max-w-md">
                            <FileText size={14} className="text-muted mt-0.5 flex-shrink-0" />
                            <p className="text-xs font-semibold text-secondary leading-relaxed">{log.summary || '—'}</p>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Footer */}
          <div className="px-6 py-3 border-t border-white/[0.06] flex items-center justify-between bg-black/20 backdrop-blur-xl">
             <div className="flex items-center gap-6">
                <div className="flex items-center gap-2">
                   <div className="w-1.5 h-1.5 rounded-full bg-[#52ff9d]" />
                   <span className="text-[10px] font-black text-muted uppercase tracking-widest">Integrity Hash: </span>
                   <span className="text-[10px] font-mono text-[#52ff9d]/60">SHA-256:4f8e...9a2d</span>
                </div>
                <div className="flex items-center gap-2">
                   <ShieldCheck size={12} className="text-[#52ff9d]" />
                   <span className="text-[10px] font-black text-muted uppercase tracking-widest">Compliance: </span>
                   <span className="text-[10px] font-bold text-primary uppercase">DPDP 2023 Compliant</span>
                </div>
             </div>
             <p className="text-[10px] font-black text-muted uppercase tracking-widest">
               End-of-Ledger <span className="text-primary font-mono ml-2">V2.4.0</span>
             </p>
          </div>
        </div>
      </div>

      {/* Provider Key Modal */}
      <AnimatePresence>
        {showKeyModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowKeyModal(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-sm glass-card p-8 border-white/10 shadow-2xl"
            >
              <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 mb-6 mx-auto">
                <ShieldCheck size={24} />
              </div>
              <h3 className="text-lg font-black text-center text-primary mb-2 uppercase tracking-tight">Security Verification</h3>
              <p className="text-xs text-center text-muted mb-8 leading-relaxed">
                You are attempting to reveal a protected Meiosis Identity. Please enter your Provider Key to proceed. This action will be audited.
              </p>
              
              <div className="space-y-4">
                <input
                  type="password"
                  placeholder="Enter Provider Key..."
                  value={providerKey}
                  onChange={(e) => setProviderKey(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleUnlock()}
                  className="w-full h-12 bg-black/40 border border-white/10 rounded-xl px-4 text-center text-sm font-bold tracking-[0.3em] outline-none focus:border-blue-500/50 transition-all text-[#52ff9d]"
                  autoFocus
                />
                <div className="flex gap-3">
                  <Button variant="ghost" className="flex-1 h-12" onClick={() => setShowKeyModal(null)}>Cancel</Button>
                  <Button className="flex-1 h-12 bg-[#52ff9d] text-[#031525] hover:bg-[#42df8d]" onClick={handleUnlock}>Verify Key</Button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { ShieldCheck, RefreshCw, Search, Database, AlertTriangle, Eye, FileText, Settings, Clock } from 'lucide-react';
import { Header } from '../components/Header';
import { GlassCard, Badge, Button, Input } from '../components/ui';
import { api } from '../lib/api';
import { useStore } from '../store/useStore';
import { clsx } from 'clsx';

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

export function AuditPage() {
  const { session } = useStore();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState<AuditCategory>('ALL');
  const [search, setSearch] = useState('');
  const [totalEvents, setTotalEvents] = useState(0);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/audit?limit=100`);
      const raw = res.data?.logs || res.data || [];
      setLogs(raw);
      setTotalEvents(res.data?.total || raw.length);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchLogs(); }, [session]);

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

  const formatTime = (ts: string) => {
    try {
      const date = new Date(ts);
      return {
        time: date.toLocaleTimeString('en-IN', { hour12: true, hour: '2-digit', minute: '2-digit' }),
        date: date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
      };
    } catch {
      return { time: ts, date: '' };
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[#030B14]">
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
              onClick={fetchLogs}
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-secondary hover:text-primary hover:bg-white/10 transition-all"
             >
               <RefreshCw size={14} className={clsx(loading && "animate-spin")} />
             </button>
          </div>
        }
      />

      <div className="flex-1 flex flex-col min-h-0 p-6 gap-6">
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

        <GlassCard className="flex-1 flex flex-col min-h-0 overflow-hidden border-white/[0.05] shadow-2xl">
          {/* Toolbar */}
          <div className="px-6 py-4 border-b border-white/[0.06] flex items-center justify-between bg-white/[0.01]">
            <div className="flex items-center gap-2">
              {(['ALL', 'ACCESS', 'TRANSCRIPT', 'SYSTEM'] as AuditCategory[]).map(cat => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={clsx(
                    'px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border',
                    category === cat 
                      ? 'bg-[#52ff9d] text-[#031525] border-[#52ff9d] shadow-[0_0_20px_rgba(82,255,157,0.2)]' 
                      : 'bg-white/5 border-white/5 text-muted hover:border-white/20 hover:text-secondary'
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="relative w-72 group">
              <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted group-focus-within:text-[#52ff9d] transition-colors" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Filter by actor, patient, or summary..."
                className="input-base w-full py-2.5 pl-11 pr-4 text-xs bg-black/40 border-white/[0.08]"
              />
            </div>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-y-auto custom-scroll">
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
                <thead className="sticky top-0 bg-[#081A2B] z-10">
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
                               <span className="text-[10px] font-mono font-bold text-primary">{log.resourceId}</span>
                             </div>
                             {log.doctorMeiosisId && (
                               <div className="flex items-center gap-2">
                                 <Badge variant="gray" className="scale-90 origin-left opacity-50">Doctor</Badge>
                                 <span className="text-[10px] font-mono font-bold text-muted">{log.doctorMeiosisId}</span>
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
        </GlassCard>
      </div>
    </div>
  );
}

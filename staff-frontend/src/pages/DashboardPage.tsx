import React, { useState, useEffect } from 'react';
import {
  LayoutGrid, Users, Clock, TrendingUp, TrendingDown,
  Heart, Activity, Thermometer, IndianRupee, UserCheck,
  RefreshCw, AlertTriangle, FileText
} from 'lucide-react';
import { StatCard, GlassCard, SectionHeader, Badge, StatusDot, Button, EmptyState } from '../components/ui';
import { Header } from '../components/Header';
import { useStore } from '../store/useStore';
import { api } from '../lib/api';

// ── Mock data for demo ─────────────────────────────────────────────────────
export function DashboardPage() {
  const { isClinicOpen, openTriage, openBilling, session } = useStore();
  const [queue, setQueue] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);



  const fetchQueue = async () => {
    if (!session?.doctorId) return;
    setLoading(true);
    try {
      const date = new Date().toISOString().slice(0, 10);
      const res = await api.get(`/appointments?doctorId=${encodeURIComponent(session.doctorId)}&date=${date}`);
      
      const mapped = res.data.map((apt: any, index: number) => ({
        id: apt.id,
        name: apt.patient?.name || 'Unknown',
        meiosisId: apt.patient?.meiosisId || apt.patient?.universalCode || 'N/A',
        status: apt.status === 'COMPLETED' ? 'completed' : (apt.queueEntry?.status === 'IN_SESSION' ? 'with_doctor' : 'waiting'),
        waitMin: apt.queueEntry?.waitTime || 0,
        hr: apt.patient?.vitals?.pulse || '--',
        temp: apt.patient?.vitals?.temperature || '--',
        time: new Date(apt.scheduledDate).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
      }));
      
      setQueue(mapped);
    } catch (err) {
      console.error('Failed to fetch queue:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchRecentActivity = async () => {
    try {
      const res = await api.get('/audit?limit=10');
      const logs = res.data?.logs || res.data || [];
      const filtered = logs
        .filter((l: any) => l.category === 'ACCESS' && (l.actionType === 'EMR_SAVED' || l.actionType === 'PATIENT_REGISTERED'))
        .map((l: any) => ({
          id: l.id,
          summary: l.summary,
          type: l.actionType,
          time: new Date(l.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
          date: new Date(l.timestamp).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })
        }));
      setRecentActivity(filtered);
    } catch (err) {
      console.error('Failed to fetch recent activity:', err);
    }
  };

  useEffect(() => {
    fetchQueue();
    fetchRecentActivity();
    const interval = setInterval(() => {
      fetchQueue();
      fetchRecentActivity();
    }, 30000);
    return () => clearInterval(interval);
  }, [session?.doctorId]);



  const waiting = queue.filter(p => p.status === 'waiting').length;
  const withDoc = queue.filter(p => p.status === 'with_doctor').length;
  const completed = queue.filter(p => p.status === 'completed').length;
  const avgWait = Math.round(queue.filter(p => p.waitMin > 0).reduce((a, b) => a + b.waitMin, 0) / (queue.filter(p => p.waitMin > 0).length || 1));
  const upcoming = queue.filter(p => p.status === 'waiting').slice(0, 4);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title="Reception Dashboard"
        subtitle="Real-time clinic overview"
        icon={<LayoutGrid size={16} />}
      />

      <div className="flex-1 overflow-y-auto custom-scroll p-6">
        {/* Date/Time Banner */}


        {/* Stats Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Waiting" value={waiting} icon={<Clock size={18} />} iconBg="bg-amber-500/10 text-amber-400" sub="In queue" />
          <StatCard label="With Doctor" value={withDoc} icon={<UserCheck size={18} />} iconBg="bg-blue-500/10 text-blue-400" sub="In consultation" />
          <StatCard label="Completed" value={completed} icon={<Activity size={18} />} iconBg="bg-green-500/10 text-green-400" sub="Today" />
          <StatCard label="Avg Wait" value={`${avgWait}m`} icon={<TrendingUp size={18} />} iconBg="bg-purple-500/10 text-purple-400" sub="Minutes" />
        </div>

        {/* Daily Snapshot */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <GlassCard className="p-5 col-span-3 lg:col-span-1">
            <SectionHeader title="Daily Snapshot" subtitle="Operational intelligence" icon={<TrendingUp size={16} />} />
            <div className="space-y-3">
              <SnapshotRow label="Today's Collections" value="₹14,580" sub="+₹2,100 vs yesterday" color="green" />
              <SnapshotRow label="Wait-Time Average" value={`${avgWait} min`} sub="Target: &lt;15 min" color={avgWait <= 15 ? 'green' : 'amber'} />
              <SnapshotRow label="New Patients" value="4" sub="vs 7 follow-ups (36% new)" color="blue" />
              <SnapshotRow label="OPD Revenue" value="₹11,000" sub="Platform fee: ₹140" color="purple" />
            </div>
          </GlassCard>

          {/* Live Queue Cards */}
          <GlassCard className="p-5 col-span-3 lg:col-span-2">
            <SectionHeader
              title="Active Queue"
              subtitle={`${queue.length} patients`}
              icon={<Users size={16} />}
              action={<Button variant="ghost" size="sm" icon={<RefreshCw size={13} />} onClick={fetchQueue} loading={loading}>Refresh</Button>}
            />
            <div className="space-y-2">
              {queue.length === 0 ? (
                <EmptyState icon={<Users size={24} />} title="No Patients" description="No patients in the queue for today." />
              ) : (
                queue.map((p, i) => (
                  <div
                    key={p.id}
                    className={`flex items-center gap-3 p-3 rounded-xl border transition-all group cursor-pointer hover:bg-white/[0.04] ${
                      p.status === 'with_doctor' ? 'border-blue-500/20 bg-blue-500/5 active-patient-card' : 'border-white/[0.06] bg-white/[0.01]'
                    }`}
                  >
                    <span className="text-xs font-mono text-muted w-5 text-right">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-primary truncate">{p.name}</p>
                      <p className="text-[10px] font-mono text-muted">{p.meiosisId}</p>
                    </div>
                    <div className="hidden md:flex items-center gap-3 text-[11px] text-muted font-mono">
                      <span><Heart size={11} className="inline mr-1" />{p.hr}</span>
                      <span><Thermometer size={11} className="inline mr-1" />{p.temp}</span>
                    </div>
                    <QueueStatusBadge status={p.status} waitMin={p.waitMin} />
                    <div className="hidden group-hover:flex items-center gap-1 ml-2">
                      <Button variant="ghost" size="sm" onClick={() => openTriage(p.id)}>Triage</Button>
                      <Button variant="ghost" size="sm" onClick={() => openBilling(p.id)}>Bill</Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </GlassCard>
        </div>

        {/* Upcoming Appointments */}
        <GlassCard className="p-5">
          <SectionHeader title="Upcoming Appointments" subtitle="Next slots" icon={<Clock size={16} />} />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {upcoming.length === 0 ? (
              <div className="col-span-4 text-center text-muted text-sm py-4">No upcoming appointments.</div>
            ) : (
              upcoming.map((apt) => (
                <div key={apt.id} className="p-3 rounded-xl bg-white/[0.02] border border-white/[0.05] hover:bg-white/[0.05] transition-all">
                  <p className="text-xs font-mono text-green-400 font-bold mb-1">{apt.time}</p>
                  <p className="text-sm font-bold text-primary">{apt.name}</p>
                  <div className="flex items-center justify-between mt-2">
                    <Badge variant="gray">Waiting</Badge>
                    <span className="text-[10px] font-mono text-muted">{apt.id.slice(-6)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </GlassCard>

        {/* Recent Activity Ledger */}
        <GlassCard className="p-5 mt-6">
          <SectionHeader title="Recent Clinical Activity" subtitle="Real-time audit log" icon={<FileText size={16} />} />
          <div className="space-y-3">
            {recentActivity.length === 0 ? (
              <div className="text-center text-muted text-sm py-4">No recent clinical activity.</div>
            ) : (
              recentActivity.map((activity) => (
                <div key={activity.id} className="flex items-center justify-between p-3 rounded-xl bg-white/[0.01] border border-white/[0.04] hover:bg-white/[0.03] transition-all">
                  <div className="flex items-center gap-4">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${activity.type === 'EMR_SAVED' ? 'bg-purple-500/10 text-purple-400' : 'bg-green-500/10 text-green-400'}`}>
                      <Activity size={14} />
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-primary">{activity.summary}</p>
                      <p className="text-[10px] text-muted uppercase tracking-widest">{activity.date}</p>
                    </div>
                  </div>
                  <Badge variant="gray">{activity.time}</Badge>
                </div>
              ))
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}

function SnapshotRow({ label, value, sub, color }: { label: string; value: string; sub: string; color: string }) {
  const colorMap: Record<string, string> = { green: 'text-green-400', blue: 'text-blue-400', amber: 'text-amber-400', purple: 'text-purple-400' };
  return (
    <div className="flex items-center justify-between py-2 border-b border-white/[0.04] last:border-0">
      <div>
        <p className="text-xs font-semibold text-secondary">{label}</p>
        <p className="text-[10px] text-muted" dangerouslySetInnerHTML={{ __html: sub }} />
      </div>
      <p className={`text-base font-black font-mono ${colorMap[color]}`}>{value}</p>
    </div>
  );
}

function QueueStatusBadge({ status, waitMin }: { status: string; waitMin: number }) {
  if (status === 'waiting') return <Badge variant="amber"><Clock size={9} className="inline" /> {waitMin}m wait</Badge>;
  if (status === 'with_doctor') return <Badge variant="blue">With Doctor</Badge>;
  if (status === 'completed') return <Badge variant="green">Done</Badge>;
  return <Badge>—</Badge>;
}

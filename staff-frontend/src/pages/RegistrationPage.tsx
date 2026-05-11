import React, { useState } from 'react';
import { UserPlus, User, Droplets, CheckCircle2, Activity, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { clsx } from 'clsx';
import { Header } from '../components/Header';
import { GlassCard, Input, Button, Badge } from '../components/ui';
import { api } from '../lib/api';
import { useStore } from '../store/useStore';
import type { RegistrationPatient } from '../store/useStore';

export function RegistrationPage() {
  const {
    addToast,
    session,
    registrationSearchId: searchId,
    setRegistrationSearchId: setSearchId,
    registrationPatient: patient,
    setRegistrationPatient: setPatient,
    recentRegistrationActivity: recentLookups,
    setRecentRegistrationActivity: setRecentLookups,
    addRecentRegistrationActivity,
    privacyMode,
  } = useStore();
  const [loading, setLoading] = useState(false);
  const [unlockedIds, setUnlockedIds] = useState<string[]>([]);
  const [showKeyModal, setShowKeyModal] = useState<{ id: string; type: string } | null>(null);
  const [providerKey, setProviderKey] = useState('');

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
            summary: `Staff ${session?.email} performed a security override to view ${showKeyModal.type} ID ${showKeyModal.id} using Provider Key on Registration Page.`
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

  const getDisplayId = (p: Pick<RegistrationPatient, 'universalCode' | 'meiosisId'>) => p.universalCode || p.meiosisId;

  const fetchRecent = React.useCallback(async () => {
    try {
      const res = await api.get('/audit?limit=20');
      const logs = res.data?.logs || res.data || [];
      const filtered = logs
        .filter((l: any) => l.category === 'ACCESS' && (l.actionType === 'RECORD_ACCESS' || l.actionType === 'PATIENT_REGISTERED' || l.actionType === 'EMR_SAVED'))
        .map((l: any) => ({
          name: l.targetName || 'Patient',
          meiosisId: l.resourceId,
          type: l.actionType === 'PATIENT_REGISTERED' ? 'CHECK_IN' : (l.actionType === 'EMR_SAVED' ? 'EMR_BUILD' : 'LOOKUP'),
          time: new Date(l.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
        }));
      setRecentLookups(filtered.slice(0, 15));
    } catch (err) {
      console.error('Failed to fetch recent activity:', err);
    }
  }, [setRecentLookups]);

  React.useEffect(() => {
    fetchRecent();
  }, [fetchRecent, session?.doctorId]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchId.trim()) {
      addToast('error', 'Please enter a Meiosis ID');
      return;
    }
    setLoading(true);
    try {
      const res = await api.get(`/patients/profile?id=${searchId.trim()}`);
      const found = res.data;

      // Map shareSettings to isRestricted
      const isRestricted = found.shareSettings ? !found.shareSettings.fullAccess : true;

      setPatient({
        ...found,
        isRestricted,
        dob: found.dob || 'N/A' // Fallback since it's not in schema
      });
      addToast('success', 'Patient record found');

      // Add to recent lookups
      const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
      addRecentRegistrationActivity({ name: found.name, meiosisId: found.universalCode || found.meiosisId, type: 'LOOKUP', time: timeStr });

      // Log to backend
      try {
        await api.post('/audit', { patientId: found.id, accessType: 'LOOKUP' });
        await fetchRecent();
      } catch (err) {
        console.error('Failed to log lookup:', err);
      }
    } catch (err: any) {
      setPatient(null);
      if (err.response?.status === 404) {
        addToast('error', 'Patient not found');
      } else {
        addToast('error', 'Failed to fetch patient data');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCheckIn = async () => {
    if (!patient || !session?.doctorId) {
      addToast('error', 'No patient selected or doctor ID missing');
      return;
    }
    setLoading(true);
    try {
      const date = new Date().toISOString().slice(0, 10);
      const sessionRes = await api.get(`/queue/session?doctorId=${encodeURIComponent(session.doctorId)}&date=${date}`);
      const sessionCode = sessionRes.data?.sessionCode || null;

      await api.post('/queue/walkin', {
        doctorId: session.doctorId,
        meiosisId: getDisplayId(patient),
        visitReason: 'Walk-in consultation',
        sessionCode: sessionCode
      });

      addToast('success', 'Patient added to queue successfully');

      // Add to recent lookups
      const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
      addRecentRegistrationActivity({ name: patient.name, meiosisId: getDisplayId(patient), type: 'CHECK_IN', time: timeStr });

      // Log to backend
      try {
        await api.post('/audit', { patientId: patient.id, accessType: 'CHECK_IN' });
        await fetchRecent();
      } catch (err) {
        console.error('Failed to log check-in:', err);
      }

      setPatient(null);
      setSearchId('');
    } catch (err: any) {
      addToast('error', err?.response?.data?.error || 'Failed to add walk-in patient');
    } finally {
      setLoading(false);
    }
  };

  const handleFollowUp = async () => {
    if (!patient || !session?.doctorId) {
      addToast('error', 'No patient selected or doctor ID missing');
      return;
    }
    setLoading(true);
    try {
      await api.post('/gateway/remote-command', {
        command: 'FOLLOW_UP_REQUEST',
        targetDoctorId: session.doctorId,
        payload: {
          patientId: patient.id,
          name: patient.name,
          meiosisId: getDisplayId(patient)
        }
      });

      addToast('success', `${patient.name} added to Doctor's follow-up stack`);

      // Add to recent lookups
      const timeStr = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
      addRecentRegistrationActivity({ name: patient.name, meiosisId: getDisplayId(patient), type: 'FOLLOW_UP', time: timeStr });

      setPatient(null);
      setSearchId('');
    } catch (err: any) {
      addToast('error', 'Failed to send follow-up request to doctor');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title="Patient Registration"
        subtitle="Lookup by Meiosis ID"
        icon={<UserPlus size={16} />}
      />
      <div className="flex-1 overflow-y-auto custom-scroll p-6">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6 min-h-full">
          {/* Left Column (Search & Result) */}
          <div className="lg:col-span-2 space-y-6">
            {/* Search Card */}
            <GlassCard className="p-6">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-green-400 mb-5">Identify Patient</p>
              <form onSubmit={handleLookup} className="flex gap-3">
                <Input
                  label="Meiosis ID"
                  placeholder="Enter 8-digit ID (e.g. 99000001)"
                  value={searchId}
                  onChange={e => setSearchId(e.target.value)}
                  icon={<User size={14} />}
                  className="flex-1"
                />
                <div className="flex items-end">
                  <Button type="submit" variant="primary" loading={loading} className="h-[42px]">
                    Lookup
                  </Button>
                </div>
              </form>
            </GlassCard>

            {/* Result Card */}
            {patient && (
              <div className="animate-fade-in">
                {patient.isRestricted ? (
                  <GlassCard className="p-6 border-amber-500/20 bg-amber-500/5">
                    <div className="flex items-center justify-between mb-4">
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-400">DPDP Compliant View</p>
                      <Badge variant="amber">Access Restricted</Badge>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Full Name</p>
                        <p className="text-sm font-bold text-primary">{patient.name}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Phone Number</p>
                        <p className="text-sm font-mono font-bold text-primary">{patient.phone}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Date of Birth</p>
                        <p className="text-sm font-mono font-bold text-primary">{patient.dob}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Information</p>
                        <p className="text-xs text-secondary">Further details are restricted by the patient in accordance with DPDP Act 2023.</p>
                      </div>
                    </div>
                  </GlassCard>
                ) : (
                  <GlassCard className="p-6 border-green-500/20 bg-green-500/5">
                    <div className="flex items-center justify-between mb-4">
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-green-400">Full Access View</p>
                      <Badge variant="green">Authorized</Badge>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Full Name</p>
                        <p className="text-sm font-bold text-primary">{patient.name}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Phone Number</p>
                        <p className="text-sm font-mono font-bold text-primary">{patient.phone}</p>
                      </div>
                      <div className="md:col-span-2">
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Email Address</p>
                        <p className="text-sm font-bold text-primary">{patient.email}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Blood Group</p>
                        <Badge variant="red"><Droplets size={10} className="inline mr-1" /> {patient.bloodGroup}</Badge>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Date of Birth</p>
                        <p className="text-sm font-mono font-bold text-primary">{patient.dob}</p>
                      </div>
                      <div className="md:col-span-2">
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Home Address</p>
                        <p className="text-sm text-primary">{patient.address}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-widest mb-1">Emergency Contact</p>
                        <p className="text-sm font-mono font-bold text-primary">{patient.emergencyContact}</p>
                      </div>
                    </div>
                  </GlassCard>
                )}

                <div className="flex justify-end gap-3 mt-4">
                  <Button 
                    variant="secondary" 
                    icon={<Activity size={15} />} 
                    onClick={handleFollowUp} 
                    loading={loading}
                  >
                    Add to Follow-up
                  </Button>
                  <Button 
                    variant="primary" 
                    icon={<CheckCircle2 size={15} />} 
                    onClick={handleCheckIn} 
                    loading={loading}
                  >
                    Proceed to Check-in
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Right Column (Recent Activity) */}
          <div className="lg:col-span-1 h-full">
            <GlassCard className="p-6 h-full flex flex-col min-h-[500px]">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-400 mb-5">Recent Activity</p>
              {recentLookups.length === 0 ? (
                <p className="text-xs text-muted">No recent lookups or check-ins.</p>
              ) : (
                <>
                  <div className="space-y-2 flex-1 overflow-y-auto custom-scroll pr-1">
                    {recentLookups.map((item, index) => (
                      <div key={index} className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                        <div className="flex-1">
                          <p className="text-sm font-bold text-primary">{item.name}</p>
                          <p 
                            onClick={() => privacyMode && !unlockedIds.includes(item.meiosisId) && setShowKeyModal({ id: item.meiosisId, type: 'PATIENT' })}
                            className={clsx(
                              "text-[10px] font-mono font-bold transition-all",
                              privacyMode && !unlockedIds.includes(item.meiosisId) ? "text-blue-400 cursor-pointer hover:text-blue-300 underline decoration-dotted" : "text-muted"
                            )}
                          >
                            {maskId(item.meiosisId)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant={item.type === 'CHECK_IN' ? 'green' : (item.type === 'EMR_BUILD' ? 'purple' : (item.type === 'FOLLOW_UP' ? 'amber' : 'blue'))}>{item.type}</Badge>
                          <span className="text-[10px] font-mono text-muted">{item.time}</span>
                        </div>
                      </div>
                    ))}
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
                </>
              )}
            </GlassCard>
          </div>
        </div>
      </div>
    </div>
  );
}

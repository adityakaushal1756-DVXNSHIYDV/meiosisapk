import { useState, useEffect, useRef } from 'react';
import { User, Bell, Palette, LogOut, KeyRound, Edit3, SmartphoneNfc, Activity, Loader2, AlertTriangle, FlaskConical, Lock, ShieldCheck, CheckCircle2, ShieldAlert, Sun, Utensils, Apple, Moon, Bed, Coffee, Clock, Dumbbell, Wind, Beer, ChevronUp, ChevronDown, ChevronLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../components/Sidebar';
import { useAuth } from '../lib/auth';
import { usePatientProfile } from '../hooks/usePatientProfile';
import { apiUrl, getAuthHeader } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

type ShareScope = 'none' | 'summary' | 'labs' | 'full';

type ShareSettings = {
  fullAccess: boolean;
  labOnly: boolean;
  summaryOnly: boolean;
};

const SHARE_OPTIONS: Array<{
  id: ShareScope;
  label: string;
  caption: string;
  note: string;
  icon: any;
  color: string;
}> = [
  {
    id: 'none',
    label: 'Restricted',
    caption: 'Locked records',
    note: 'Zero access policy. No clinical data is shared with doctors.',
    icon: Lock,
    color: 'red',
  },
  {
    id: 'labs',
    label: 'Lab Only',
    caption: 'Reports synced',
    note: 'Access limited strictly to diagnostic reports and imaging.',
    icon: FlaskConical,
    color: 'blue',
  },
  {
    id: 'full',
    label: 'Standard',
    caption: 'Full visibility',
    note: 'Doctors can view your complete clinical timeline and EMR history.',
    icon: ShieldCheck,
    color: 'green',
  },
];

function settingsToScope(settings: ShareSettings): ShareScope {
  if (settings.fullAccess) return 'full';
  if (settings.labOnly) return 'labs';
  if (settings.summaryOnly) return 'summary';
  return 'none';
}

function scopeToSettings(scope: ShareScope): ShareSettings {
  return {
    fullAccess: scope === 'full',
    labOnly: scope === 'labs',
    summaryOnly: scope === 'summary',
  };
}

// Helper to convert 24h to 12h format for UI
const to12h = (time24: string, defaultPeriod: 'AM' | 'PM' = 'AM') => {
  if (!time24) return { h: '12', m: '00', p: defaultPeriod };
  const [h, m] = time24.split(':');
  const hr = parseInt(h);
  const period = hr >= 12 ? 'PM' : 'AM';
  const h12 = hr % 12 || 12;
  return { h: h12.toString().padStart(2, '0'), m, p: period };
};

// Helper to convert 12h to 24h format for DB
const to24h = (h: string, m: string, p: string) => {
  let hr = parseInt(h) || 12;
  if (p === 'PM' && hr < 12) hr += 12;
  if (p === 'AM' && hr === 12) hr = 0;
  return `${hr.toString().padStart(2, '0')}:${m || '00'}`;
};

const ClockInput = ({ label, value, onChange, icon, defaultPeriod = 'AM' }: { label: string, value: string, onChange: (val: string) => void, icon: any, defaultPeriod?: 'AM' | 'PM' }) => {
  const { h, m, p } = to12h(value, defaultPeriod);

  const update = (newH: string, newM: string, newP: string) => {
    onChange(to24h(newH, newM, newP));
  };

  const adjust = (type: 'h' | 'm' | 'p', dir: number) => {
    if (type === 'h') {
      let val = parseInt(h) + dir;
      if (val > 12) val = 1;
      if (val < 1) val = 12;
      update(val.toString().padStart(2, '0'), m, p);
    } else if (type === 'm') {
      let val = parseInt(m) + dir;
      if (val > 59) val = 0;
      if (val < 0) val = 59;
      update(h, val.toString().padStart(2, '0'), p);
    } else {
      update(h, m, p === 'AM' ? 'PM' : 'AM');
    }
  };

  return (
    <div className="glass-card p-4 border-wire/10 bg-white/[0.02] hover:border-sky/30 transition-all group">
      <label className="text-[10px] text-mist uppercase flex items-center gap-2 mb-3 font-bold tracking-wider">
        <span className="p-1.5 rounded-lg bg-sky/10 text-sky">{icon}</span> {label}
      </label>
      
      <div className="flex items-center justify-center gap-4 py-2">
        {/* Hours */}
        <div className="flex flex-col items-center gap-1">
          <button onClick={() => adjust('h', 1)} className="p-1 hover:text-sky transition-colors"><ChevronUp className="w-4 h-4" /></button>
          <div className="w-14 h-14 rounded-2xl bg-ink/80 border border-wire/20 flex items-center justify-center text-3xl font-mono font-black text-white shadow-inner group-hover:border-sky/50 transition-all">
            {h}
          </div>
          <button onClick={() => adjust('h', -1)} className="p-1 hover:text-sky transition-colors"><ChevronDown className="w-4 h-4" /></button>
        </div>

        <div className="text-3xl font-black text-wire/50 mb-4">:</div>

        {/* Minutes */}
        <div className="flex flex-col items-center gap-1">
          <button onClick={() => adjust('m', 5)} className="p-1 hover:text-sky transition-colors"><ChevronUp className="w-4 h-4" /></button>
          <div className="w-14 h-14 rounded-2xl bg-ink/80 border border-wire/20 flex items-center justify-center text-3xl font-mono font-black text-white shadow-inner group-hover:border-sky/50 transition-all">
            {m}
          </div>
          <button onClick={() => adjust('m', -5)} className="p-1 hover:text-sky transition-colors"><ChevronDown className="w-4 h-4" /></button>
        </div>

        {/* AM/PM */}
        <div className="flex flex-col items-center gap-2 ml-2">
          <button 
            onClick={() => adjust('p', 1)}
            className={`px-3 py-1.5 rounded-lg text-[10px] font-black tracking-tighter transition-all ${p === 'AM' ? 'bg-sky text-ink shadow-[0_0_15px_rgba(56,189,248,0.3)]' : 'bg-white/5 text-mist hover:bg-white/10'}`}
          >
            AM
          </button>
          <button 
            onClick={() => adjust('p', 1)}
            className={`px-3 py-1.5 rounded-lg text-[10px] font-black tracking-tighter transition-all ${p === 'PM' ? 'bg-sky text-ink shadow-[0_0_15px_rgba(56,189,248,0.3)]' : 'bg-white/5 text-mist hover:bg-white/10'}`}
          >
            PM
          </button>
        </div>
      </div>
    </div>
  );
};

export function SettingsPage({ data, onNavigate }: { data?: any, onNavigate?: (section: any) => void }) {
  const { session, logout } = useAuth();
  
  const touchStartY = useRef<number | null>(null);
  const touchEndY = useRef<number | null>(null);
  const startedAtTop = useRef<boolean>(true);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.targetTouches[0].clientY;
    
    const innerScroll = scrollContainerRef.current;
    
    const innerAtTop = !innerScroll || innerScroll.scrollTop <= 0;
    
    startedAtTop.current = innerAtTop;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndY.current = e.targetTouches[0].clientY;
  };

  const handleTouchEnd = () => {
    if (touchStartY.current === null || touchEndY.current === null) return;
    const deltaY = touchEndY.current - touchStartY.current;
    
    // Down swipe on settings should navigate back to dashboard
    if (window.innerWidth < 820) {
      if (deltaY > 60 && startedAtTop.current && onNavigate) {
        onNavigate('home');
      }
    }
    
    touchStartY.current = null;
    touchEndY.current = null;
  };
  const profile = data;
  const isLoading = !profile;
  const error = null;
  const refresh = async () => {};
  const [isEditingLifestyle, setIsEditingLifestyle] = useState(false);
  const [isSavingLifestyle, setIsSavingLifestyle] = useState(false);
  const [lifestyleForm, setLifestyleForm] = useState({
    breakfastTime: '',
    breakfastDetails: '',
    lunchTime: '',
    lunchDetails: '',
    dinnerTime: '',
    dinnerDetails: '',
    snacksTime: '',
    snacksDetails: '',
    sleepTime: '',
    wakeupTime: '',
    teaCoffeeDetails: '',
    exerciseHabits: '',
    smokingStatus: '',
    alcoholConsumption: '',
    allergens: '',
    lifestyleNotes: ''
  });

  // Share Settings State
  const [shareScope, setShareScope] = useState<ShareScope>('none');
  const [savedShareScope, setSavedShareScope] = useState<ShareScope>('none');
  const [shareLoading, setShareLoading] = useState(true);
  const [shareSaving, setShareSaving] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareSuccess, setShareSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      console.log("[Settings] Profile loaded/updated:", profile);
      setLifestyleForm({
        breakfastTime: profile.breakfastTime || '',
        breakfastDetails: profile.breakfastDetails || '',
        lunchTime: profile.lunchTime || '',
        lunchDetails: profile.lunchDetails || '',
        dinnerTime: profile.dinnerTime || '',
        dinnerDetails: profile.dinnerDetails || '',
        snacksTime: profile.snacksTime || '',
        snacksDetails: profile.snacksDetails || '',
        sleepTime: profile.sleepTime || '',
        wakeupTime: profile.wakeupTime || '',
        teaCoffeeDetails: profile.teaCoffeeDetails || '',
        exerciseHabits: profile.exerciseHabits || '',
        smokingStatus: profile.smokingStatus || '',
        alcoholConsumption: profile.alcoholConsumption || '',
        allergens: profile.allergens || '',
        lifestyleNotes: profile.lifestyleNotes || ''
      });
    }
  }, [profile]);

  const handleSaveLifestyle = async () => {
    if (!session?.patientId) return;
    setIsSavingLifestyle(true);
    console.log("[Settings] Saving Lifestyle Form:", lifestyleForm);
    const targetUrl = apiUrl(`patient/${session.patientId}/lifestyle`);
    console.log(`[Settings] FETCHING: ${targetUrl}`);
    try {
      const response = await fetch(targetUrl, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify(lifestyleForm)
      });
      if (!response.ok) throw new Error('Failed to save lifestyle info');
      await refresh();
      setIsEditingLifestyle(false);
      // Force a hard reload if the user is still seeing stale data
      setTimeout(() => {
        window.location.reload();
      }, 500);
    } catch (err: any) {
      console.error(err);
      window.alert(`Save Error: ${err.message}`);
    } finally {
      setIsSavingLifestyle(false);
    }
  };

  // Share Settings Logic
  useEffect(() => {
    if (!profile) return;
    setShareLoading(true);
    const settings = profile.shareSettings || { fullAccess: false, labOnly: false, summaryOnly: false };
    const scope = settingsToScope(settings);
    setShareScope(scope);
    setSavedShareScope(scope);
    setShareLoading(false);
  }, [profile]);

  useEffect(() => {
    if (!shareSuccess) return;
    const timer = window.setTimeout(() => setShareSuccess(null), 3200);
    return () => window.clearTimeout(timer);
  }, [shareSuccess]);

  const handleSaveShareSettings = async () => {
    if (!session?.patientId) return;
    setShareSaving(true);
    setShareError(null);
    setShareSuccess(null);

    try {
      const response = await fetch(apiUrl(`/patient/${encodeURIComponent(session.patientId)}/share-settings`), {
        method: 'PATCH',
        headers: { 
          'Content-Type': 'application/json',
          ...getAuthHeader()
        },
        body: JSON.stringify(scopeToSettings(shareScope)),
      });

      if (!response.ok) throw new Error('Failed to update protocol');
      const updated = (await response.json()) as ShareSettings;
      const scope = settingsToScope(updated);
      setShareScope(scope);
      setSavedShareScope(scope);
      setShareSuccess('Clinical access protocol published successfully.');
    } catch (err: any) {
      setShareError(err.message);
    } finally {
      setShareSaving(false);
    }
  };

  const shareDirty = shareScope !== savedShareScope;
  const savedOption = SHARE_OPTIONS.find(o => o.id === savedShareScope) ?? SHARE_OPTIONS[0];

  const renderAccountField = (label: string, value: string | undefined, isCode = false) => {
    if (isLoading) {
      return (
        <li className="flex flex-col sm:flex-row justify-between pb-3 border-b border-wire/10 gap-1 animate-pulse">
          <span className="text-mist w-32">{label}</span>
          <div className="h-4 w-32 bg-white/10 rounded" />
        </li>
      );
    }
    
    return (
      <li className="flex flex-col sm:flex-row justify-between pb-3 border-b border-wire/10 gap-1">
        <span className="text-mist w-32">{label}</span>
        {isCode ? (
          <div className="flex items-center gap-2">
            <span className="text-white font-bold bg-white/5 px-2 py-0.5 rounded border border-wire/10 tracking-widest">{value || 'Not Assigned'}</span>
            <button className="text-sky hover:text-white transition-colors" title="Edit Universal ID">
              <Edit3 className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <span className="text-white font-medium">{value || 'Not provided'}</span>
        )}
      </li>
    );
  };

  return (
    <div 
      className="patient-page patient-settings-page absolute inset-0 flex flex-col bg-ink"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto pb-24 px-2 sm:px-6 space-y-6" style={{ WebkitOverflowScrolling: 'touch' }}>
        
        <div className="pt-4 px-4 md:px-0 flex justify-start">
          <button 
            onClick={() => onNavigate?.('home')}
            className="back-button-circular flex items-center justify-center w-12 h-12 rounded-full text-white bg-white/[0.06] border border-white/10 hover:bg-white/[0.12] active:scale-95 transition-all shadow-md"
            aria-label="Go Back"
          >
            <ChevronLeft size={30} />
          </button>
        </div>

        <div className="-mx-2 sm:-mx-6">
          <PageHeader 
            title="Patient Settings"
            description="Manage profile, security, notifications, and preferences."
            onTitleClick={() => onNavigate?.('home')}
          />
        </div>
        
        {error && (
          <div className="flex items-center gap-3 p-4 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-200 text-sm">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {/* Account */}
        <div className="glass-card p-6 border border-wire/10">
          <h2 className="section-title flex items-center gap-2 mb-6">
            <User className="w-5 h-5 text-sky" /> Account Profile
          </h2>
          
          <ul className="space-y-4 text-sm mb-6">
            {renderAccountField('Name', profile?.name || session?.name)}
            {renderAccountField('Email', profile?.email || session?.email)}
            {renderAccountField('Phone', profile?.phone)}
            {renderAccountField('MEIOSIS Code', profile?.meiosisId, true)}
            {profile?.universalCode && profile.universalCode !== profile.meiosisId && (
              renderAccountField('Universal ID', profile.universalCode)
            )}
          </ul>

          <div className="flex flex-wrap gap-2 md:gap-3">
            <button className="ghost-btn" disabled={isLoading}>Edit Profile</button>
            <button className="ghost-btn group" disabled={isLoading}><KeyRound className="w-4 h-4 mr-2 group-hover:text-neon" /> Change Password</button>
            <button className="ghost-btn group border-sky/30 text-sky hover:bg-sky/10" disabled={isLoading}><SmartphoneNfc className="w-4 h-4 mr-2 group-hover:scale-110 transition-transform" /> Open NFC ID</button>
          </div>
        </div>

        {/* Access Control Protocol */}
        <section className="records-share-panel">
          <div className="glass-card p-8 border-none bg-gradient-to-br from-white/[0.02] to-transparent relative overflow-hidden shadow-[0_32px_80px_rgba(0,0,0,0.3)]">
            <div className="flex flex-col xl:flex-row gap-10">
              <div className="flex-1 max-w-2xl">
                <div className="flex items-center gap-3 mb-4">
                  <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest border bg-${savedOption.color === 'green' ? 'neon' : savedOption.color === 'blue' ? 'sky' : 'red-500'}/10 border-${savedOption.color === 'green' ? 'neon' : savedOption.color === 'blue' ? 'sky' : 'red-500'}/20 text-${savedOption.color === 'green' ? 'neon' : savedOption.color === 'blue' ? 'sky' : 'red-500'}`}>
                    LIVE PROTOCOL: {savedOption.label}
                  </span>
                  {shareDirty && <span className="px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest bg-amber-400/10 text-amber-300 border border-amber-400/20 animate-pulse">Modified</span>}
                </div>
                
                <h2 className="text-3xl font-black text-white tracking-tighter uppercase mb-4">Access Control Protocol</h2>
                <p className="text-mist text-sm leading-relaxed font-medium opacity-60 mb-8">
                  Configure exactly what diagnostic and prescription data you share with healthcare providers. Precision control ensures clinical safety while maintaining your privacy.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {SHARE_OPTIONS.map((option) => {
                    const active = option.id === shareScope;
                    const colorMap: Record<string, string> = {
                      green: 'neon',
                      blue: 'sky',
                      red: 'red-500'
                    };
                    const color = colorMap[option.color] || 'mist';

                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          setShareScope(option.id);
                          setShareError(null);
                          setShareSuccess(null);
                        }}
                        className={cn(
                          "p-6 rounded-[24px] border transition-all text-left flex flex-col gap-4 relative overflow-hidden group",
                          active 
                            ? `bg-${color}/10 border-${color}/40 shadow-2xl`
                            : "bg-white/[0.02] border-wire/5 hover:border-wire/20"
                        )}
                      >
                        <div className={cn(
                          "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border transition-all",
                          active 
                            ? `bg-${color}/20 border-${color}/30 text-${color}`
                            : "bg-white/5 border-wire/10 text-mist"
                        )}>
                          <option.icon size={24} />
                        </div>
                        <div>
                          <div className={cn("text-sm font-black uppercase tracking-widest mb-1", active ? "text-white" : "text-mist")}>
                            {option.label}
                          </div>
                          <p className="text-[10px] font-medium text-mist/50 leading-normal">{option.note}</p>
                        </div>
                        {active && (
                           <div className={cn("absolute top-4 right-4 w-2 h-2 rounded-full", `bg-${color} shadow-[0_0_10px_${color}]`)} />
                        )}
                      </button>
                    );
                  })}
                </div>

                {shareError && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 p-4 rounded-2xl border border-red-500/20 bg-red-500/5 text-xs font-bold text-red-300 flex items-center gap-3">
                    <ShieldAlert className="w-4 h-4" /> {shareError}
                  </motion.div>
                )}
                {shareSuccess && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 p-4 rounded-2xl border border-neon/20 bg-neon/5 text-xs font-bold text-neon flex items-center gap-3">
                    <CheckCircle2 className="w-4 h-4" /> {shareSuccess}
                  </motion.div>
                )}
              </div>

              <div className="flex flex-col justify-end xl:w-[280px] gap-6">
                <div className="bg-white/[0.02] border border-wire/5 p-6 rounded-[24px]">
                   <div className="text-[10px] font-black text-mist/40 uppercase tracking-[0.2em] mb-4">Network Status</div>
                   <div className="flex items-center gap-3 mb-2">
                      <div className={cn("w-2 h-2 rounded-full", shareDirty ? "bg-amber-400" : "bg-neon")} />
                      <span className="text-xs font-bold text-white uppercase tracking-wider">{shareDirty ? 'Sync Required' : 'Fully Synced'}</span>
                   </div>
                   <p className="text-[10px] text-mist/50 leading-relaxed italic">Last updated: {new Date().toLocaleTimeString()}</p>
                </div>

                <button
                  type="button"
                  disabled={shareLoading || shareSaving || !shareDirty}
                  onClick={handleSaveShareSettings}
                  className={cn(
                    "w-full py-5 rounded-[24px] font-black text-xs uppercase tracking-[0.25em] transition-all shadow-2xl",
                    shareDirty && !shareSaving 
                      ? "bg-white text-ink hover:scale-[1.02] active:scale-[0.98] shadow-white/10" 
                      : "bg-white/[0.03] text-mist/20 border border-wire/10 cursor-not-allowed"
                  )}
                >
                  {shareSaving ? 'Publishing...' : 'Publish Protocol'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Notifications & Theme */}
        <div className="grid sm:grid-cols-2 gap-4 md:gap-6">
          <div className="glass-card p-6 border border-wire/10">
            <h2 className="section-title flex items-center gap-2 mb-6">
              <Bell className="w-5 h-5 text-neon" /> Notifications
            </h2>
            <div className="space-y-4">
              {[
                { label: 'Medication reminders', checked: true },
                { label: 'Appointment reminders', checked: true },
                { label: 'Lab report alerts', checked: true },
                { label: 'Promotional updates', checked: false }
              ].map((item, i) => (
                <label key={i} className="flex items-center gap-3 cursor-pointer group">
                  <div className={cn(
                    "w-5 h-5 rounded flex items-center justify-center transition-colors",
                    item.checked ? "bg-neon text-ink" : "border border-wire/30 group-hover:border-neon"
                  )}>
                    {item.checked && <svg viewBox="0 0 14 14" fill="none" className="w-3 h-3"><path d="M3 7l2.5 3L11 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                  </div>
                  <span className="text-white text-sm group-hover:text-neon transition-colors">{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="glass-card p-6 border border-wire/10">
            <h2 className="section-title flex items-center gap-2 mb-6">
              <Palette className="w-5 h-5 text-sky" /> App Appearance
            </h2>
            <div className="space-y-6">
              <div>
                <label className="text-xs font-semibold text-mist mb-2 block">System Theme</label>
                <select 
                  value={localStorage.getItem('meiosis_theme_v1') || 'obsidian'}
                  onChange={async (e) => {
                    const newTheme = e.target.value;
                    localStorage.setItem('meiosis_theme_v1', newTheme);
                    if (session?.patientId) {
                      await fetch(apiUrl(`patient/${session.patientId}/preferences`), {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
                        body: JSON.stringify({ theme: newTheme })
                      });
                    }
                    window.location.reload();
                  }}
                  className="w-full bg-white/5 border border-wire/10 rounded-xl px-4 py-3 text-sm text-white focus:border-neon focus:ring-1 focus:ring-neon outline-none appearance-none cursor-pointer"
                >
                  <option value="obsidian" className="bg-ink text-white">Obsidian Default</option>
                  <option value="super-dark" className="bg-ink text-white" disabled>Deep Space</option>
                  <option value="beige" className="bg-ink text-white" disabled>Clinical Beige</option>
                  <option value="light" className="bg-ink text-white" disabled>Clean Light</option>
                  <option value="green" className="bg-ink text-white" disabled>Neon Green</option>
                  <option value="orange" className="bg-ink text-white" disabled>Amber Alert</option>
                  <option value="violet" className="bg-ink text-white" disabled>Ultra Violet</option>
                </select>
                <p className="text-[10px] text-mist mt-2 italic">Select a visual theme for the application.</p>
              </div>

              <div className="border-t border-wire/10 pt-4">
                <label className="text-xs font-semibold text-mist mb-2 block">System Font Family</label>
                <select 
                  value={localStorage.getItem('meiosis_font_v1') || 'plex'}
                  onChange={async (e) => {
                    const newFont = e.target.value;
                    localStorage.setItem('meiosis_font_v1', newFont);
                    if (session?.patientId) {
                      await fetch(apiUrl(`patient/${session.patientId}/preferences`), {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
                        body: JSON.stringify({ font: newFont })
                      });
                    }
                    window.location.reload();
                  }}
                  className="w-full bg-white/5 border border-wire/10 rounded-xl px-4 py-3 text-sm text-white focus:border-neon focus:ring-1 focus:ring-neon outline-none appearance-none cursor-pointer"
                >
                  <option value="plex" className="bg-ink text-white">Clinical Precision (IBM Plex Sans)</option>
                  <option value="instrument" className="bg-ink text-white">Technical Serious (Instrument Sans)</option>
                  <option value="outfit" className="bg-ink text-white">Premium Display (Outfit)</option>
                  <option value="inter" className="bg-ink text-white">Modern Professional (Inter)</option>
                  <option value="manrope" className="bg-ink text-white">Clinical Technical (Manrope)</option>
                  <option value="space" className="bg-ink text-white">High-Tech Laboratory (Space)</option>
                </select>
                <p className="text-[10px] text-mist mt-2 italic">Select a professional font system tailored for clinical clarity.</p>
              </div>
            </div>
          </div>



          <div className="glass-card p-6 border border-neon/10 bg-neon/[0.01]">
            <h2 className="section-title flex items-center gap-2 mb-6">
              <Activity className="w-5 h-5 text-neon" /> Clinical Visualization
            </h2>
            <div className="mb-4">
              <label className="text-xs font-semibold text-mist mb-2 block">Timeline Engine</label>
              <select 
                value={localStorage.getItem('meiosis_timeline_v2') || 'modern'}
                onChange={async (e) => {
                  const newEngine = e.target.value;
                  localStorage.setItem('meiosis_timeline_v2', newEngine);
                  if (session?.patientId) {
                    await fetch(apiUrl(`patient/${session.patientId}/preferences`), {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
                      body: JSON.stringify({ timelineEngine: newEngine })
                    });
                  }
                  window.dispatchEvent(new Event('storage'));
                  window.location.reload();
                }}
                className="w-full bg-white/5 border border-wire/10 rounded-xl px-4 py-3 text-sm text-white focus:border-neon focus:ring-1 focus:ring-neon outline-none appearance-none cursor-pointer"
              >
                <option value="modern" className="bg-ink text-white">Focus Timeline (Modern)</option>
                <option value="graphics" className="bg-ink text-white">Graphical Overview</option>
              </select>
            </div>
            <p className="text-xs text-mist leading-relaxed">Choose how your clinical history is visualized. 'Focus Timeline' provides an interactive node-based view inspired by doctor EMR systems.</p>
          </div>
        </div>

        {/* Lifestyle & Personal Info */}
        <div className="glass-card p-6 border border-wire/10 relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4">
             <Edit3 
               className={cn("w-5 h-5 cursor-pointer transition-colors", isEditingLifestyle ? "text-neon" : "text-mist hover:text-white")} 
               onClick={() => {
                 if (!isEditingLifestyle) {
                   setLifestyleForm(prev => ({
                     ...prev,
                     wakeupTime: prev.wakeupTime || '07:00',
                     breakfastTime: prev.breakfastTime || '08:30',
                     lunchTime: prev.lunchTime || '13:00',
                     snacksTime: prev.snacksTime || '16:30',
                     dinnerTime: prev.dinnerTime || '20:00',
                     sleepTime: prev.sleepTime || '22:30',
                   }));
                 }
                 setIsEditingLifestyle(!isEditingLifestyle);
               }}
             />
          </div>
          
          <h2 className="section-title flex items-center gap-2 mb-6">
            <Activity className="w-5 h-5 text-sky" /> Lifestyle & Habit Profile
          </h2>

          {isEditingLifestyle ? (
            <div className="space-y-6 animate-in fade-in slide-in-from-top-2 duration-300">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Routine Inputs */}
                  <div className="space-y-6">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-sky flex items-center gap-2">
                      <Clock className="w-4 h-4" /> Routine Timings
                    </h3>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {[
                        { label: 'Wakeup', key: 'wakeupTime', icon: <Sun className="w-3 h-3" />, p: 'AM' },
                        { label: 'Breakfast', key: 'breakfastTime', icon: <Coffee className="w-3 h-3" />, p: 'AM' },
                        { label: 'Lunch', key: 'lunchTime', icon: <Utensils className="w-3 h-3" />, p: 'PM' },
                        { label: 'Snacks', key: 'snacksTime', icon: <Apple className="w-3 h-3" />, p: 'PM' },
                        { label: 'Dinner', key: 'dinnerTime', icon: <Moon className="w-3 h-3" />, p: 'PM' },
                        { label: 'Bedtime', key: 'sleepTime', icon: <Bed className="w-3 h-3" />, p: 'PM' },
                      ].map((field) => (
                        <ClockInput 
                          key={field.key}
                          label={field.label}
                          icon={field.icon}
                          defaultPeriod={field.p as 'AM' | 'PM'}
                          value={(lifestyleForm as any)[field.key]}
                          onChange={(val) => setLifestyleForm({...lifestyleForm, [field.key]: val})}
                        />
                      ))}
                    </div>

                    <div className="space-y-4 pt-4 border-t border-wire/5">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-mist">Meal Details</h3>
                      <div className="space-y-3">
                        {['breakfast', 'lunch', 'dinner', 'snacks'].map(meal => (
                          <div key={meal}>
                            <label className="text-[10px] text-mist/60 uppercase block mb-1 text-capitalize">{meal} Notes</label>
                            <textarea 
                              placeholder={`What do you usually have for ${meal}...`}
                              value={(lifestyleForm as any)[`${meal}Details`]} 
                              onChange={e => setLifestyleForm({...lifestyleForm, [`${meal}Details`]: e.target.value})} 
                              className="w-full bg-white/5 border border-wire/10 rounded-lg px-3 py-2 text-white text-sm min-h-[60px] outline-none focus:border-sky/40" 
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Habits & Notes Inputs */}
                  <div className="space-y-6">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" /> Clinical & Habits
                    </h3>

                    <div className="glass-card p-4 border-red-500/20 bg-red-500/5">
                      <label className="text-[10px] text-red-400/80 uppercase block mb-2 font-bold">Known Allergens</label>
                      <textarea 
                        placeholder="e.g. Peanuts, Penicillin, Dust..." 
                        value={lifestyleForm.allergens} 
                        onChange={e => setLifestyleForm({...lifestyleForm, allergens: e.target.value})} 
                        className="w-full bg-ink/40 border border-red-500/20 rounded-lg px-3 py-2 text-white text-sm min-h-[80px] outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/20" 
                      />
                      <p className="text-[9px] text-red-400/60 mt-2 italic">Important: This info is used for clinical safety checks.</p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-[10px] text-mist uppercase block mb-1">Smoking</label>
                        <select value={lifestyleForm.smokingStatus} onChange={e => setLifestyleForm({...lifestyleForm, smokingStatus: e.target.value})} className="w-full bg-white/5 border border-wire/10 rounded-lg px-2 py-2.5 text-white text-xs outline-none focus:border-sky/40">
                          <option value="">Select...</option>
                          <option value="Never">Never smoked</option>
                          <option value="Ex-smoker">Ex-smoker</option>
                          <option value="Current">Current smoker</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-mist uppercase block mb-1">Alcohol</label>
                        <select value={lifestyleForm.alcoholConsumption} onChange={e => setLifestyleForm({...lifestyleForm, alcoholConsumption: e.target.value})} className="w-full bg-white/5 border border-wire/10 rounded-lg px-2 py-2.5 text-white text-xs outline-none focus:border-sky/40">
                          <option value="">Select...</option>
                          <option value="None">None</option>
                          <option value="Occasional">Occasional</option>
                          <option value="Regular">Regular</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="text-[10px] text-mist uppercase block mb-1">Fluids & Hydration</label>
                        <textarea 
                          placeholder="e.g. 2 cups of tea, 3L water..." 
                          value={lifestyleForm.teaCoffeeDetails} 
                          onChange={e => setLifestyleForm({...lifestyleForm, teaCoffeeDetails: e.target.value})} 
                          className="w-full bg-white/5 border border-wire/10 rounded-lg px-3 py-2 text-white text-sm min-h-[80px] outline-none focus:border-sky/40" 
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-mist uppercase block mb-1">Exercise Routine</label>
                        <textarea 
                          placeholder="e.g. 30 mins morning walk..." 
                          value={lifestyleForm.exerciseHabits} 
                          onChange={e => setLifestyleForm({...lifestyleForm, exerciseHabits: e.target.value})} 
                          className="w-full bg-white/5 border border-wire/10 rounded-lg px-3 py-2 text-white text-sm min-h-[80px] outline-none focus:border-sky/40" 
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-mist uppercase block mb-1">General Clinical Notes</label>
                        <textarea 
                          placeholder="Any other lifestyle info..." 
                          value={lifestyleForm.lifestyleNotes} 
                          onChange={e => setLifestyleForm({...lifestyleForm, lifestyleNotes: e.target.value})} 
                          className="w-full bg-white/5 border border-wire/10 rounded-lg px-3 py-2 text-white text-sm min-h-[100px] outline-none focus:border-sky/40" 
                        />
                      </div>
                    </div>
                  </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-wire/10">
                 <button onClick={() => setIsEditingLifestyle(false)} className="px-4 py-2 text-sm text-mist hover:text-white">Cancel</button>
                 <button 
                   onClick={handleSaveLifestyle} 
                   disabled={isSavingLifestyle}
                   className="px-6 py-2 bg-sky text-ink font-bold rounded-xl flex items-center gap-2 hover:bg-white transition-colors"
                 >
                   {isSavingLifestyle ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save Profile'}
                 </button>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Routine Timeline */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-mist mb-6 flex items-center gap-2">
                  <div className="w-1 h-3 bg-sky rounded-full"></div>
                  Daily Routine Timeline
                </h3>
                <div className="relative pl-8 space-y-8 before:content-[''] before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-[2px] before:bg-gradient-to-b before:from-sky/50 before:via-wire/10 before:to-transparent">
                  {[
                    { label: 'Wakeup', time: lifestyleForm.wakeupTime, icon: <Sun className="w-4 h-4" />, color: 'text-amber-400' },
                    { label: 'Breakfast', time: lifestyleForm.breakfastTime, detail: lifestyleForm.breakfastDetails, icon: <Coffee className="w-4 h-4" />, color: 'text-sky' },
                    { label: 'Lunch', time: lifestyleForm.lunchTime, detail: lifestyleForm.lunchDetails, icon: <Utensils className="w-4 h-4" />, color: 'text-emerald-400' },
                    { label: 'Snacks', time: lifestyleForm.snacksTime, detail: lifestyleForm.snacksDetails, icon: <Apple className="w-4 h-4" />, color: 'text-rose-400' },
                    { label: 'Dinner', time: lifestyleForm.dinnerTime, detail: lifestyleForm.dinnerDetails, icon: <Moon className="w-4 h-4" />, color: 'text-indigo-400' },
                    { label: 'Bedtime', time: lifestyleForm.sleepTime, icon: <Bed className="w-4 h-4" />, color: 'text-purple-400' },
                  ].map((item, idx) => (
                    <div key={idx} className="relative group">
                      <div className={`absolute -left-[30px] top-1 w-6 h-6 rounded-full bg-ink border-2 border-wire/20 flex items-center justify-center z-10 group-hover:border-sky transition-colors ${item.time ? 'border-sky/50 shadow-[0_0_10px_rgba(56,189,248,0.2)]' : ''}`}>
                         <div className={item.time ? item.color : 'text-mist/20'}>{item.icon}</div>
                      </div>
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="text-sm font-bold text-white group-hover:text-sky transition-colors">{item.label}</h4>
                          {item.detail && <p className="text-[10px] text-mist italic mt-1">{item.detail}</p>}
                        </div>
                        <div className={`text-sm font-mono ${item.time ? 'text-sky font-bold' : 'text-mist/30'}`}>
                          {item.time ? (
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {item.time}
                            </span>
                          ) : 'Not set'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Habits & Medical Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="glass-card p-4 space-y-4 border-wire/10">
                   <h3 className="text-[10px] font-bold uppercase tracking-widest text-mist mb-2">Social & Activity</h3>
                   <div className="space-y-3">
                      <div className="flex justify-between items-center py-2 border-b border-wire/5">
                         <span className="text-xs text-mist flex items-center gap-2"><Dumbbell className="w-3 h-3" /> Exercise</span>
                         <span className="text-xs text-white font-medium">{lifestyleForm.exerciseHabits || 'None'}</span>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b border-wire/5">
                         <span className="text-xs text-mist flex items-center gap-2"><Wind className="w-3 h-3" /> Smoking</span>
                         <span className="text-xs text-white font-medium">{lifestyleForm.smokingStatus || 'Not set'}</span>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b border-wire/5">
                         <span className="text-xs text-mist flex items-center gap-2"><Beer className="w-3 h-3" /> Alcohol</span>
                         <span className="text-xs text-white font-medium">{lifestyleForm.alcoholConsumption || 'Not set'}</span>
                      </div>
                   </div>
                </div>

                <div className="glass-card p-4 space-y-4 border-red-500/10 bg-red-500/[0.02]">
                   <h3 className="text-[10px] font-bold uppercase tracking-widest text-red-400 mb-2 flex items-center gap-2">
                     <AlertTriangle className="w-3 h-3" /> Clinical Allergens
                   </h3>
                   <div className="p-3 bg-red-500/5 rounded-lg border border-red-500/10">
                      <p className="text-xs text-mist leading-relaxed italic">{lifestyleForm.allergens || 'No allergens reported. (Critical safety info missing)'}</p>
                   </div>
                </div>
              </div>

              {/* Fluids & Notes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="glass-card p-4 space-y-3 border-wire/5">
                   <h3 className="text-[10px] font-bold uppercase tracking-widest text-mist mb-2">Fluids & Beverages</h3>
                   <div className="p-3 bg-white/[0.02] rounded-lg">
                      <p className="text-xs text-white/80 leading-relaxed">{lifestyleForm.teaCoffeeDetails || 'No fluid intake details recorded.'}</p>
                   </div>
                </div>
                <div className="glass-card p-4 space-y-3 border-wire/5">
                   <h3 className="text-[10px] font-bold uppercase tracking-widest text-mist mb-2">General Clinical Notes</h3>
                   <div className="p-3 bg-white/[0.02] rounded-lg">
                      <p className="text-xs text-mist leading-relaxed italic">{lifestyleForm.lifestyleNotes || 'No additional clinical context.'}</p>
                   </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Danger Zone */}
        <div className="glass-card p-6 border-red-500/20 bg-gradient-to-r from-red-500/5 to-transparent flex items-center justify-between">
          <div>
            <h3 className="text-white font-bold mb-1">Sign Out</h3>
            <p className="text-xs text-mist">End your current session across this device.</p>
          </div>
          <button 
            onClick={logout}
            className="action-btn !bg-red-500/20 !border-red-500/40 !text-red-300 hover:!bg-red-500/30 group"
          >
            <LogOut className="w-4 h-4 mr-2 group-hover:-translate-x-1 transition-transform" /> Logout
          </button>
        </div>

      </div>
    </div>
  );
}

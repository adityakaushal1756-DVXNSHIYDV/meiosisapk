import React, { useState } from 'react';
import { Receipt, IndianRupee, AlertTriangle, CheckCircle2, RefreshCw, X, CreditCard, Wallet } from 'lucide-react';
import { Header } from '../components/Header';
import { GlassCard, Badge, Button, StatCard, Modal } from '../components/ui';
import { useStore } from '../store/useStore';
import { clsx } from 'clsx';

const INITIAL_LEDGER = [
  { id: 'TXN-9920', patient: 'Priya Sharma', pid: '99000001', consult: 500, platform: 20, status: 'success', time: '10:32 AM', method: 'UPI' },
  { id: 'TXN-9919', patient: 'Rahul Mehta', pid: '99000042', consult: 500, platform: 20, status: 'success', time: '09:55 AM', method: 'Cash' },
  { id: 'TXN-9918', patient: 'Sunita Rao', pid: '99000078', consult: 700, platform: 20, status: 'error', time: '09:20 AM', method: 'Card' },
  { id: 'TXN-9917', patient: 'Arvind Joshi', pid: '99000105', consult: 500, platform: 20, status: 'success', time: '08:45 AM', method: 'UPI' },
];

import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Smartphone, Search, CreditCard as CardIcon, ChevronRight } from 'lucide-react';

export function BillingPage() {
  const { billingPatientId, addToast } = useStore();
  const [ledger, setLedger] = useState(INITIAL_LEDGER);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'info' | 'gateway' | 'processing' | 'success'>('info');
  const [retrying, setRetrying] = useState<string | null>(null);
  const [activeMethod, setActiveMethod] = useState<'upi' | 'cash' | 'card'>('upi');

  // Form State
  const [pId, setPId] = useState('');
  const [pName, setPName] = useState('');
  const [amount, setAmount] = useState('500');

  const totalCollected = ledger.filter(t => t.status === 'success').reduce((a, b) => a + b.consult + b.platform, 0);
  const failedCount = ledger.filter(t => t.status === 'error').length;

  const handleStartCheckout = () => {
    setPId(billingPatientId || '');
    setPName(billingPatientId === '99000001' ? 'Priya Sharma' : '');
    setCheckoutStep('info');
    setCheckoutOpen(true);
  };

  const processPayment = async () => {
    setCheckoutStep('processing');
    await new Promise(r => setTimeout(r, 2000));
    
    const newTxn = {
      id: `TXN-${Math.floor(Math.random() * 1000) + 9000}`,
      patient: pName || 'Walk-in Patient',
      pid: pId || 'N/A',
      consult: parseFloat(amount),
      platform: 20,
      status: 'success' as const,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }),
      method: activeMethod.toUpperCase()
    };
    
    setLedger([newTxn, ...ledger]);
    setCheckoutStep('success');
    
    setTimeout(() => {
      setCheckoutOpen(false);
      addToast('success', 'Payment successful and recorded.');
    }, 2000);
  };

  const handleRetry = async (txnId: string) => {
    setRetrying(txnId);
    await new Promise(r => setTimeout(r, 1500));
    addToast('error', `Transaction API error: Payment gateway timeout for ${txnId}`);
    setRetrying(null);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <Header
        title="Billing & Payments"
        subtitle="Alt+B — OPD ledger"
        icon={<Receipt size={16} />}
        actions={
          <Button variant="primary" icon={<Plus size={14} />} onClick={handleStartCheckout}>
            New Transaction
          </Button>
        }
      />

      <div className="flex-1 overflow-y-auto custom-scroll p-6">
        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Today's Collections" value={`₹${totalCollected.toLocaleString()}`} icon={<IndianRupee size={18} />} iconBg="bg-green-500/10 text-green-400" monospace />
          <StatCard label="OPD Revenue" value={`₹${(totalCollected - ledger.filter(t=>t.status==='success').length*20).toLocaleString()}`} icon={<Receipt size={18} />} iconBg="bg-blue-500/10 text-blue-400" monospace />
          <StatCard label="Platform Fees" value={`₹${ledger.filter(t=>t.status==='success').length * 20}`} icon={<Wallet size={18} />} iconBg="bg-purple-500/10 text-purple-400" monospace />
          <StatCard label="Failed Transactions" value={failedCount} icon={<AlertTriangle size={18} />} iconBg="bg-red-500/10 text-red-400" />
        </div>

        {/* Ledger Table */}
        <GlassCard className="overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
            <h3 className="font-bold text-primary text-sm">Transaction Ledger</h3>
            <Badge variant="gray">{ledger.length} transactions today</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-white/[0.06]">
                  {['TXN ID', 'Patient', 'Consult Fee', 'Platform', 'Total', 'Method', 'Status', 'Time', ''].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-muted">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ledger.map(txn => (
                  <tr key={txn.id} className={clsx('audit-row', txn.status === 'error' && 'bg-red-500/[0.03]')}>
                    <td className="px-4 py-3 font-mono text-xs text-green-400">{txn.id}</td>
                    <td className="px-4 py-3">
                      <p className="text-sm font-semibold text-primary">{txn.patient}</p>
                      <p className="text-[10px] font-mono text-muted">{txn.pid}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-sm text-primary">₹{txn.consult.toFixed(2)}</td>
                    <td className="px-4 py-3 font-mono text-sm text-secondary">₹{txn.platform.toFixed(2)}</td>
                    <td className="px-4 py-3 font-mono text-sm font-bold text-primary">₹{(txn.consult + txn.platform).toFixed(2)}</td>
                    <td className="px-4 py-3">
                      <Badge variant="gray">{txn.method}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {txn.status === 'success'
                        ? <Badge variant="green"><CheckCircle2 size={9} className="inline" /> Paid</Badge>
                        : <Badge variant="red"><AlertTriangle size={9} className="inline" /> Failed</Badge>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{txn.time}</td>
                    <td className="px-4 py-3">
                      {txn.status === 'error' && (
                        <Button
                          variant="danger"
                          size="sm"
                          loading={retrying === txn.id}
                          icon={<RefreshCw size={11} />}
                          onClick={() => handleRetry(txn.id)}
                        >
                          Retry
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      </div>

      {/* Floating Plus Button */}
      <button 
        onClick={handleStartCheckout}
        className="fixed bottom-8 right-8 w-14 h-14 rounded-full bg-green-500 text-black shadow-[0_0_30px_rgba(34,197,94,0.4)] flex items-center justify-center hover:scale-110 active:scale-95 transition-all z-40 group"
      >
        <Plus size={24} className="group-hover:rotate-90 transition-all duration-300" />
      </button>

      {/* Checkout Modal / Gateway Demo */}
      <Modal
        isOpen={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        title="Meiosis Gateway"
        subtitle={checkoutStep === 'info' ? 'Transaction details' : 'Secure payment processing'}
        icon={<IndianRupee size={16} />}
        width="max-w-md"
        footer={null}
      >
        <div className="min-h-[360px] flex flex-col">
          <AnimatePresence mode="wait">
            {checkoutStep === 'info' && (
              <motion.div 
                key="info"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-5"
              >
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-muted">Patient Identification</label>
                    <div className="relative">
                      <Search size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
                      <input 
                        value={pId}
                        onChange={e => setPId(e.target.value)}
                        placeholder="Scan QR or enter ID..."
                        className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl pl-11 pr-4 py-3 text-sm focus:outline-none focus:border-green-500/40"
                      />
                    </div>
                    {pId === '99000001' && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-green-500/5 border border-green-500/10">
                        <CheckCircle2 size={12} className="text-green-400" />
                        <span className="text-xs font-bold text-green-400">Priya Sharma Verified</span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-muted">Amount (₹)</label>
                      <input 
                        type="number"
                        value={amount}
                        onChange={e => setAmount(e.target.value)}
                        className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-4 py-3 text-sm font-mono font-bold"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-muted">Category</label>
                      <div className="w-full bg-white/[0.03] border border-white/[0.08] rounded-xl px-4 py-3 text-xs font-bold">OPD Consultation</div>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-widest text-muted mb-2 block">Payment Method</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['upi', 'cash', 'card'] as const).map(m => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setActiveMethod(m)}
                          className={clsx(
                            'py-3 rounded-xl text-[10px] font-black border transition-all uppercase tracking-widest',
                            activeMethod === m ? 'bg-green-500/20 border-green-500/40 text-green-400' : 'bg-white/[0.03] border-white/[0.08] text-muted hover:border-white/20'
                          )}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-white/[0.08]">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-sm text-secondary">Payable Amount</span>
                    <span className="text-xl font-black text-[#52ff9d]">₹{(parseFloat(amount || '0') + 20).toFixed(2)}</span>
                  </div>
                  <Button 
                    variant="primary" 
                    className="w-full h-12 justify-center bg-green-500 text-black hover:bg-green-400"
                    onClick={() => setCheckoutStep('gateway')}
                  >
                    Proceed to Gateway
                  </Button>
                </div>
              </motion.div>
            )}

            {checkoutStep === 'gateway' && (
              <motion.div 
                key="gateway"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="flex-1 flex flex-col items-center justify-center text-center py-6"
              >
                <div className="w-20 h-20 rounded-3xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-green-400 mb-6 shadow-[0_0_40px_rgba(34,197,94,0.15)]">
                  {activeMethod === 'upi' ? <Smartphone size={32} /> : activeMethod === 'card' ? <CardIcon size={32} /> : <IndianRupee size={32} />}
                </div>
                <h3 className="text-xl font-black text-primary mb-2">Simulating Gateway</h3>
                <p className="text-sm text-muted mb-8 max-w-[240px]">Please complete the payment on the terminal or scan the generated dynamic QR.</p>
                
                <div className="w-full max-w-[200px] aspect-square rounded-2xl bg-white p-3 mb-8">
                  {/* Mock QR */}
                  <div className="w-full h-full bg-[repeating-conic-gradient(#000_0%_25%,#fff_0%_50%)] bg-[length:10px_10px] opacity-10 rounded-lg" />
                </div>

                <div className="flex gap-3 w-full">
                  <Button variant="secondary" className="flex-1" onClick={() => setCheckoutStep('info')}>Back</Button>
                  <Button variant="primary" className="flex-1 bg-green-500 text-black" onClick={processPayment}>Force Success</Button>
                </div>
              </motion.div>
            )}

            {checkoutStep === 'processing' && (
              <motion.div 
                key="processing"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex-1 flex flex-col items-center justify-center text-center"
              >
                <div className="w-16 h-16 rounded-full border-2 border-t-green-500 border-white/5 animate-spin mb-6" />
                <h3 className="text-lg font-bold text-primary">Verifying Transaction...</h3>
                <p className="text-xs text-muted mt-2">Connecting to secure banking network</p>
              </motion.div>
            )}

            {checkoutStep === 'success' && (
              <motion.div 
                key="success"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex-1 flex flex-col items-center justify-center text-center"
              >
                <div className="w-20 h-20 rounded-full bg-green-500 flex items-center justify-center text-black mb-6 shadow-[0_0_50px_rgba(34,197,94,0.4)]">
                  <CheckCircle2 size={40} />
                </div>
                <h3 className="text-2xl font-black text-primary mb-1">Payment Received</h3>
                <p className="text-sm text-[#52ff9d] font-bold">TXN-SUCCESS-{(Math.random()*1000).toFixed(0)}</p>
                <div className="mt-8 p-4 rounded-xl bg-white/[0.03] border border-white/[0.06] w-full">
                   <p className="text-[10px] font-bold uppercase text-muted mb-1">Receipt generated for</p>
                   <p className="text-sm font-bold text-primary">{pName || 'Walk-in Patient'}</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </Modal>
    </div>
  );
}

function FeeRow({ label, value, muted, bold }: { label: string; value: string; muted?: boolean; bold?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className={clsx('text-sm', muted ? 'text-muted' : 'text-secondary')}>{label}</span>
      <span className={clsx('font-mono text-sm', bold ? 'font-black text-primary text-base' : muted ? 'text-muted' : 'text-primary')}>{value}</span>
    </div>
  );
}

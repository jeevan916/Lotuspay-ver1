
import React, { useState, useEffect, useMemo } from 'react';
import { DatabaseService } from '../services/databaseService';
import { Input } from './ui/Input';
import { 
  Search, RefreshCw, AlertCircle, IndianRupee, Loader2, ArrowLeft, 
  Building2, FileCheck, History, User, Filter, AlertTriangle, 
  Code, Plus, X, Calendar, FileText, ArrowRight, TrendingUp, CheckCircle2
} from 'lucide-react';
import { Button } from './ui/Button';
import { LotusService } from '../services/lotusPayService';
import { useOnboarding } from '../contexts/OnboardingContext';
import { LoanApplication, ScheduleItem } from '../types';

const safeDate = (dateStr: string | undefined | null) => {
    if (!dateStr) return '-';
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return '-';
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch { return '-'; }
};

const DebugJSON: React.FC<{ data: any, label?: string }> = ({ data, label = "Raw API Response" }) => {
    if (!data) return null;
    return (
        <div className="mt-8 border border-slate-300 rounded-lg overflow-hidden bg-slate-900 text-slate-50 text-xs font-mono">
            <div className="bg-slate-800 px-3 py-2 text-slate-400 font-bold uppercase text-[10px] flex items-center justify-between">
                <span className="flex items-center gap-2"><Code size={12} /> {label}</span>
                <span className="text-slate-500">Scroll to see full payload</span>
            </div>
            <div className="p-4 overflow-x-auto max-h-80 custom-scrollbar">
                <pre>{JSON.stringify(data, null, 2)}</pre>
            </div>
        </div>
    );
};

const CustomerProfile: React.FC<{ customerId: string, apiKey: string, onBack: () => void }> = ({ customerId, apiKey, onBack }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [debugData, setDebugData] = useState<any>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [loans, setLoans] = useState<LoanApplication[]>([]);
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);

  // Modals
  const [isLoanModalOpen, setIsLoanModalOpen] = useState(false);
  const [isDebitModalOpen, setIsDebitModalOpen] = useState(false);
  const [activeMandateId, setActiveMandateId] = useState<string | null>(null);

  // Debit Form
  const [debitForm, setDebitForm] = useState({ amount: '', date: new Date().toISOString().split('T')[0] });
  const [creatingDebit, setCreatingDebit] = useState(false);

  // New Loan Form
  const [loanForm, setLoanForm] = useState({ 
    amount: '10000', 
    tenure: '12', 
    interest: '1.5', 
    startDate: new Date().toISOString().split('T')[0],
    collectionDay: '5'
  });
  const [generatingLoan, setGeneratingLoan] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const details = await LotusService.getCustomerFullDetails(apiKey, customerId);
        setDebugData(details); 
        const dbDebits = await DatabaseService.getAllDebits(); 
        const myMandateIds = details.mandates.map((m:any) => m.id);
        const myDebits = dbDebits.filter((d: any) => {
             const mid = d.mandate_id || d.mandate;
             const cid = d.customer;
             if (cid === customerId) return true;
             if (mid) {
                if (typeof mid === 'string' && myMandateIds.includes(mid)) return true;
                if (typeof mid === 'object' && mid.id && myMandateIds.includes(mid.id)) return true;
             }
             return false;
        });

        details.achDebits = myDebits.sort((a:any, b:any) => 
            new Date(b.date_charge || b.date || 0).getTime() - new Date(a.date_charge || a.date || 0).getTime()
        );

        const customerLoans = await DatabaseService.getLoansByCustomer(customerId);
        setLoans(customerLoans);
        setData(details);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [customerId, apiKey, refreshTrigger]);

  const ledgerSummary = useMemo(() => {
      if (!selectedLoanId || !data) return null;
      const loan = loans.find(l => l.loanId === selectedLoanId);
      if (!loan) return null;

      const installments = data.achDebits.filter((d: any) => (d.reference_creditor || '').includes(selectedLoanId));
      const totalAmount = installments.reduce((acc: number, d: any) => acc + (Number(d.amount) || 0), 0) / 100;
      const paidDebits = installments.filter((d: any) => ['confirmed', 'settled', 'successful'].includes((d.status || '').toLowerCase()));
      const paidAmount = paidDebits.reduce((acc: number, d: any) => acc + (Number(d.amount) || 0), 0) / 100;
      
      const progress = totalAmount > 0 ? (paidAmount / totalAmount) * 100 : 0;

      return {
          loan,
          totalAmount,
          paidAmount,
          progress,
          installments
      };
  }, [selectedLoanId, data, loans]);

  const handleCreateNewLoan = async () => {
    if (!activeMandateId) {
        alert("Please select a mandate first.");
        return;
    }
    setGeneratingLoan(true);
    try {
        const loanId = `LN-${Date.now()}`;
        const amount = parseFloat(loanForm.amount);
        const tenure = parseInt(loanForm.tenure);
        const ratePerMonth = parseFloat(loanForm.interest) / 100;
        
        let emi = (amount * ratePerMonth * Math.pow(1 + ratePerMonth, tenure)) / (Math.pow(1 + ratePerMonth, tenure) - 1);
        if (ratePerMonth <= 0) emi = amount / tenure;

        const debitIds: string[] = [];
        const start = new Date(loanForm.startDate);
        const day = parseInt(loanForm.collectionDay);

        for (let i = 0; i < tenure; i++) {
            const payDate = new Date(start);
            payDate.setMonth(start.getMonth() + i);
            payDate.setDate(day);
            
            const res = await LotusService.createAchDebit(
                apiKey, 
                activeMandateId, 
                emi, 
                payDate.toISOString().split('T')[0], 
                `${loanId} - EMI ${i+1}`
            );
            if (res.id) debitIds.push(res.id);
        }

        const loanApp: LoanApplication = {
            loanId,
            customerId,
            customerName: data.customer.name || '',
            mandateId: activeMandateId,
            loanAmount: loanForm.amount,
            tenure: loanForm.tenure,
            interestRate: loanForm.interest,
            status: 'active',
            createdAt: new Date().toISOString(),
            debitIds
        };

        await DatabaseService.saveLoanApplication(loanApp);
        setIsLoanModalOpen(false);
        setRefreshTrigger(p => p + 1);
        alert(`Loan ${loanId} generated successfully with ${debitIds.length} installments.`);
    } catch (e: any) {
        alert("Loan generation failed: " + e.message);
    } finally {
        setGeneratingLoan(false);
    }
  };

  const handleSubmitDebit = async () => {
    if (!activeMandateId || !debitForm.amount) return;
    setCreatingDebit(true);
    try {
        const res = await LotusService.createAchDebit(apiKey, activeMandateId, parseFloat(debitForm.amount), debitForm.date, "Direct Profile Schedule");
        if (res.error) throw new Error(res.error.message);
        setIsDebitModalOpen(false);
        setRefreshTrigger(p => p + 1);
    } catch (e: any) {
        alert(e.message);
    } finally {
        setCreatingDebit(false);
    }
  };

  if (loading) return <div className="flex flex-col items-center justify-center p-20 text-indigo-600"><Loader2 className="w-10 h-10 animate-spin mb-4"/><p>Fetching detailed profile...</p></div>;

  return (
    <div className="animate-fade-in space-y-6 pb-20">
      <div className="flex items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-slate-200">
        <Button variant="ghost" onClick={onBack} size="sm">
            <ArrowLeft className="w-4 h-4 mr-2"/> Back
        </Button>
        <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => alert("Simulation: New Physical Mandate Form Triggered")}>
                <Plus size={14} className="mr-1"/> Physical Mandate
            </Button>
            <Button size="sm" variant="outline" onClick={() => alert("Simulation: New E-Mandate Link Generated & Sent")}>
                <Plus size={14} className="mr-1"/> E-Mandate
            </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-6">
            {/* Customer Header */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-4 mb-4">
                    <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-600">
                        <User size={32} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-slate-800 uppercase">{data.customer.name || 'No Name'}</h2>
                        <p className="text-xs font-mono text-slate-400">{customerId}</p>
                    </div>
                </div>
                <div className="space-y-2 text-sm">
                    <p className="flex justify-between">
                        <span className="text-slate-400">Mobile</span>
                        <span className="font-medium text-slate-700">{data.customer.mobile || '-'}</span>
                    </p>
                    <p className="flex justify-between">
                        <span className="text-slate-400">Email</span>
                        <span className="font-medium text-slate-700 truncate ml-4">{data.customer.email || '-'}</span>
                    </p>
                </div>
            </div>

            {/* Mandates */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                    <FileCheck size={18} className="text-teal-600"/> Registered Mandates
                </h3>
                <div className="space-y-3">
                    {data.mandates.map((m: any) => (
                        <div 
                            key={m.id} 
                            onClick={() => setActiveMandateId(m.id)}
                            className={`p-3 rounded-xl border cursor-pointer transition-all ${activeMandateId === m.id ? 'bg-teal-50 border-teal-500 ring-1 ring-teal-500' : 'bg-slate-50 border-slate-100 hover:border-slate-300'}`}
                        >
                            <div className="flex justify-between items-start mb-1">
                                <span className="text-xs font-mono font-bold text-slate-600">{m.id}</span>
                                <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${m.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{m.status}</span>
                            </div>
                            <p className="text-xs text-slate-500">{m.bank_name || 'Bank'} •••• {m.account_number_last_4}</p>
                        </div>
                    ))}
                    {data.mandates.length === 0 && <p className="text-slate-400 text-xs italic">No active mandates.</p>}
                </div>
                {activeMandateId && (
                    <div className="grid grid-cols-2 gap-2 mt-4">
                        <Button size="xs" variant="primary" onClick={() => setIsLoanModalOpen(true)}>
                            <TrendingUp size={12} className="mr-1"/> Create Loan
                        </Button>
                        <Button size="xs" variant="secondary" onClick={() => setIsDebitModalOpen(true)}>
                            <Calendar size={12} className="mr-1"/> Single Debit
                        </Button>
                    </div>
                )}
            </div>
        </div>

        <div className="lg:col-span-2 space-y-6">
            {/* Ledger View */}
            {selectedLoanId && ledgerSummary ? (
                <div className="bg-indigo-900 text-white p-8 rounded-2xl shadow-xl animate-scale-in relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-white/5 rounded-full -mr-20 -mt-20 blur-3xl"></div>
                    <div className="relative z-10">
                        <div className="flex justify-between items-start mb-6">
                            <div>
                                <h3 className="text-2xl font-bold flex items-center gap-2">
                                    <FileText className="text-indigo-300"/> Loan Ledger
                                </h3>
                                <p className="text-indigo-300 font-mono text-xs">{selectedLoanId}</p>
                            </div>
                            <button onClick={() => setSelectedLoanId(null)} className="p-2 hover:bg-white/10 rounded-full">
                                <X size={20}/>
                            </button>
                        </div>

                        <div className="grid grid-cols-3 gap-8 mb-8">
                            <div>
                                <p className="text-xs text-indigo-400 uppercase font-bold mb-1">Total Loan</p>
                                <p className="text-2xl font-bold">₹ {ledgerSummary.totalAmount.toLocaleString()}</p>
                            </div>
                            <div>
                                <p className="text-xs text-indigo-400 uppercase font-bold mb-1">Recovered</p>
                                <p className="text-2xl font-bold text-green-400">₹ {ledgerSummary.paidAmount.toLocaleString()}</p>
                            </div>
                            <div>
                                <p className="text-xs text-indigo-400 uppercase font-bold mb-1">Balance</p>
                                <p className="text-2xl font-bold text-red-300">₹ {(ledgerSummary.totalAmount - ledgerSummary.paidAmount).toLocaleString()}</p>
                            </div>
                        </div>

                        <div className="mb-6">
                            <div className="flex justify-between text-xs mb-2">
                                <span className="font-bold text-indigo-300">REPAYMENT PROGRESS</span>
                                <span className="font-bold">{Math.round(ledgerSummary.progress)}%</span>
                            </div>
                            <div className="h-3 bg-indigo-800 rounded-full overflow-hidden">
                                <div 
                                    className="h-full bg-gradient-to-r from-green-400 to-teal-300 transition-all duration-1000"
                                    style={{ width: `${ledgerSummary.progress}%` }}
                                />
                            </div>
                        </div>

                        <div className="bg-white/10 rounded-xl p-4">
                            <h4 className="text-xs font-bold text-indigo-300 uppercase mb-3">Installment Timeline</h4>
                            <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
                                {ledgerSummary.installments.map((inst: any) => (
                                    <div key={inst.id} className="flex justify-between items-center text-sm border-b border-white/10 pb-2">
                                        <div>
                                            <p className="font-medium">{safeDate(inst.date_charge || inst.date)}</p>
                                            <p className="text-[10px] text-indigo-400">{inst.reference_creditor}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="font-bold">₹ {(inst.amount / 100).toFixed(2)}</p>
                                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${['confirmed','successful','settled'].includes((inst.status||'').toLowerCase()) ? 'bg-green-500/20 text-green-400' : 'bg-yellow-500/20 text-yellow-400'}`}>
                                                {inst.status}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            ) : (
                /* Loan History Cards */
                <div className="space-y-4">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2 px-2">
                        <History size={18} className="text-indigo-600"/> Active Loans & History
                    </h3>
                    {loans.length === 0 ? (
                        <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-slate-300">
                             <TrendingUp className="mx-auto text-slate-300 mb-2" size={32}/>
                             <p className="text-slate-400 text-sm">No loans found for this customer.</p>
                             <Button size="sm" variant="ghost" className="mt-2 text-indigo-600" onClick={() => setIsLoanModalOpen(true)}>Create First Loan</Button>
                        </div>
                    ) : (
                        <div className="grid sm:grid-cols-2 gap-4">
                            {loans.map((l) => (
                                <div 
                                    key={l.loanId} 
                                    onClick={() => setSelectedLoanId(l.loanId)}
                                    className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-indigo-500 hover:shadow-md transition-all cursor-pointer group"
                                >
                                    <div className="flex justify-between items-start mb-3">
                                        <div className="p-2 bg-indigo-50 rounded-lg text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                                            <IndianRupee size={20}/>
                                        </div>
                                        <ArrowRight size={16} className="text-slate-300 group-hover:text-indigo-500 group-hover:translate-x-1 transition-all"/>
                                    </div>
                                    <h4 className="text-lg font-bold text-slate-800">₹ {Number(l.loanAmount).toLocaleString()}</h4>
                                    <p className="text-xs text-slate-400 font-mono mb-4">{l.loanId}</p>
                                    <div className="flex justify-between text-xs font-medium border-t border-slate-50 pt-3">
                                        <span className="text-slate-500">{l.tenure} Months</span>
                                        <span className="text-indigo-600">{l.interestRate}% Interest</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* General Debit History */}
            {!selectedLoanId && (
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                        <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">All Recent Installments</h4>
                        <span className="text-[10px] text-slate-400">{data.achDebits.length} Records</span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <tbody className="divide-y divide-slate-100">
                                {data.achDebits.slice(0, 10).map((d: any) => (
                                    <tr key={d.id} className="hover:bg-slate-50">
                                        <td className="px-4 py-3">
                                            <p className="font-medium text-slate-700">{safeDate(d.date_charge || d.date)}</p>
                                            <p className="text-[10px] font-mono text-slate-400">{d.id}</p>
                                        </td>
                                        <td className="px-4 py-3 text-xs text-slate-500">{d.reference_creditor || '-'}</td>
                                        <td className="px-4 py-3 text-right">
                                            <p className="font-bold text-slate-800">₹ {(d.amount / 100).toFixed(2)}</p>
                                            <span className={`text-[9px] font-bold uppercase ${['confirmed','successful','settled'].includes((d.status||'').toLowerCase()) ? 'text-green-500' : 'text-yellow-500'}`}>{d.status}</span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
      </div>

      <DebugJSON data={debugData} label="LotusPay Profile Payload"/>

      {/* CREATE LOAN MODAL */}
      {isLoanModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in backdrop-blur-sm">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-scale-in">
                  <div className="bg-indigo-600 p-6 text-white">
                      <div className="flex justify-between items-center">
                          <h3 className="text-xl font-bold flex items-center gap-2"><TrendingUp size={24}/> Generate New Loan</h3>
                          <button onClick={() => setIsLoanModalOpen(false)} className="hover:bg-white/20 p-1 rounded-lg"><X/></button>
                      </div>
                      <p className="text-indigo-200 text-sm mt-1">For Mandate: <span className="font-mono font-bold text-white">{activeMandateId}</span></p>
                  </div>
                  <div className="p-8 grid grid-cols-2 gap-4">
                      <Input label="Principal Amount (₹)" type="number" value={loanForm.amount} onChange={e => setLoanForm({...loanForm, amount: e.target.value})}/>
                      <Input label="Tenure (Months)" type="number" value={loanForm.tenure} onChange={e => setLoanForm({...loanForm, tenure: e.target.value})}/>
                      <Input label="Monthly Int. Rate (%)" type="number" value={loanForm.interest} onChange={e => setLoanForm({...loanForm, interest: e.target.value})}/>
                      <Input label="EMI Start Date" type="date" value={loanForm.startDate} onChange={e => setLoanForm({...loanForm, startDate: e.target.value})}/>
                      <Input label="Collection Day" type="number" min="1" max="31" value={loanForm.collectionDay} onChange={e => setLoanForm({...loanForm, collectionDay: e.target.value})}/>
                      
                      <div className="col-span-2 p-4 bg-slate-50 rounded-xl border border-slate-200">
                          <div className="flex justify-between items-center mb-1">
                              <span className="text-xs text-slate-400 font-bold uppercase">Estimated EMI</span>
                              <span className="text-lg font-bold text-indigo-600">
                                  ₹ {(() => {
                                      const a = parseFloat(loanForm.amount);
                                      const t = parseInt(loanForm.tenure);
                                      const r = parseFloat(loanForm.interest) / 100;
                                      if (r <= 0) return (a / t).toFixed(2);
                                      return ((a * r * Math.pow(1 + r, t)) / (Math.pow(1 + r, t) - 1)).toFixed(2);
                                  })()}
                              </span>
                          </div>
                          <p className="text-[10px] text-slate-400 italic">This will generate {loanForm.tenure} installments in LotusPay.</p>
                      </div>
                  </div>
                  <div className="px-8 pb-8 flex gap-3">
                      <Button variant="ghost" className="flex-1" onClick={() => setIsLoanModalOpen(false)}>Cancel</Button>
                      <Button className="flex-1 bg-indigo-600" isLoading={generatingLoan} onClick={handleCreateNewLoan}>
                          Generate Loan & Ledger
                      </Button>
                  </div>
              </div>
          </div>
      )}

      {/* SINGLE DEBIT MODAL */}
      {isDebitModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in backdrop-blur-sm">
               <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-scale-in">
                  <div className="p-6 border-b border-slate-100">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2"><Calendar className="text-secondary"/> Schedule Single Debit</h3>
                  </div>
                  <div className="p-6 space-y-4">
                      <Input label="Amount (₹)" type="number" value={debitForm.amount} onChange={e => setDebitForm({...debitForm, amount: e.target.value})}/>
                      <Input label="Charge Date" type="date" value={debitForm.date} onChange={e => setDebitForm({...debitForm, date: e.target.value})}/>
                  </div>
                  <div className="p-6 flex gap-3 bg-slate-50">
                      <Button variant="ghost" className="flex-1" onClick={() => setIsDebitModalOpen(false)}>Cancel</Button>
                      <Button className="flex-1" isLoading={creatingDebit} onClick={handleSubmitDebit}>Schedule</Button>
                  </div>
               </div>
          </div>
      )}
    </div>
  );
};

export const ManageCustomers: React.FC = () => {
    const { state } = useOnboarding();
    const apiKey = state.config.apiKey;

    const [customers, setCustomers] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [progressMsg, setProgressMsg] = useState('');
    const [search, setSearch] = useState('');
    const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

    useEffect(() => {
        calculateAggregates();
    }, []);

    const calculateAggregates = async () => {
        setLoading(true);
        try {
            const allCustomers = await DatabaseService.getAllCustomers();
            const allDebits = await DatabaseService.getAllDebits();
            const allLoans = await DatabaseService.getAllMandates(); // Using mandates as a proxy for link count

            const statsByCustomer: Record<string, any> = {};
            allDebits.forEach((d: any) => {
                const cid = typeof d.customer === 'string' ? d.customer : (d.customer?.id || null);
                if (!cid) return;
                if (!statsByCustomer[cid]) statsByCustomer[cid] = { pending: 0, recovered: 0 };
                const s = (d.status||'').toLowerCase();
                const amt = (Number(d.amount)||0)/100;
                if (['confirmed','settled','successful'].includes(s)) statsByCustomer[cid].recovered += amt;
                else if (['pending','created','processing'].includes(s)) statsByCustomer[cid].pending += amt;
            });

            const aggregated = allCustomers.map((c: any) => ({
                ...c,
                stats: statsByCustomer[c.id] || { pending: 0, recovered: 0 }
            }));

            setCustomers(aggregated);
        } catch (e) { console.error(e); } finally { setLoading(false); }
    };

    const handleSync = async () => {
        if (!apiKey) return alert("API Key Required");
        setLoading(true);
        try {
            setProgressMsg("Syncing customer base...");
            await LotusService.syncAllCustomers(apiKey, setProgressMsg);
            setProgressMsg("Fetching installment history...");
            await LotusService.syncAllAchDebits(apiKey, setProgressMsg);
            await calculateAggregates();
        } catch (e) { alert("Sync Failed"); } finally { setLoading(false); setProgressMsg(''); }
    };

    if (selectedCustomerId && apiKey) {
        return <CustomerProfile customerId={selectedCustomerId} apiKey={apiKey} onBack={() => setSelectedCustomerId(null)} />;
    }

    return (
        <div className="bg-white rounded-2xl shadow-xl p-8 animate-fade-in border border-slate-100">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
                <div>
                    <h2 className="text-3xl font-extrabold text-slate-800">Customer Portals</h2>
                    <p className="text-slate-500 text-sm">Review ledgers, active loans, and mandate health.</p>
                </div>
                <div className="flex items-center gap-3">
                    {progressMsg && <span className="text-xs text-indigo-600 font-bold animate-pulse">{progressMsg}</span>}
                    <Button onClick={handleSync} disabled={loading} variant="outline" size="sm">
                        <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Refresh All
                    </Button>
                </div>
            </div>

            <div className="mb-8 max-w-md relative">
                <Input 
                    label=""
                    placeholder="Search by name, phone or ID..." 
                    value={search} 
                    onChange={e => setSearch(e.target.value)} 
                    containerClassName="mb-0"
                    className="pl-12 h-12 text-base rounded-2xl border-slate-200"
                />
                <Search className="w-5 h-5 absolute left-4 top-3.5 text-slate-400" />
            </div>

            <div className="grid md:grid-cols-2 gap-6">
                {customers.filter(c => (c.name || '').toLowerCase().includes(search.toLowerCase())).map(c => (
                    <div key={c.id} className="p-6 rounded-2xl border border-slate-200 hover:border-indigo-500 transition-all hover:shadow-lg group bg-slate-50/50">
                        <div className="flex justify-between items-start mb-4">
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 bg-indigo-600 text-white rounded-xl flex items-center justify-center font-bold text-lg shadow-lg shadow-indigo-100">
                                    {c.name?.charAt(0) || 'C'}
                                </div>
                                <div>
                                    <h4 className="font-bold text-slate-800 uppercase text-sm">{c.name || 'Anonymous'}</h4>
                                    <p className="text-xs text-slate-400">{c.mobile || '-'}</p>
                                </div>
                            </div>
                            <Button size="xs" variant="ghost" className="text-indigo-600 font-bold" onClick={() => setSelectedCustomerId(c.id)}>
                                View Ledger <ArrowRight size={14} className="ml-1"/>
                            </Button>
                        </div>
                        <div className="grid grid-cols-2 gap-4 bg-white p-4 rounded-xl border border-slate-100 shadow-sm">
                            <div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase mb-1">Recovered</p>
                                <p className="text-sm font-bold text-green-600">₹ {c.stats.recovered.toLocaleString()}</p>
                            </div>
                            <div>
                                <p className="text-[10px] text-slate-400 font-bold uppercase mb-1">Due Amount</p>
                                <p className="text-sm font-bold text-orange-600">₹ {c.stats.pending.toLocaleString()}</p>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

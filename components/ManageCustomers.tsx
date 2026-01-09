
import React, { useState, useEffect } from 'react';
import { DatabaseService } from '../services/databaseService';
import { Input } from './ui/Input';
import { Search, RefreshCw, AlertCircle, IndianRupee, Loader2, ArrowLeft, Building2, FileCheck, History, User, Filter, AlertTriangle, Code, Plus, X, Calendar, FileText } from 'lucide-react';
import { Button } from './ui/Button';
import { LotusService } from '../services/lotusPayService';
import { useOnboarding } from '../contexts/OnboardingContext';

// --- Helper for Debug Display ---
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

interface CustomerAggregated {
    id: string;
    name: string;
    mobile: string;
    email: string;
    pendingCount: number;
    rejectedCount: number;
    pendingAmount: number;
    confirmedAmount: number;
    hasMissingName?: boolean;
}

const safeDate = (dateStr: string | undefined | null) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const CustomerProfile: React.FC<{ customerId: string, apiKey: string, onBack: () => void }> = ({ customerId, apiKey, onBack }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState<'all' | 'confirmed'>('all');
  const [debugData, setDebugData] = useState<any>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [loans, setLoans] = useState<any[]>([]);
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);

  // Modal State for Creating Debit
  const [debitModal, setDebitModal] = useState<{ isOpen: boolean, mandateId: string | null }>({ isOpen: false, mandateId: null });
  const [debitForm, setDebitForm] = useState({ amount: '', date: new Date().toISOString().split('T')[0] });
  const [creatingDebit, setCreatingDebit] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const details = await LotusService.getCustomerFullDetails(apiKey, customerId);
        setDebugData(details); 
        
        const dbDebits = await DatabaseService.getAllDebits(); 
        
        const myMandateIds = details.mandates.map((m:any) => m.id);
        const myDebits = dbDebits.filter((d: any) => {
             if (d.customer === customerId) return true;
             const mid = d.mandate_id || d.mandate;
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

  const safeAmount = (amt: any): string => {
      if (amt === undefined || amt === null || isNaN(Number(amt))) return '-';
      return `₹${(Number(amt) / 100).toFixed(2)}`;
  };

  const handleOpenDebitModal = (mid: string) => {
      setDebitModal({ isOpen: true, mandateId: mid });
      setDebitForm({ amount: '', date: new Date().toISOString().split('T')[0] });
  };

  const handleSubmitDebit = async () => {
      if (!debitModal.mandateId || !debitForm.amount || !debitForm.date) return;
      setCreatingDebit(true);
      try {
          const res = await LotusService.createAchDebit(
              apiKey, 
              debitModal.mandateId, 
              parseFloat(debitForm.amount), 
              debitForm.date, 
              "Manual Profile Create"
          );
          if (res.error) throw new Error(res.error.message);
          
          alert("ACH Debit Created Successfully!");
          setDebitModal({ isOpen: false, mandateId: null });
          setRefreshTrigger(prev => prev + 1);
      } catch (e: any) {
          alert(`Failed: ${e.message}`);
      } finally {
          setCreatingDebit(false);
      }
  };

  if (loading) return <div className="flex flex-col items-center justify-center p-20 text-indigo-600"><Loader2 className="w-10 h-10 animate-spin mb-4"/><p>Loading full customer profile...</p></div>;
  if (!data) return <div className="p-12 text-center text-slate-500">Failed to load profile. <br/><Button onClick={onBack} className="mt-4">Go Back</Button></div>;

  const { customer, banks, mandates, achDebits } = data;

  const confirmedDebits = achDebits.filter((d: any) => {
      const s = (d.status || '').toLowerCase();
      return s === 'confirmed' || s === 'settled' || s === 'successful';
  });
  
  const confirmedTotal = confirmedDebits.reduce((acc: number, d: any) => acc + (Number(d.amount) || 0), 0) / 100;
  
  const displayedDebits = achDebits.filter((d: any) => {
      if (selectedLoanId) {
          const ref = d.reference_creditor || '';
          return ref.includes(selectedLoanId);
      }
      if (filterMode === 'confirmed') return confirmedDebits.includes(d);
      return true;
  });

  return (
    <div className="animate-fade-in space-y-6 pb-20 relative">
      <div className="flex items-center gap-4 mb-2">
        <Button variant="ghost" onClick={onBack} size="sm" className="text-slate-600 hover:text-indigo-600">
            <ArrowLeft className="w-4 h-4 mr-2"/> Back to List
        </Button>
      </div>

      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-slate-800">Customer Profile</h2>
        <span className="text-xs font-mono text-slate-400 bg-slate-100 px-2 py-1 rounded">ID: {customerId}</span>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Customer Info */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
           <div className="flex items-center gap-3 mb-4 text-indigo-600">
             <div className="p-2 bg-indigo-50 rounded-lg"><User className="w-5 h-5"/></div>
             <h3 className="font-bold text-slate-700">Personal Details</h3>
           </div>
           <div className="space-y-4 text-sm">
             <div>
                <p className="text-slate-400 text-xs uppercase font-semibold tracking-wider mb-1">Full Name</p>
                <p className="font-bold uppercase text-slate-800 text-lg">{customer.name || customer.debtor_account_name || 'No Name'}</p>
             </div>
             <div>
                <p className="text-slate-400 text-xs uppercase font-semibold tracking-wider mb-1">Contact Info</p>
                <p className="text-slate-700 font-medium">{customer.mobile}</p>
                <p className="text-slate-500 truncate" title={customer.email}>{customer.email}</p>
             </div>
           </div>
        </div>

        {/* Bank Info */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
           <div className="flex items-center gap-3 mb-4 text-teal-600">
             <div className="p-2 bg-teal-50 rounded-lg"><Building2 className="w-5 h-5"/></div>
             <h3 className="font-bold text-slate-700">Bank Accounts ({banks.length})</h3>
           </div>
           <div className="space-y-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
             {banks.map((b: any, i: number) => (
               <div key={i} className="p-3 bg-slate-50/80 rounded-lg border border-slate-100 text-sm">
                 <div className="flex justify-between items-start mb-1">
                    <p className="font-bold text-slate-700">{b.bank || b.bank_name || 'Bank Account'}</p>
                    <span className="text-xs px-1.5 py-0.5 bg-white border border-slate-200 rounded text-slate-500 capitalize">{b.account_type || 'N/A'}</span>
                 </div>
                 <p className="text-slate-600 font-mono tracking-wide">{b.account_number || '****'}</p>
                 <p className="text-xs text-slate-500 mt-1">IFSC: <span className="font-mono text-slate-700">{b.ifsc || b.debtor_agent_mmbid || '-'}</span></p>
               </div>
             ))}
             {banks.length === 0 && <p className="text-slate-400 text-xs italic">No bank details fetched.</p>}
           </div>
        </div>

        {/* Mandate Summary */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
           <div className="flex items-center gap-3 mb-4 text-blue-600">
             <div className="p-2 bg-blue-50 rounded-lg"><FileCheck className="w-5 h-5"/></div>
             <h3 className="font-bold text-slate-700">Mandates ({mandates.length})</h3>
           </div>
           <div className="space-y-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
              {mandates.map((m: any) => (
                <div key={m.id} className="p-3 bg-white rounded-lg border border-slate-200 text-sm shadow-sm hover:border-blue-200 transition-colors">
                   <div className="flex justify-between items-center mb-2">
                     <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${['active','authorized'].includes(m.status?.toLowerCase()) ?'bg-green-100 text-green-700':'bg-yellow-100 text-yellow-700'}`}>
                       {m.status || 'Unknown'}
                     </span>
                     <span className="text-xs font-mono text-slate-400">{m.id}</span>
                   </div>
                   <p className="text-xs text-slate-500 mb-3">{m.bank_name || 'Bank'} •••• {m.account_number_last_4}</p>
                   
                   <Button size="xs" variant="secondary" className="w-full" onClick={() => handleOpenDebitModal(m.id)}>
                       <Plus className="w-3 h-3 mr-1" /> Create ACH Debit
                   </Button>
                </div>
              ))}
              {mandates.length === 0 && <p className="text-slate-400 text-xs italic">No mandates found.</p>}
           </div>
        </div>

        {/* Loan History */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
           <div className="flex items-center gap-3 mb-4 text-violet-600">
             <div className="p-2 bg-violet-50 rounded-lg"><FileText className="w-5 h-5"/></div>
             <h3 className="font-bold text-slate-700">Loan History ({loans.length})</h3>
           </div>
           <div className="space-y-3 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
              {loans.map((l: any) => (
                <div 
                    key={l.loanId} 
                    className={`p-3 rounded-lg border text-sm shadow-sm cursor-pointer transition-colors ${selectedLoanId === l.loanId ? 'bg-violet-50 border-violet-300' : 'bg-white border-slate-200 hover:border-violet-200'}`}
                    onClick={() => setSelectedLoanId(selectedLoanId === l.loanId ? null : l.loanId)}
                >
                   <div className="flex justify-between items-center mb-1">
                     <span className="font-bold text-slate-700">₹ {Number(l.loanAmount).toLocaleString('en-IN')}</span>
                     <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${l.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                       {l.status}
                     </span>
                   </div>
                   <div className="flex justify-between items-end">
                       <div>
                           <p className="text-xs font-mono text-slate-500">{l.loanId}</p>
                           <p className="text-[10px] text-slate-400">
                               {safeDate(l.createdAt)}
                           </p>
                       </div>
                       {selectedLoanId === l.loanId && <span className="text-[10px] text-violet-600 font-bold">Viewing</span>}
                   </div>
                </div>
              ))}
              {loans.length === 0 && <p className="text-slate-400 text-xs italic">No loans recorded.</p>}
           </div>
        </div>
      </div>

      {/* Confirmed Amount Breakdown */}
      <div className="bg-green-50 border border-green-200 rounded-lg p-4 flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
              <h4 className="text-green-800 font-bold text-sm uppercase tracking-wide flex items-center gap-2">
                  <IndianRupee className="w-4 h-4"/> Confirmed Amount Calculation
              </h4>
              <p className="text-green-700 text-xs mt-1">
                  Total of <strong>{confirmedDebits.length}</strong> debits with status: <em>confirmed, settled, successful</em>.
              </p>
          </div>
          <div className="text-right">
              <span className="block text-2xl font-bold text-green-700">₹ {confirmedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              <button 
                  onClick={() => { setFilterMode(filterMode === 'all' ? 'confirmed' : 'all'); setSelectedLoanId(null); }}
                  className="text-xs text-green-600 underline font-medium hover:text-green-800"
              >
                  {filterMode === 'all' ? 'Show Only Confirmed Rows' : 'Show All Rows'}
              </button>
          </div>
      </div>

      {/* EMI Debits Table */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center gap-2 justify-between">
           <div className="flex items-center gap-2">
               <div className="p-1.5 bg-orange-100 text-orange-600 rounded"><History className="w-4 h-4"/></div>
               <h3 className="font-bold text-slate-700 text-sm uppercase tracking-wide">
                   EMI Debit History ({displayedDebits.length})
                   {selectedLoanId && <span className="ml-2 text-violet-600 normal-case bg-violet-50 px-2 py-0.5 rounded text-xs border border-violet-100">Filtered by {selectedLoanId}</span>}
               </h3>
           </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 min-w-[120px]">Debit ID / Date</th>
                <th className="px-4 py-3 min-w-[140px]">Reference</th>
                <th className="px-4 py-3 min-w-[150px]">Bank Info</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
               {displayedDebits.map((d: any) => (
                 <tr key={d.id} className="hover:bg-slate-50 transition-colors group">
                    <td className="px-4 py-3 align-top">
                        <div className="flex flex-col">
                            <span className="font-mono text-xs font-bold text-indigo-600 mb-1 select-all">{d.id}</span>
                            <span className="text-slate-500 text-xs">
                                {safeDate(d.date_charge || d.date)}
                            </span>
                        </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                        <div className="flex flex-col gap-1">
                             <span className="text-xs text-slate-700 font-medium">
                                {d.reference_creditor || '-'}
                            </span>
                             <span className="text-xs text-slate-400 font-mono">
                                MD: {d.mandate_id || d.mandate || '-'}
                            </span>
                        </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                        <div className="flex flex-col gap-1">
                            {d.umrn ? (
                                <div className="flex items-center gap-1 text-xs text-slate-700">
                                    <span className="text-slate-400 text-[10px] uppercase">UMRN:</span>
                                    <span className="font-mono">{d.umrn}</span>
                                </div>
                            ) : <span className="text-[10px] text-slate-300 italic">No UMRN</span>}
                            
                            {d.utr ? (
                                <div className="flex items-center gap-1 text-xs text-slate-700">
                                    <span className="text-slate-400 text-[10px] uppercase">UTR:</span>
                                    <span className="font-mono">{d.utr}</span>
                                </div>
                            ) : <span className="text-[10px] text-slate-300 italic">No UTR</span>}
                        </div>
                    </td>
                    <td className="px-4 py-3 text-right align-top">
                         <span className={`font-mono font-bold text-sm ${
                             ['confirmed', 'successful', 'settled'].includes((d.status||'').toLowerCase()) ? 'text-green-600' : 'text-slate-700'
                         }`}>
                             {safeAmount(d.amount)}
                         </span>
                    </td>
                    <td className="px-4 py-3 text-center align-top">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                        d.status==='confirmed'||d.status==='successful'||d.status==='settled' ? 'bg-green-50 text-green-700 border border-green-100' :
                        d.status==='pending'||d.status==='processing'||d.status==='created' ? 'bg-yellow-50 text-yellow-700 border border-yellow-100' :
                        'bg-red-50 text-red-700 border border-red-100'
                      }`}>
                         {d.status}
                      </span>
                    </td>
                 </tr>
               ))}
               {displayedDebits.length === 0 && (
                   <tr><td colSpan={5} className="p-8 text-center text-slate-400 italic">No matching debits found.</td></tr>
               )}
            </tbody>
          </table>
        </div>
      </div>
      <DebugJSON data={debugData} label="Raw Profile Data" />

      {/* CREATE DEBIT MODAL */}
      {debitModal.isOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-fade-in">
              <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm animate-scale-in">
                  <div className="flex justify-between items-center p-4 border-b border-slate-100">
                      <h3 className="font-bold text-slate-800">Create ACH Debit</h3>
                      <button onClick={() => setDebitModal({ isOpen: false, mandateId: null })} className="text-slate-400 hover:text-slate-600">
                          <X size={20} />
                      </button>
                  </div>
                  <div className="p-6 space-y-4">
                      <div className="p-3 bg-blue-50 rounded-lg text-xs text-blue-700 mb-2">
                          Creating debit for Mandate <span className="font-mono font-bold">{debitModal.mandateId}</span>
                      </div>
                      
                      <Input 
                        label="Amount (₹)" 
                        type="number" 
                        placeholder="e.g. 500" 
                        value={debitForm.amount}
                        onChange={(e) => setDebitForm(prev => ({ ...prev, amount: e.target.value }))}
                      />
                      
                      <Input 
                        label="Charge Date" 
                        type="date"
                        value={debitForm.date}
                        onChange={(e) => setDebitForm(prev => ({ ...prev, date: e.target.value }))}
                      />
                  </div>
                  <div className="p-4 bg-slate-50 rounded-b-xl flex gap-3 justify-end">
                      <Button variant="ghost" onClick={() => setDebitModal({ isOpen: false, mandateId: null })}>Cancel</Button>
                      <Button onClick={handleSubmitDebit} isLoading={creatingDebit} className="bg-blue-600 hover:bg-blue-700">
                          <Calendar className="w-4 h-4 mr-2" /> Schedule
                      </Button>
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

    const [customers, setCustomers] = useState<CustomerAggregated[]>([]);
    const [loading, setLoading] = useState(false);
    const [progressMsg, setProgressMsg] = useState('');
    const [search, setSearch] = useState('');
    const [sortConfig, setSortConfig] = useState<{ key: keyof CustomerAggregated, direction: 'asc' | 'desc' } | null>({
        key: 'pendingAmount',
        direction: 'desc'
    });
    const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);

    // Track enrichment
    const [enrichingIds, setEnrichingIds] = useState<Set<string>>(new Set());
    const enrichmentAttempts = React.useRef<Record<string, number>>({});

    useEffect(() => {
        calculateAggregates();
    }, []);

    const calculateAggregates = async () => {
        setLoading(true);
        try {
            const [allCustomers, allMandates, allDebits] = await Promise.all([
                DatabaseService.getAllCustomers(),
                DatabaseService.getAllMandates(),
                DatabaseService.getAllDebits()
            ]);

            const mandateToCustomer: Record<string, string> = {};
            allMandates.forEach((m: any) => {
                if (m.customer) {
                    const cid = typeof m.customer === 'string' ? m.customer : m.customer.id;
                    mandateToCustomer[m.id] = cid;
                }
            });

            const statsByCustomer: Record<string, { pendingCount: number, rejectedCount: number, pendingAmount: number, confirmedAmount: number }> = {};
            
            allDebits.forEach((d: any) => {
                let custId = null;
                const mid = d.mandate_id || d.mandate;
                
                if (mid) {
                    if (typeof mid === 'string' && mandateToCustomer[mid]) custId = mandateToCustomer[mid];
                    else if (typeof mid === 'object' && mid.id && mandateToCustomer[mid.id]) custId = mandateToCustomer[mid.id];
                }
                
                if (!custId && d.customer) {
                    custId = typeof d.customer === 'string' ? d.customer : d.customer.id;
                }

                if (!custId) return;

                if (!statsByCustomer[custId]) {
                    statsByCustomer[custId] = { pendingCount: 0, rejectedCount: 0, pendingAmount: 0, confirmedAmount: 0 };
                }

                const status = (d.status || '').toLowerCase();
                const amount = (Number(d.amount) || 0) / 100;

                if (status === 'pending' || status === 'processing' || status === 'created') {
                    statsByCustomer[custId].pendingCount++;
                    statsByCustomer[custId].pendingAmount += amount;
                } else if (status === 'failed' || status === 'rejected' || status === 'bounced') {
                    statsByCustomer[custId].rejectedCount++;
                } else if (status === 'confirmed' || status === 'settled' || status === 'successful') {
                    statsByCustomer[custId].confirmedAmount += amount;
                }
            });

            const aggregated: CustomerAggregated[] = allCustomers.map((c: any) => {
                const stats = statsByCustomer[c.id] || { pendingCount: 0, rejectedCount: 0, pendingAmount: 0, confirmedAmount: 0 };
                const hasName = c.name && c.name !== 'No Name';
                return {
                    id: c.id,
                    name: hasName ? c.name : (c.debtor_account_name || 'No Name'),
                    mobile: c.mobile || c.phone || '-',
                    email: c.email || '-',
                    hasMissingName: !hasName && !c.debtor_account_name,
                    ...stats
                };
            });

            setCustomers(aggregated);

        } catch (e) {
            console.error("Aggregation failed", e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!apiKey || customers.length === 0) return;
        const toEnrich = customers.filter(c => c.hasMissingName && !enrichingIds.has(c.id));
        
        const processEnrichment = async () => {
            for (const c of toEnrich) {
                 if ((enrichmentAttempts.current[c.id] || 0) > 2) continue; 
                 setEnrichingIds(prev => new Set(prev).add(c.id));
                 enrichmentAttempts.current[c.id] = (enrichmentAttempts.current[c.id] || 0) + 1;

                 try {
                     const updated = await LotusService.getCustomer(apiKey, c.id);
                     if (updated && updated.name && updated.name !== 'No Name') {
                         setCustomers(prev => prev.map(p => p.id === c.id ? { ...p, name: updated.name, hasMissingName: false } : p));
                     }
                 } catch(e) { } 
                 finally {
                     setEnrichingIds(prev => { const next = new Set(prev); next.delete(c.id); return next; });
                 }
                 await new Promise(r => setTimeout(r, 200)); 
            }
        };

        if (toEnrich.length > 0) processEnrichment();
    }, [customers, apiKey]); 

    const handleSyncCustomers = async () => {
        if (!apiKey) return alert("Configure API Key");
        setLoading(true);
        try {
            setProgressMsg("1/4 Syncing Customers...");
            await LotusService.syncAllCustomers(apiKey, (msg) => setProgressMsg(msg));
            
            setProgressMsg("2/4 Syncing Mandates (Linking Customers)...");
            await LotusService.syncAllMandates(apiKey, (msg) => setProgressMsg(msg));
            
            setProgressMsg("3/4 Syncing Debits (Details & Status)...");
            await LotusService.syncAllAchDebits(apiKey, (msg) => setProgressMsg(msg), true);
            
            setProgressMsg("4/4 Calculating Metrics...");
            await calculateAggregates();
        } catch(e) {
            console.error(e);
            alert("Sync failed. Check console.");
        } finally {
            setLoading(false);
            setProgressMsg('');
        }
    };

    const handleSort = (key: keyof CustomerAggregated) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
        setSortConfig({ key, direction });
    };

    const filtered = customers.filter(c => {
        const q = search.toLowerCase();
        return c.name.toLowerCase().includes(q) || c.mobile.includes(q) || c.id.toLowerCase().includes(q);
    });

    const sorted = [...filtered].sort((a, b) => {
        if (!sortConfig) return 0;
        const valA = a[sortConfig.key];
        const valB = b[sortConfig.key];
        if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
        if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
    });

    if (selectedCustomerId && apiKey) {
        return <CustomerProfile customerId={selectedCustomerId} apiKey={apiKey} onBack={() => setSelectedCustomerId(null)} />;
    }

    return (
        <div className="bg-white rounded-xl shadow-lg p-6 animate-fade-in border border-slate-100">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-slate-800">Manage Customers</h2>
                    <p className="text-slate-500 text-sm">Overview of {customers.length} registered customers and their EMI health.</p>
                </div>
                <div className="flex items-center gap-2">
                    {progressMsg && <span className="text-xs text-indigo-600 animate-pulse font-medium mr-2">{progressMsg}</span>}
                    <Button onClick={handleSyncCustomers} disabled={loading} variant="outline" size="sm">
                        <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Refresh Data
                    </Button>
                </div>
            </div>

            <div className="mb-4 max-w-md relative">
                <Input 
                    label=""
                    placeholder="Search Name, Mobile..." 
                    value={search} 
                    onChange={e => setSearch(e.target.value)} 
                    containerClassName="mb-0"
                    className="pl-10"
                />
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left whitespace-nowrap">
                    <thead className="bg-slate-50 text-slate-600 font-bold uppercase text-xs">
                        <tr>
                            <th className="px-6 py-4 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('name')}>Customer</th>
                            <th className="px-6 py-4">Contact</th>
                            <th className="px-6 py-4 text-center cursor-pointer hover:bg-slate-100" onClick={() => handleSort('pendingCount')}>Pending Debits</th>
                            <th className="px-6 py-4 text-center cursor-pointer hover:bg-slate-100" onClick={() => handleSort('rejectedCount')}>Rejected</th>
                            <th className="px-6 py-4 text-right cursor-pointer hover:bg-slate-100" onClick={() => handleSort('confirmedAmount')}>Confirmed Amt</th>
                            <th className="px-6 py-4 text-right cursor-pointer hover:bg-slate-100" onClick={() => handleSort('pendingAmount')}>Pending Amt</th>
                            <th className="px-6 py-4 text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                        {sorted.length === 0 ? (
                            <tr><td colSpan={7} className="p-8 text-center text-slate-400">No customers found.</td></tr>
                        ) : (
                            sorted.map(c => (
                                <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className={`text-sm ${c.name === 'No Name' ? 'text-slate-400 italic' : 'font-bold uppercase text-slate-700'}`}>
                                                {c.name}
                                            </span>
                                            <span className="text-[10px] font-mono text-slate-400">{c.id}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col text-slate-600">
                                            <span>{c.mobile}</span>
                                            <span className="text-xs text-slate-400 truncate max-w-[150px]" title={c.email}>{c.email}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        {c.pendingCount > 0 ? (
                                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-yellow-100 text-yellow-700 text-xs font-bold mx-auto">
                                                {c.pendingCount}
                                            </span>
                                        ) : <span className="text-slate-300">-</span>}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        {c.rejectedCount > 0 ? (
                                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-red-100 text-red-700 text-xs font-bold mx-auto">
                                                {c.rejectedCount}
                                            </span>
                                        ) : <span className="text-slate-300">-</span>}
                                    </td>
                                    <td className="px-6 py-4 text-right font-medium text-green-600">
                                        {c.confirmedAmount > 0 ? `₹ ${c.confirmedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                                    </td>
                                    <td className="px-6 py-4 text-right font-medium text-slate-600">
                                        {c.pendingAmount > 0 ? `₹ ${c.pendingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '-'}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <button 
                                            onClick={() => setSelectedCustomerId(c.id)}
                                            className="text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline"
                                        >
                                            View Profile
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

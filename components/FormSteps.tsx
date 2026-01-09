
import React, { useMemo, useState, useEffect } from 'react';
import { useOnboarding } from '../contexts/OnboardingContext';
import { Input } from './ui/Input';
import { BusinessSearch } from './BusinessSearch';
import { Button } from './ui/Button';
import { User, Calculator, Building2, Loader2, CheckCircle, AlertCircle, RefreshCw, Send, Check, Search, CreditCard, ChevronDown, ChevronRight, ChevronUp, Plus, FileText, ExternalLink, Database, Cloud, Code, UserCheck } from 'lucide-react';
import { MandateAuthMode, ScheduleItem, Mandate, LoanApplication } from '../types';
import { LotusService } from '../services/lotusPayService';
import { DatabaseService } from '../services/databaseService';

// --- Helper for Debug Display ---
const DebugJSON: React.FC<{ data: any, label?: string }> = ({ data, label = "Raw API Response" }) => {
    if (!data) return null;
    return (
        <div className="mt-4 border border-slate-300 rounded-lg overflow-hidden bg-slate-900 text-slate-50 text-xs font-mono">
            <div className="bg-slate-800 px-3 py-1 text-slate-400 font-bold uppercase text-[10px] flex items-center gap-2">
                <Code size={12} /> {label}
            </div>
            <div className="p-3 overflow-x-auto max-h-60 custom-scrollbar">
                <pre>{JSON.stringify(data, null, 2)}</pre>
            </div>
        </div>
    );
};

// --- Smart Row Component for Self-Healing Data ---
const CustomerRow: React.FC<{
    initialData: any;
    apiKey: string;
    onSelectForMandate: (c: any) => void;
    onSelectForDebit: (c: any, mid: string) => void;
}> = ({ initialData, apiKey, onSelectForMandate, onSelectForDebit }) => {
    const [customer, setCustomer] = useState(initialData);
    const [isExpanded, setIsExpanded] = useState(false);
    const [details, setDetails] = useState<any>(null);
    const [loadingDetails, setLoadingDetails] = useState(false);
    const [enriching, setEnriching] = useState(false);

    // Auto-enrich if name is missing
    useEffect(() => {
        const isMissingData = !customer.name || customer.name === 'No Name' || !customer.email;
        if (isMissingData && apiKey) {
            setEnriching(true);
            LotusService.getCustomer(apiKey, customer.id)
                .then(fullDetails => {
                    if (fullDetails) {
                         setCustomer((prev: any) => ({
                             ...prev,
                             ...fullDetails,
                             name: fullDetails.name || fullDetails.debtor_account_name || 'No Name'
                         }));
                    }
                })
                .catch(err => console.error("Auto-fetch failed", err))
                .finally(() => setEnriching(false));
        }
    }, [customer.id, apiKey]); // Run once on mount if data missing

    const toggleExpand = async () => {
        if (isExpanded) {
            setIsExpanded(false);
            return;
        }
        setIsExpanded(true);
        if (!details) {
            setLoadingDetails(true);
            try {
                const full = await LotusService.getCustomerFullDetails(apiKey, customer.id);
                setDetails(full);
            } catch (e) {
                console.error(e);
            } finally {
                setLoadingDetails(false);
            }
        }
    };

    return (
        <>
            <tr 
                className={`hover:bg-slate-50 transition-colors cursor-pointer ${isExpanded ? 'bg-slate-50' : ''}`}
                onClick={toggleExpand}
            >
                <td className="px-4 py-3 font-mono text-slate-500 text-xs">{customer.id}</td>
                <td className="px-4 py-3 font-medium text-slate-800">
                    {enriching ? <span className="flex items-center gap-2 text-slate-400"><Loader2 className="w-3 h-3 animate-spin"/> Loading...</span> : (customer.name || 'No Name')}
                </td>
                <td className="px-4 py-3 text-slate-600">
                    <div className="flex flex-col">
                        <span>{customer.email || '-'}</span>
                        <span className="text-xs text-slate-400">{customer.mobile || customer.phone || '-'}</span>
                    </div>
                </td>
                <td className="px-4 py-3 text-right">
                    <Button size="xs" variant="ghost" className="inline-flex">
                        {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </Button>
                </td>
            </tr>
            {isExpanded && (
                <tr>
                    <td colSpan={4} className="px-4 py-4 bg-slate-50 border-b border-slate-100 shadow-inner">
                        {loadingDetails ? (
                            <div className="flex justify-center p-4"><Loader2 className="animate-spin text-slate-400" /></div>
                        ) : (
                            <div className="space-y-4 animate-fade-in">
                                {/* Details Grid */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm bg-white p-3 rounded border border-slate-200">
                                    <div>
                                        <p className="text-slate-500 text-xs uppercase font-bold mb-1">Customer Info</p>
                                        <p><strong>Name:</strong> {details?.customer?.name || customer.name || 'N/A'}</p>
                                        <p><strong>Email:</strong> {details?.customer?.email || customer.email || 'N/A'}</p>
                                        <p><strong>Mobile:</strong> {details?.customer?.mobile || customer.mobile || 'N/A'}</p>
                                        <p><strong>Ref:</strong> {details?.customer?.reference1 || 'N/A'}</p>
                                    </div>
                                    <div>
                                        <p className="text-slate-500 text-xs uppercase font-bold mb-1">Linked Objects</p>
                                        <p><strong>Bank Accounts:</strong> {details?.banks?.length || 0}</p>
                                        <p><strong>Mandates:</strong> {details?.mandates?.length || 0}</p>
                                        <p><strong>ACH Debits:</strong> {details?.achDebits?.length || 0}</p>
                                    </div>
                                </div>

                                {/* Mandates List */}
                                <div>
                                    <h4 className="text-xs font-bold text-slate-700 uppercase mb-2">Active Mandates</h4>
                                    {(details?.mandates || []).length === 0 ? (
                                        <p className="text-slate-400 text-sm italic">No active mandates found.</p>
                                    ) : (
                                        <div className="space-y-2">
                                            {details.mandates.map((m: any) => (
                                                <div key={m.id} className="bg-white border border-slate-200 p-3 rounded flex justify-between items-center hover:border-indigo-300 transition-colors">
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-mono text-xs font-bold bg-slate-100 px-1 rounded">{m.id}</span>
                                                            <span className={`text-xs px-2 py-0.5 rounded font-bold uppercase ${m.status === 'active' || m.status === 'authorized' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{m.status}</span>
                                                        </div>
                                                        <p className="text-xs text-slate-500 mt-1">
                                                            {m.debtor_agent_name || m.bank_name || 'Bank'} • {m.debtor_account_number || m.account_number_last_4} • Limit: {m.mandate_limit || m.amount_maximum}
                                                        </p>
                                                    </div>
                                                    <Button size="xs" variant="primary" onClick={(e) => { e.stopPropagation(); onSelectForDebit(details.customer, m.id); }}>
                                                        Select for EMI
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* Actions Toolbar */}
                                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                                    <Button size="sm" variant="secondary" onClick={() => onSelectForDebit(details.customer, details.mandates?.[0]?.id)}>
                                        <Calculator className="w-3 h-3 mr-1" /> Create ACH Debit
                                    </Button>
                                    <Button size="sm" variant="outline" onClick={() => onSelectForMandate(details.customer)}>
                                        <Plus className="w-3 h-3 mr-1" /> Create New Mandate
                                    </Button>
                                    <Button size="sm" variant="ghost" onClick={() => window.open(`https://api.lotuspay.com/v1/customers/${customer.id}`, '_blank')}>
                                        <ExternalLink className="w-3 h-3 mr-1" /> API View
                                    </Button>
                                </div>
                                
                                <DebugJSON data={details} label={`API Response: GET /customers/${customer.id}`} />
                            </div>
                        )}
                    </td>
                </tr>
            )}
        </>
    );
};


export const CustomerStep: React.FC = () => {
  const { state, updateField, setLotusIds, nextStep } = useOnboarding();
  const { customer, config, lotusIds } = state;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [debugData, setDebugData] = useState<any>(null);

  const [mode, setMode] = useState<'new' | 'existing'>('new');
  const [searchQuery, setSearchQuery] = useState('');
  const [allCustomers, setAllCustomers] = useState<any[]>([]);
  const [filteredCustomers, setFilteredCustomers] = useState<any[]>([]);
  const [fetchingList, setFetchingList] = useState(false);
  const [skip, setSkip] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [sourceType, setSourceType] = useState<'local' | 'cloud' | null>(null);

  const loadAndSyncCustomers = async (reset = false) => {
    if (!config.apiKey) {
        setError("Configure API Key first.");
        return;
    }
    
    setFetchingList(true);
    setError('');

    try {
        const localData = await DatabaseService.getAllCustomers();
        if (localData.length > 0) {
            if (reset) {
                setAllCustomers(localData);
                setFilteredCustomers(localData);
                setSourceType('local');
            }
        }
    } catch (e) {
        console.warn("Cache load failed", e);
    }

    try {
        const currentSkip = reset ? 0 : skip;
        const apiList = await LotusService.getCustomers(config.apiKey, 50, currentSkip);
        
        if (reset) setDebugData(apiList);

        if (apiList.length < 50) setHasMore(false);
        else setHasMore(true);

        if (reset) {
          setAllCustomers(apiList);
          setFilteredCustomers(apiList);
          setSkip(50);
        } else {
          setAllCustomers(prev => {
              const combined = [...prev, ...apiList];
              return Array.from(new Map(combined.map(c => [c.id, c])).values());
          });
          setSkip(prev => prev + 50);
        }
        setSourceType('cloud');
    } catch (e: any) {
        console.error("Sync failed", e);
        if (allCustomers.length === 0) {
            setError("Failed to sync with LotusPay. Checked local DB but found no records.");
        }
    } finally {
        setFetchingList(false);
    }
  };

  useEffect(() => {
    if (mode === 'existing') {
        loadAndSyncCustomers(true);
    }
  }, [mode, config.apiKey]);

  useEffect(() => {
    if (!searchQuery) {
      setFilteredCustomers(allCustomers);
      return;
    }
    const q = searchQuery.toLowerCase().trim();
    const filtered = allCustomers.filter(c => {
      const name = (c.name || c.debtor_account_name || '').toLowerCase();
      const email = (c.email || '').toLowerCase();
      const mobile = (c.mobile || c.phone || '').toString();
      const id = (c.id || '').toLowerCase();

      return name.includes(q) || email.includes(q) || mobile.includes(q) || id.includes(q);
    });
    setFilteredCustomers(filtered);
  }, [searchQuery, allCustomers]);

  const setCustomerContext = (cust: any) => {
      updateField('customer', 'fullName', cust.name || cust.debtor_account_name || '');
      updateField('customer', 'email', cust.email || '');
      updateField('customer', 'phone', cust.mobile || cust.phone || '');
      updateField('customer', 'reference1', cust.reference1 || '');
      updateField('customer', 'customerId', cust.id);
      setLotusIds({ customerId: cust.id });
  };

  const handleCreateNewMandate = (cust: any) => {
      setCustomerContext(cust);
      setLotusIds({ mandateId: null, sourceId: null });
      nextStep();
  };

  const handleCreateAchDebit = (cust: any, mandateId?: string) => {
      setCustomerContext(cust);
      if (mandateId) {
          setLotusIds({ mandateId, sourceStatus: 'authorized' });
          setTimeout(() => { nextStep(); setTimeout(nextStep, 50); }, 50);
      } else {
          alert("Please select a mandate first or create a new one.");
      }
  };

  const handleRegister = async () => {
    if (!config.apiKey) {
      setError("Please configure API Key in settings first.");
      return;
    }
    setLoading(true);
    setError('');
    setDebugData(null);
    try {
      const res = await LotusService.createCustomer(config.apiKey, customer);
      setDebugData(res);
      if (res.error) throw new Error(res.error.message);
      
      setLotusIds({ customerId: res.id });
      setTimeout(nextStep, 500);
    } catch (e: any) {
      setError(e.message || "Failed to create customer");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-indigo-100 rounded-full text-indigo-600">
           <User size={24} />
        </div>
        <div>
           <h2 className="text-xl font-bold text-slate-900">Step 1: Customer Details</h2>
           <p className="text-slate-500 text-sm">Register new or manage existing customers.</p>
        </div>
      </div>

      <div className="flex bg-slate-100 p-1 rounded-lg mb-6 w-fit">
          <button 
            onClick={() => { setMode('new'); setLotusIds({ customerId: null, mandateId: null }); }}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${mode === 'new' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
              New Registration
          </button>
          <button 
            onClick={() => setMode('existing')}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${mode === 'existing' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
              Existing Customer
          </button>
      </div>
      
      {mode === 'new' && (
        <>
            {lotusIds.customerId ? (
                <div className="mb-6 bg-green-50 border border-green-200 p-4 rounded-lg flex items-center gap-3 text-green-700">
                    <CheckCircle className="w-5 h-5" />
                    <div>
                        <p className="font-semibold">Customer Registered</p>
                        <p className="text-sm">ID: {lotusIds.customerId}</p>
                    </div>
                </div>
            ) : (
                <div className="grid md:grid-cols-2 gap-4 mb-6">
                    <Input 
                    label="Reference ID" 
                    placeholder="External Ref (e.g. Loan App ID)"
                    value={customer.reference1}
                    onChange={(e) => updateField('customer', 'reference1', e.target.value)}
                    />
                    <Input 
                    label="Full Name" 
                    placeholder="e.g. Rahul Sharma"
                    value={customer.fullName}
                    onChange={(e) => updateField('customer', 'fullName', e.target.value)}
                    />
                    <Input 
                    label="Email Address" 
                    type="email"
                    placeholder="rahul@example.com"
                    value={customer.email}
                    onChange={(e) => updateField('customer', 'email', e.target.value)}
                    />
                    <Input 
                    label="Mobile Number" 
                    type="tel"
                    placeholder="+91 98765 43210"
                    value={customer.phone}
                    onChange={(e) => updateField('customer', 'phone', e.target.value)}
                    />
                </div>
            )}
            {error && <p className="text-red-500 text-sm mb-4">{error}</p>}
            {!lotusIds.customerId && (
                <Button onClick={handleRegister} isLoading={loading} className="w-full">
                    Register Customer
                </Button>
            )}
            <DebugJSON data={debugData} label="API Response: Create Customer" />
        </>
      )}

      {mode === 'existing' && (
          <div className="space-y-4">
              <div className="flex gap-2 items-end">
                  <div className="flex-1">
                    <Input 
                        label="Search Name, Email or ID" 
                        placeholder="Type to filter..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        containerClassName="mb-0"
                    />
                  </div>
                  <Button variant="outline" onClick={() => loadAndSyncCustomers(true)} disabled={fetchingList} title="Sync from LotusPay">
                      <RefreshCw className={`w-4 h-4 ${fetchingList ? 'animate-spin' : ''}`} />
                  </Button>
              </div>
              
              <div className="flex justify-end text-xs text-slate-400 items-center gap-1">
                   {fetchingList ? (
                       <>Syncing <Loader2 className="w-3 h-3 animate-spin" /></>
                   ) : sourceType === 'local' ? (
                       <span className="flex items-center gap-1 text-orange-400"><Database className="w-3 h-3"/> Local Cache</span>
                   ) : sourceType === 'cloud' ? (
                       <span className="flex items-center gap-1 text-green-500"><Cloud className="w-3 h-3"/> Synced</span>
                   ) : null}
              </div>

              <div className="bg-white rounded-lg border border-slate-200 overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200">
                            <tr>
                                <th className="px-4 py-3 text-left font-semibold text-slate-600">ID</th>
                                <th className="px-4 py-3 text-left font-semibold text-slate-600">Name</th>
                                <th className="px-4 py-3 text-left font-semibold text-slate-600">Email / Mobile</th>
                                <th className="px-4 py-3 text-right font-semibold text-slate-600">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {filteredCustomers.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                                        {fetchingList ? "Loading customers..." : "No customers found."}
                                    </td>
                                </tr>
                            ) : (
                                filteredCustomers.map(cust => (
                                   <CustomerRow 
                                     key={cust.id} 
                                     initialData={cust}
                                     apiKey={config.apiKey}
                                     onSelectForMandate={handleCreateNewMandate}
                                     onSelectForDebit={handleCreateAchDebit}
                                   />
                                ))
                            )}
                        </tbody>
                    </table>
                  </div>
                  {hasMore && !searchQuery && (
                      <div className="bg-slate-50 p-2 text-center border-t border-slate-200">
                          <Button variant="ghost" size="sm" onClick={() => loadAndSyncCustomers(false)} isLoading={fetchingList} className="w-full text-xs">
                              Load More Customers <ChevronDown className="w-3 h-3 ml-1" />
                          </Button>
                      </div>
                  )}
              </div>
              {error && <p className="text-xs text-red-400 mt-2 text-center">{error}</p>}
              <DebugJSON data={debugData} label="API Response: GET /customers (Last Sync)" />
          </div>
      )}
    </div>
  );
};

export const BankStep: React.FC = () => {
  const { state, updateField, setLotusIds } = useOnboarding();
  const { bank, config, lotusIds, customer } = state;
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [authUrl, setAuthUrl] = useState('');
  const [debugData, setDebugData] = useState<any>(null);

  const handleCreateSource = async () => {
    if (!lotusIds.customerId) {
        setError("Customer ID missing. Please complete Step 1.");
        return;
    }
    setLoading(true);
    setError('');
    setDebugData(null);
    try {
        const bankRes = await LotusService.createBankAccount(config.apiKey, lotusIds.customerId, bank);
        if (bankRes.error) throw new Error(bankRes.error.message);
        const bankAccountId = bankRes.id;
        setLotusIds({ bankAccountId });

        const sourceRes = await LotusService.createSource(config.apiKey, lotusIds.customerId, bankAccountId, bank, customer.reference1);
        setDebugData(sourceRes);
        if (sourceRes.error) throw new Error(sourceRes.error.message);
        
        setLotusIds({ sourceId: sourceRes.id, sourceStatus: sourceRes.status });
        if (sourceRes.redirect?.url) {
            setAuthUrl(sourceRes.redirect.url);
        }
        
    } catch (e: any) {
        setError(e.message || "Failed to create source");
        if(e.response) setDebugData(e.response); 
    } finally {
        setLoading(false);
    }
  };

  const checkStatus = async () => {
      if (!lotusIds.sourceId) return;
      setChecking(true);
      try {
          const res = await LotusService.getSource(config.apiKey, lotusIds.sourceId);
          setDebugData(res);
          setLotusIds({ sourceStatus: res.status });
          if (res.mandate_id) {
              setLotusIds({ mandateId: res.mandate_id });
              await LotusService.getMandate(config.apiKey, res.mandate_id);
          }
      } catch (e) {
          console.error(e);
      } finally {
          setChecking(false);
      }
  };

  return (
    <div className="animate-fade-in">
       <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-teal-100 rounded-full text-teal-600">
           <Building2 size={24} />
        </div>
        <div>
           <h2 className="text-xl font-bold text-slate-900">Step 2: Create Mandate</h2>
           <p className="text-slate-500 text-sm">Register bank and authorize eNACH/UPI.</p>
        </div>
      </div>

      {!lotusIds.sourceId ? (
        <>
            <BusinessSearch />
            <div className="grid md:grid-cols-2 gap-4 mb-6">
                <Input 
                label="Account Holder Name" 
                value={bank.accountName}
                onChange={(e) => updateField('bank', 'accountName', e.target.value)}
                />
                <Input 
                label="Account Number" 
                type="password"
                value={bank.accountNumber}
                onChange={(e) => updateField('bank', 'accountNumber', e.target.value)}
                />
                <Input 
                label="IFSC Code" 
                value={bank.ifsc}
                onChange={(e) => updateField('bank', 'ifsc', e.target.value)}
                />
                <div className="mb-4">
                <label className="block text-sm font-medium text-slate-700 mb-1">Account Type</label>
                <select 
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500"
                    value={bank.accountType}
                    onChange={(e) => updateField('bank', 'accountType', e.target.value)}
                >
                    <option value="savings">Savings</option>
                    <option value="current">Current</option>
                </select>
                </div>

                <Input 
                label="Maximum Limit (₹)" 
                type="number"
                value={bank.amountMaximum}
                onChange={(e) => updateField('bank', 'amountMaximum', e.target.value)}
                />
                <Input 
                label="Mandate End Date" 
                type="date"
                value={bank.mandateEndDate}
                onChange={(e) => updateField('bank', 'mandateEndDate', e.target.value)}
                />
            </div>

            <div className="mb-6">
                <label className="block text-sm font-medium text-slate-700 mb-1">Authorization Mode</label>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {(['NetBanking', 'DebitCard', 'Aadhar', 'UPI'] as MandateAuthMode[]).map((mode) => (
                    <button
                        key={mode}
                        className={`px-3 py-2 text-sm border rounded-lg transition-all ${
                        bank.authMode === mode 
                        ? 'bg-teal-50 border-teal-500 text-teal-700 font-medium ring-1 ring-teal-500' 
                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                        }`}
                        onClick={() => updateField('bank', 'authMode', mode)}
                    >
                        {mode}
                    </button>
                ))}
                </div>
            </div>

            {error && <p className="text-red-500 text-sm mb-4">{error}</p>}
            
            <Button onClick={handleCreateSource} isLoading={loading} className="w-full bg-teal-600 hover:bg-teal-700">
                Create Source
            </Button>
            <DebugJSON data={debugData} label="API Response: Create Source" />
        </>
      ) : (
          <div className="space-y-4">
               <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                   <div className="flex justify-between items-center mb-2">
                       <span className="text-sm font-medium text-slate-500">Source ID</span>
                       <span className="font-mono text-sm bg-white border border-slate-200 px-2 py-1 rounded">{lotusIds.sourceId}</span>
                   </div>
                   <div className="flex justify-between items-center mb-4">
                       <span className="text-sm font-medium text-slate-500">Status</span>
                       <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${
                           lotusIds.sourceStatus === 'active' || lotusIds.sourceStatus === 'authorized' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                       }`}>
                           {lotusIds.sourceStatus}
                       </span>
                   </div>

                   {lotusIds.mandateId && (
                       <div className="flex justify-between items-center mb-4 bg-green-50 p-2 rounded border border-green-100">
                        <span className="text-sm font-medium text-green-700">Mandate ID</span>
                        <span className="font-mono text-sm font-bold text-green-800">{lotusIds.mandateId}</span>
                       </div>
                   )}
                   
                   {!lotusIds.mandateId && authUrl && (
                        <div className="bg-blue-50 border border-blue-100 p-3 rounded mb-4">
                            <p className="text-sm text-blue-800 mb-2">Please authorize the mandate:</p>
                            <div className="flex gap-2">
                                <a href={authUrl} target="_blank" rel="noreferrer" className="flex-1 text-center bg-blue-600 text-white py-2 rounded text-sm font-medium hover:bg-blue-700">
                                    Open Authorization Link
                                </a>
                                <a href={`https://wa.me/${customer.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(authUrl)}`} target="_blank" rel="noreferrer" className="bg-green-500 text-white p-2 rounded hover:bg-green-600 flex items-center justify-center">
                                    <Send size={18} />
                                </a>
                            </div>
                        </div>
                   )}

                   <Button onClick={checkStatus} isLoading={checking} variant="outline" className="w-full">
                       <RefreshCw className="w-4 h-4 mr-2" /> Check Status
                   </Button>
               </div>
               <DebugJSON data={debugData} label="API Response: Get Source" />
          </div>
      )}
    </div>
  );
};

export const LoanStep: React.FC = () => {
  const { state, updateField, complete } = useOnboarding();
  const { loan, lotusIds, config, customer } = state;
  const [scheduleItems, setScheduleItems] = useState<ScheduleItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [debugData, setDebugData] = useState<any[]>([]);
  const [generatedLoanId, setGeneratedLoanId] = useState<string>('');

  useEffect(() => {
    if (!generatedLoanId) {
        const timestamp = new Date().toISOString().replace(/[-T:.Z]/g, '').slice(0, 14);
        const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
        setGeneratedLoanId(`LN-${timestamp}-${random}`);
    }
  }, []);

  const calculateSchedule = () => {
    try {
        const items: ScheduleItem[] = [];
        const loanAmt = parseFloat(loan.loanAmount);
        const months = parseInt(loan.tenureMonths);
        const ratePerMonth = parseFloat(loan.monthlyInterestRate) / 100;
        const processingFee = parseFloat(loan.processingFee);
        
        let start = new Date(loan.startDate);
        if (isNaN(start.getTime())) start = new Date(); // Fallback if invalid

        // Processing Fee Row
        if (processingFee > 0) {
            let feeDate = new Date(loan.feeDate);
            if (isNaN(feeDate.getTime())) feeDate = new Date();
            
            items.push({
                type: 'Processing Fee',
                date: feeDate.toISOString().split('T')[0],
                amount: processingFee.toFixed(2),
                status: 'pending'
            });
        }

        // EMI Rows
        if (loanAmt && months) {
            let emi = 0;
            if (ratePerMonth <= 0) emi = loanAmt / months;
            else emi = (loanAmt * ratePerMonth * Math.pow(1 + ratePerMonth, months)) / (Math.pow(1 + ratePerMonth, months) - 1);

            const dayOfMonth = parseInt(loan.collectionDay) || 5;

            for (let i = 0; i < months; i++) {
                const payDate = new Date(start);
                if (isNaN(payDate.getTime())) continue;

                payDate.setMonth(start.getMonth() + i);
                payDate.setDate(dayOfMonth);
                items.push({
                    type: `EMI ${i + 1}`,
                    date: payDate.toISOString().split('T')[0],
                    amount: emi.toFixed(2),
                    status: 'pending'
                });
            }
        }
        setScheduleItems(items);
    } catch(e) {
        console.error("Schedule calc error", e);
    }
  };

  React.useEffect(() => {
    calculateSchedule();
  }, [loan.loanAmount, loan.tenureMonths, loan.monthlyInterestRate, loan.processingFee, loan.startDate, loan.collectionDay, loan.feeDate]);

  const handleSubmit = async () => {
      if (!lotusIds.mandateId) {
          alert("No Mandate ID found. Cannot create debits.");
          return;
      }
      setSubmitting(true);
      setDebugData([]);
      
      const newSchedule = [...scheduleItems];
      const responses = [];
      const successfulDebitIds: string[] = [];

      for (let i = 0; i < newSchedule.length; i++) {
          const item = newSchedule[i];
          try {
              const reference = `${generatedLoanId} - ${item.type}`;
              const res = await LotusService.createAchDebit(
                  config.apiKey, 
                  lotusIds.mandateId, 
                  parseFloat(item.amount), 
                  item.date, 
                  reference
              );
              responses.push(res);
              
              if (res.id) {
                  newSchedule[i].status = 'created';
                  newSchedule[i].apiResponse = res;
                  successfulDebitIds.push(res.id);
              } else {
                  newSchedule[i].status = 'failed';
              }
          } catch (e) {
              newSchedule[i].status = 'failed';
              responses.push({ error: e });
          }
      }
      setDebugData(responses);
      setScheduleItems(newSchedule);
      setSubmitting(false);
      
      const createdCount = newSchedule.filter(i => i.status === 'created').length;
      
      if (createdCount > 0) {
          const loanApp: LoanApplication = {
              loanId: generatedLoanId,
              customerId: lotusIds.customerId || '',
              customerName: customer.fullName || '',
              mandateId: lotusIds.mandateId,
              loanAmount: loan.loanAmount,
              tenure: loan.tenureMonths,
              interestRate: loan.monthlyInterestRate,
              status: 'active',
              createdAt: new Date().toISOString(),
              debitIds: successfulDebitIds,
              data: state
          };
          await DatabaseService.saveLoanApplication(loanApp);
      }

      const allSuccess = newSchedule.every(i => i.status === 'created');
      if (allSuccess) {
          complete();
      }
  };

  return (
    <div className="animate-fade-in">
       {/* Customer Context Header */}
       <div className="bg-slate-800 text-white p-4 rounded-xl mb-6 shadow-lg flex justify-between items-center">
          <div className="flex items-center gap-3">
             <div className="p-2 bg-slate-700 rounded-lg">
                 <UserCheck className="w-6 h-6 text-green-400"/>
             </div>
             <div>
                 <p className="text-xs text-slate-400 uppercase font-bold tracking-wider">Customer</p>
                 <h3 className="font-bold text-lg">{customer.fullName || 'Unknown Customer'}</h3>
                 <p className="text-xs font-mono text-slate-400">{lotusIds.customerId}</p>
             </div>
          </div>
          <div className="text-right hidden sm:block">
               <p className="text-xs text-slate-400 uppercase font-bold">New Loan ID</p>
               <p className="font-mono text-indigo-300 font-bold">{generatedLoanId}</p>
          </div>
       </div>

       <div className="flex items-center gap-3 mb-6">
        <div className="p-3 bg-blue-100 rounded-full text-blue-600">
           <Calculator size={24} />
        </div>
        <div>
           <h2 className="text-xl font-bold text-slate-900">Step 3: Register EMI Debits</h2>
           <p className="text-slate-500 text-sm">Schedule future collections on Mandate <span className="font-mono font-bold">{lotusIds.mandateId || '...'}</span></p>
        </div>
      </div>
        
        {!lotusIds.mandateId && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded mb-6 flex items-center gap-2">
                <AlertCircle className="w-5 h-5" />
                <span>Mandate not authorized yet. Please go back to Step 2.</span>
            </div>
        )}

      <div className="grid md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 mb-6">
        <Input 
          label="Loan Amount (₹)" 
          type="number"
          value={loan.loanAmount}
          onChange={(e) => updateField('loan', 'loanAmount', e.target.value)}
        />
        <Input 
          label="Tenure (Months)" 
          type="number"
          value={loan.tenureMonths}
          onChange={(e) => updateField('loan', 'tenureMonths', e.target.value)}
        />
        <div className="grid grid-cols-2 gap-2">
            <Input 
            label="Proc. Fee (₹)" 
            type="number"
            value={loan.processingFee}
            onChange={(e) => updateField('loan', 'processingFee', e.target.value)}
            containerClassName="mb-0"
            />
            <Input 
            label="Fee Date" 
            type="date"
            value={loan.feeDate}
            onChange={(e) => updateField('loan', 'feeDate', e.target.value)}
            containerClassName="mb-0"
            />
        </div>
        <Input 
          label="Monthly Interest Rate (%)" 
          type="number"
          step="0.1"
          value={loan.monthlyInterestRate}
          onChange={(e) => updateField('loan', 'monthlyInterestRate', e.target.value)}
        />
        
        <Input 
          label="Collection Start Date" 
          type="date"
          value={loan.startDate}
          onChange={(e) => updateField('loan', 'startDate', e.target.value)}
        />
        <Input 
          label="Collection Day" 
          type="number"
          min="1" max="31"
          value={loan.collectionDay}
          onChange={(e) => updateField('loan', 'collectionDay', e.target.value)}
        />
      </div>
      
      {/* Schedule Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-200 mb-6">
        <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 text-slate-600 font-medium">
                <tr>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Amount (₹)</th>
                    <th className="px-4 py-3 text-center">Status</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
                {scheduleItems.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Enter loan details to generate schedule</td></tr>
                ) : (
                    scheduleItems.map((item, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-3 font-medium text-slate-700">{item.type}</td>
                            <td className="px-4 py-3 text-slate-500">{item.date}</td>
                            <td className="px-4 py-3 text-right font-mono text-slate-700">{item.amount}</td>
                            <td className="px-4 py-3 text-center">
                                {item.status === 'pending' && <span className="text-slate-400">Pending</span>}
                                {item.status === 'created' && <span className="text-green-600 font-medium flex justify-center items-center gap-1"><Check size={14} /> Created</span>}
                                {item.status === 'failed' && <span className="text-red-500 font-medium">Failed</span>}
                            </td>
                        </tr>
                    ))
                )}
            </tbody>
        </table>
      </div>

      <Button onClick={handleSubmit} disabled={!lotusIds.mandateId || submitting || scheduleItems.length === 0} isLoading={submitting} className="w-full bg-blue-600 hover:bg-blue-700">
          Submit & Create Debits
      </Button>
      <DebugJSON data={debugData} label="API Responses: Create ACH Debits" />
    </div>
  );
};

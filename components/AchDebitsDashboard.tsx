
import React, { useState, useEffect } from 'react';
import { DatabaseService } from '../services/databaseService';
import { LotusService } from '../services/lotusPayService';
import { useOnboarding } from '../contexts/OnboardingContext';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { RefreshCw, ArrowUpDown, Database, Cloud, Eye, Search, Info, Code } from 'lucide-react';

// Helper for Debug Display
const DebugJSON: React.FC<{ data: any, label?: string }> = ({ data, label = "Raw API Response" }) => {
    if (!data) return null;
    return (
        <div className="mt-8 border border-slate-300 rounded-lg overflow-hidden bg-slate-900 text-slate-50 text-xs font-mono">
             <div className="bg-slate-800 px-3 py-2 text-slate-400 font-bold uppercase text-[10px] flex items-center gap-2">
                <Code size={12} /> {label}
            </div>
            <div className="p-4 overflow-x-auto max-h-80 custom-scrollbar">
                <pre>{JSON.stringify(data, null, 2)}</pre>
            </div>
        </div>
    );
};

// Helper for Screenshot-style date: "05-\nDec-\n2025"
const DateStack = ({ dateStr }: { dateStr: string }) => {
    if (!dateStr) return <span className="text-slate-400">-</span>;
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return <span className="text-slate-400">-</span>;

    const day = date.getDate().toString().padStart(2, '0');
    const month = date.toLocaleString('default', { month: 'short' });
    const year = date.getFullYear();
    
    return (
        <div className="flex flex-col leading-tight text-slate-600 text-xs font-medium">
            <span>{day}-</span>
            <span>{month}-</span>
            <span>{year}</span>
        </div>
    );
};

// Helper for Status Badge with Dot
const StatusBadge = ({ status }: { status: string }) => {
    // Screenshot logic: pending = yellow, confirmed = green
    const s = status?.toLowerCase() || 'pending';
    let colorClass = 'text-slate-600';
    let dotClass = 'bg-slate-400';
    
    if (s === 'pending' || s === 'processing') {
        colorClass = 'text-yellow-500';
        dotClass = 'bg-yellow-500';
    } else if (s === 'confirmed' || s === 'successful' || s === 'settled' || s === 'active') {
        colorClass = 'text-green-500';
        dotClass = 'bg-green-500';
    } else if (s === 'failed' || s === 'rejected') {
        colorClass = 'text-red-500';
        dotClass = 'bg-red-500';
    }

    return (
        <div className={`flex items-center gap-2 ${colorClass}`}>
            <span className={`w-2.5 h-2.5 rounded-full ${dotClass}`}></span>
            <span className="capitalize">{s}</span>
        </div>
    );
};

export const AchDebitsDashboard: React.FC = () => {
    const { state } = useOnboarding();
    const apiKey = state.config.apiKey;

    const [debits, setDebits] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [syncMessage, setSyncMessage] = useState('');
    const [search, setSearch] = useState('');
    
    // Default sort: Date (Charge Date) Descending (Z-A)
    const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>({ 
        key: 'date', 
        direction: 'desc' 
    });
    
    const [sourceType, setSourceType] = useState<'local' | 'cloud' | null>(null);
    const [lastSyncDate, setLastSyncDate] = useState<string | null>(null);
    const [debugData, setDebugData] = useState<any>(null);

    // Initial Load from DB
    useEffect(() => {
        loadDebitsFromDB();
    }, []);

    const loadDebitsFromDB = async () => {
        const data = await DatabaseService.getAllDebits();
        const latest = await DatabaseService.getLatestDebitDate();
        if (latest) setLastSyncDate(latest);

        if (data && data.length > 0) {
            setDebits(data);
            setSourceType('local');
        }
    };

    const handleSync = async () => {
        if (!apiKey) {
            alert("Please configure API Key in settings.");
            return;
        }
        setLoading(true);
        setSyncMessage('Checking for new records...');
        setDebugData(null);
        
        try {
            // Smart Sync
            const count = await LotusService.syncAllAchDebits(apiKey, (msg) => {
                setSyncMessage(msg);
            });

            // Store sample of latest data for debug
            const latest = await DatabaseService.getAllDebits();
            setDebugData(latest.slice(0, 5)); // Show top 5

            setSyncMessage(count > 0 ? `Sync complete. ${count} records updated.` : 'Up to date.');
            setTimeout(() => setSyncMessage(''), 4000);

            // Reload from DB to show new data
            await loadDebitsFromDB(); 
            setSourceType('cloud');
        } catch (e) {
            console.error(e);
            alert("Sync failed. Check API Key or Network.");
            setSyncMessage('');
        } finally {
            setLoading(false);
        }
    };

    const handleSort = (key: string) => {
        let direction: 'asc' | 'desc' = 'asc';
        if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
            direction = 'desc';
        }
        setSortConfig({ key, direction });
    };

    const filteredDebits = debits.filter(d => {
        const q = search.toLowerCase();
        const id = d.id || '';
        const name = d.debtor_account_name || '';
        const mandate = d.mandate_id || '';
        return id.toLowerCase().includes(q) || name.toLowerCase().includes(q) || mandate.toLowerCase().includes(q);
    });

    const sortedDebits = [...filteredDebits].sort((a, b) => {
        if (!sortConfig) return 0;
        
        // Handle Date sorting specially to check date_charge or date or created_at
        if (sortConfig.key === 'date') {
            const dateA = new Date(a.date_charge || a.date || a.created_at || 0).getTime();
            const dateB = new Date(b.date_charge || b.date || b.created_at || 0).getTime();
            return sortConfig.direction === 'asc' ? dateA - dateB : dateB - dateA;
        }

        const valA = a[sortConfig.key] || '';
        const valB = b[sortConfig.key] || '';
        
        if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
        if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
    });

    const renderLatestSyncDate = () => {
        if (!lastSyncDate) return null;
        const d = new Date(lastSyncDate);
        if (isNaN(d.getTime())) return null;
        return <span className="text-xs bg-slate-100 px-2 py-0.5 rounded text-slate-400">Latest: {d.toLocaleDateString()}</span>;
    };

    return (
        <div className="bg-white rounded-xl shadow-lg p-6 animate-fade-in border border-slate-100">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-slate-800">ACH Debits</h2>
                    <p className="text-slate-500 text-sm flex items-center gap-1">
                        Collection Dashboard 
                        {renderLatestSyncDate()}
                    </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                     <div className="flex items-center gap-3">
                        <div className="text-xs text-slate-400 flex items-center gap-1">
                            {sourceType === 'local' && <><Database className="w-3 h-3"/> Local</>}
                            {sourceType === 'cloud' && <><Cloud className="w-3 h-3 text-green-500"/> Synced</>}
                        </div>
                        <Button onClick={handleSync} disabled={loading} size="sm" variant={loading ? "ghost" : "outline"}>
                            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
                            {loading ? 'Deep Syncing...' : 'Sync Data'}
                        </Button>
                     </div>
                     {syncMessage && <span className="text-xs text-indigo-600 animate-pulse font-medium">{syncMessage}</span>}
                </div>
            </div>

            <div className="mb-4 max-w-md">
                <div className="relative">
                    <Input 
                        label="" 
                        placeholder="Search ID, Name..." 
                        value={search} 
                        onChange={e => setSearch(e.target.value)} 
                        containerClassName="mb-0"
                        className="pl-10"
                    />
                    <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-[600px] overflow-y-auto">
                <table className="w-full text-sm text-left whitespace-nowrap">
                    <thead className="bg-slate-50 text-slate-700 font-semibold border-b border-slate-200 text-xs uppercase tracking-wide sticky top-0 z-10">
                        <tr>
                            <th className="px-4 py-3 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('id')}>
                                ID
                            </th>
                            <th className="px-4 py-3 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('date')}>
                                <div className="flex items-center gap-1">
                                    Charge Date
                                    {sortConfig?.key === 'date' && <ArrowUpDown className="w-3 h-3" />}
                                </div>
                            </th>
                            <th className="px-4 py-3 cursor-pointer hover:bg-slate-100" onClick={() => handleSort('status')}>
                                Status
                            </th>
                            <th className="px-4 py-3 cursor-pointer hover:bg-slate-100 text-right" onClick={() => handleSort('amount')}>
                                Amount
                            </th>
                            <th className="px-4 py-3 text-slate-500">UMRN</th>
                            <th className="px-4 py-3">Debtor account name</th>
                            <th className="px-4 py-3 text-slate-500">Reference Creditor</th>
                            <th className="px-4 py-3 text-slate-500">Mandate Reference 1</th>
                            <th className="px-4 py-3 text-slate-500">Origin</th>
                            <th className="px-4 py-3 text-slate-500">Unique Transaction Reference (UTR)</th>
                            <th className="px-4 py-3 w-10"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                        {sortedDebits.length === 0 ? (
                            <tr><td colSpan={11} className="p-8 text-center text-slate-400">
                                <div className="flex flex-col items-center gap-2">
                                    <Info className="w-6 h-6 text-slate-300"/>
                                    <span>No debits found. Click Sync to fetch data.</span>
                                </div>
                            </td></tr>
                        ) : (
                            sortedDebits.map(debit => (
                                <tr key={debit.id} className="hover:bg-slate-50 transition-colors">
                                    <td className="px-4 py-3">
                                        <a href="#" className="text-blue-500 hover:text-blue-700 hover:underline font-medium">
                                            {debit.id}
                                        </a>
                                    </td>
                                    <td className="px-4 py-3">
                                        <DateStack dateStr={debit.date_charge || debit.date || debit.created_at} />
                                    </td>
                                    <td className="px-4 py-3 text-xs font-medium">
                                        <StatusBadge status={debit.status} />
                                    </td>
                                    <td className="px-4 py-3 text-right font-medium text-slate-800">
                                        ₹{(debit.amount / 100).toFixed(2)}
                                    </td>
                                    <td className="px-4 py-3 text-slate-400 text-xs">
                                        {debit.umrn || '-'}
                                    </td>
                                    <td className="px-4 py-3 text-slate-600 font-medium uppercase text-xs">
                                        {debit.debtor_account_name || '-'}
                                    </td>
                                    <td className="px-4 py-3 text-slate-500 text-xs">
                                        {debit.reference_creditor || '-'}
                                    </td>
                                    <td className="px-4 py-3 text-slate-500 text-xs">
                                        {debit.mandate_reference1 || '-'}
                                    </td>
                                    <td className="px-4 py-3 text-slate-500 text-xs">
                                        {debit.origin || 'api'}
                                    </td>
                                    <td className="px-4 py-3 text-slate-500 text-xs font-mono">
                                        {debit.utr || '-'}
                                    </td>
                                    <td className="px-4 py-3">
                                        <button className="text-slate-400 hover:text-slate-600" title="View Details">
                                            <Eye size={16} />
                                        </button>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
            <div className="mt-4 text-xs text-slate-400 flex justify-between items-center">
                <span>Showing {sortedDebits.length} records</span>
                <span>Sorted by: {sortConfig?.key === 'date' ? 'Charge Date' : sortConfig?.key} ({sortConfig?.direction})</span>
            </div>
            
            <DebugJSON data={debugData} label="Sync Result (Latest 5 Records)" />
        </div>
    );
};

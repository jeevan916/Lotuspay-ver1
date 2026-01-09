import React, { useState } from 'react';
import { Search, Loader2, Globe, Building } from 'lucide-react';
import { searchBankInfo } from '../services/geminiService';
import { Button } from './ui/Button';
import { useOnboarding } from '../contexts/OnboardingContext';

export const BusinessSearch: React.FC = () => {
  const { setBankData } = useOnboarding();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [sources, setSources] = useState<any[]>([]);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    setSources([]);
    try {
      const { data, sources: resultSources } = await searchBankInfo(query);
      if (data) {
        setBankData(data);
      }
      setSources(resultSources);
    } catch (e) {
      console.error(e);
      alert("Failed to fetch bank info.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-teal-50/50 border border-teal-100 rounded-xl p-4 mb-6">
      <div className="flex flex-col md:flex-row gap-3 items-end">
        <div className="flex-1 w-full">
          <label className="block text-xs font-semibold uppercase tracking-wider text-teal-800 mb-1.5">
            Auto-fill IFSC with Google
          </label>
          <div className="relative">
            <input 
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. HDFC Bank Indiranagar Bangalore"
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-teal-200 focus:border-teal-500 focus:ring-2 focus:ring-teal-200 outline-none text-slate-800 bg-white"
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            />
            <Search className="absolute left-3 top-3 w-4 h-4 text-teal-400" />
          </div>
        </div>
        <Button 
          onClick={handleSearch} 
          disabled={loading || !query}
          className="bg-teal-600 hover:bg-teal-700 shadow-teal-200 w-full md:w-auto"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Find Branch'}
        </Button>
      </div>
      
      {sources.length > 0 && (
        <div className="mt-3 pt-3 border-t border-teal-100">
          <p className="text-xs text-teal-600 mb-2 font-medium">Information sourced from:</p>
          <div className="flex flex-wrap gap-2">
            {sources.map((s, i) => (
              <a 
                key={i} 
                href={s.uri} 
                target="_blank" 
                rel="noreferrer"
                className="flex items-center gap-1.5 px-2 py-1 bg-white rounded border border-teal-100 text-xs text-slate-600 hover:text-teal-600 transition-colors"
              >
                <Globe className="w-3 h-3" />
                <span className="truncate max-w-[150px]">{s.title}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
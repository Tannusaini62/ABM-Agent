import React, { useState } from 'react';
import { Radio, Search, Filter, Loader2, ExternalLink, Calendar, Tag } from 'lucide-react';
import { EmptyState } from '../common/EmptyState';
import { apiClient } from '../../services/apiClient';

interface NewsSignalsViewProps {
}

interface NewsSignal {
  title: string;
  summary: string;
  source: string;
  url: string;
  date: string;
  relevance_score: number;
}

export const NewsSignalsView: React.FC<NewsSignalsViewProps> = () => {
  const [topic, setTopic] = useState('');
  const [loading, setLoading] = useState(false);
  const [signals, setSignals] = useState<NewsSignal[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient<NewsSignal[]>('/api/news/search', {
        method: 'POST',
        body: JSON.stringify({ topic: topic.trim() }),
      });
      setSignals(data);
    } catch (err: any) {
      console.error('News search failed:', err);
      setError(err.message || 'Failed to fetch news signals');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1C1726] tracking-tight">
            News & Market Signals
          </h2>
          <p className="text-xs text-[#5E5870]">
            Track corporate leadership moves, digital marketing spend shifts, and brand safety events
          </p>
        </div>
        {signals.length > 0 && (
          <span className="text-xs font-mono text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-sm">
            {signals.length} Signals Found
          </span>
        )}
      </div>

      <form onSubmit={handleSearch} className="flex gap-3 max-w-xl">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#5E5870] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Search keywords: Global ad fraud, CMO executive appointments, brand safety, invalid traffic..."
            className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none transition-colors"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !topic.trim()}
          className="px-4 py-2 text-xs font-medium text-white bg-[#530093] hover:bg-[#3A0068] rounded-lg transition-colors whitespace-nowrap shadow-xs disabled:opacity-50 flex items-center gap-2"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Radio className="w-4 h-4" />}
          <span>Track Signals</span>
        </button>
      </form>

      {error && (
        <div className="p-4 bg-red-50 border border-red-100 rounded-xl text-red-600 text-xs">
          {error}
        </div>
      )}

      {loading && signals.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-2xl border border-[#ECE4F3] animate-pulse">
           <Loader2 className="w-10 h-10 text-[#530093]/20 mb-4 animate-spin" />
           <p className="text-sm text-[#5E5870]">Scanning global news sources & public corporate domains...</p>
        </div>
      ) : signals.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No market signals ingested yet."
          description="Enter a company name, industry topic, or specific trigger keywords above to scan the web for real-time strategic signals."
          actionText="Try 'Global Ad Fraud Trends'"
          onAction={() => setTopic('Global Ad Fraud Trends')}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {signals.map((signal, idx) => (
            <div key={idx} className="p-5 bg-white border border-[#ECE4F3] rounded-xl hover:shadow-sm transition-all group">
               <div className="flex items-start justify-between gap-4 mb-3">
                  <h3 className="text-sm font-bold text-[#1C1726] group-hover:text-[#530093] transition-colors line-clamp-2 leading-snug">
                    {signal.title}
                  </h3>
                  <a 
                    href={signal.url} 
                    target="_blank" 
                    rel="noreferrer" 
                    className="p-1.5 hover:bg-[#FAF8FC] rounded-md text-[#5E5870] hover:text-[#530093] transition-colors shrink-0"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
               </div>
               <p className="text-xs text-[#5E5870] leading-relaxed mb-4 line-clamp-3">
                 {signal.summary}
               </p>
               <div className="flex items-center justify-between pt-3 border-t border-[#FAF8FC]">
                  <div className="flex items-center gap-3">
                     <span className="flex items-center gap-1 text-[10px] font-bold text-[#1C1726]">
                        <Tag className="w-3 h-3 text-[#530093]" />
                        {signal.source}
                     </span>
                     <span className="flex items-center gap-1 text-[10px] text-[#5E5870]">
                        <Calendar className="w-3 h-3" />
                        {signal.date}
                     </span>
                  </div>
                  <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                     signal.relevance_score > 0.8 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                  }`}>
                    Score: {Math.round(signal.relevance_score * 100)}%
                  </span>
               </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

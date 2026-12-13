import React, { useState, useEffect } from 'react';
import { 
  Mail, 
  Users, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  X,
  Send,
  Building2,
  ChevronRight
} from 'lucide-react';
import { mailchimpService, MailchimpList } from '../../services/mailchimpService';
import { Person } from '../../types/people';

interface MailchimpSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  contacts: Person[];
  onSyncComplete: (results: any) => void;
}

export const MailchimpSyncModal: React.FC<MailchimpSyncModalProps> = ({
  isOpen,
  onClose,
  contacts,
  onSyncComplete
}) => {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lists, setLists] = useState<MailchimpList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<any>(null);

  useEffect(() => {
    if (isOpen) {
      loadLists();
      setResults(null);
      setError(null);
    }
  }, [isOpen]);

  const loadLists = async () => {
    setLoading(true);
    try {
      const { lists } = await mailchimpService.getLists();
      setLists(lists || []);
      if (lists?.length > 0) {
        setSelectedListId(lists[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to fetch Mailchimp audiences');
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    if (!selectedListId || contacts.length === 0) return;
    
    setSyncing(true);
    setError(null);
    
    let processed = 0;
    let synced = 0;
    let failed = 0;
    
    try {
      for (const contact of contacts) {
        processed++;
        try {
          // Normalize for Mailchimp merge fields
          const nameParts = contact.full_name.split(' ');
          const first_name = nameParts[0] || '';
          const last_name = nameParts.slice(1).join(' ') || '';
          
          const contactEmail = (contact as any).email || contact.verified_emails?.[0]?.email;
          if (!contactEmail) {
            failed++;
            continue;
          }
          
          await mailchimpService.addContact(selectedListId, {
            email: contactEmail,
            first_name,
            last_name,
            company: contact.company_name,
            title: contact.current_job_title,
            id: contact.id
          });
          synced++;
        } catch (e) {
          failed++;
        }
      }
      
      const syncResults = { processed, synced, failed };
      setResults(syncResults);
      onSyncComplete(syncResults);
    } catch (err: any) {
      setError(err.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-6 border-b border-[#ECE4F3] flex items-center justify-between bg-[#FAF8FC]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 flex items-center justify-center text-sky-600">
              <Mail className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#1C1726]">Mailchimp Audience Sync</h2>
              <p className="text-[10px] text-[#5E5870] font-medium uppercase tracking-wider">ABM Orchestration</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-[#ECE4F3] rounded-full transition-colors">
            <X className="w-5 h-5 text-[#5E5870]" />
          </button>
        </div>

        <div className="p-8 space-y-6">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-4">
              <Loader2 className="w-8 h-8 text-[#530093] animate-spin" />
              <p className="text-xs text-[#5E5870]">Fetching audiences...</p>
            </div>
          ) : results ? (
            <div className="space-y-6">
              <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-100 flex flex-col items-center text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/20">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-emerald-900">Sync Completed</h3>
                  <p className="text-xs text-emerald-700">Contacts have been processed and pushed to Mailchimp.</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#FAF8FC] border border-[#ECE4F3] text-center">
                  <span className="block text-[10px] font-bold text-[#5E5870] uppercase">Processed</span>
                  <span className="text-xl font-black text-[#1C1726]">{results.processed}</span>
                </div>
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-100 text-center">
                  <span className="block text-[10px] font-bold text-emerald-700 uppercase">Synced</span>
                  <span className="text-xl font-black text-emerald-600">{results.synced}</span>
                </div>
                <div className="p-4 rounded-xl bg-red-50 border border-red-100 text-center">
                  <span className="block text-[10px] font-bold text-red-700 uppercase">Failed</span>
                  <span className="text-xl font-black text-red-600">{results.failed}</span>
                </div>
              </div>

              <button 
                onClick={onClose}
                className="w-full py-4 bg-[#530093] text-white font-bold rounded-2xl shadow-xl shadow-[#530093]/20 hover:bg-[#3A0068] transition-all"
              >
                Done
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-[#1C1726]">
                  <span className="uppercase tracking-widest text-[10px] text-[#5E5870]">Step 1: Select Audience</span>
                  <span>{lists.length} Available</span>
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-2">
                  {lists.map(list => (
                    <button
                      key={list.id}
                      onClick={() => setSelectedListId(list.id)}
                      className={`w-full p-4 rounded-2xl border text-left transition-all ${
                        selectedListId === list.id 
                          ? 'border-[#530093] bg-[#530093]/5 ring-1 ring-[#530093]' 
                          : 'border-[#ECE4F3] bg-white hover:border-[#530093]/30'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold text-[#1C1726]">{list.name}</p>
                          <p className="text-[10px] text-[#5E5870]">{list.stats.member_count} active subscribers</p>
                        </div>
                        {selectedListId === list.id && <CheckCircle2 className="w-5 h-5 text-[#530093]" />}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs font-bold text-[#1C1726]">
                  <span className="uppercase tracking-widest text-[10px] text-[#5E5870]">Step 2: Review Contacts</span>
                  <span>{contacts.length} Selected</span>
                </div>
                <div className="p-4 rounded-2xl bg-sky-50 border border-sky-100 flex items-start gap-3">
                  <Users className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-sky-900">Pushing {contacts.length} qualified prospects</p>
                    <p className="text-[11px] text-sky-700 leading-relaxed">Personalized data fields including company, role, and mFilterIt ICP mapping will be synchronized.</p>
                  </div>
                </div>
              </div>

              {error && (
                <div className="p-4 bg-red-50 border border-red-100 rounded-xl flex items-center gap-3 text-red-600 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  {error}
                </div>
              )}

              <div className="flex items-center gap-3 pt-4">
                <button 
                  onClick={onClose}
                  className="flex-1 py-4 text-xs font-bold text-[#5E5870] hover:text-[#1C1726] transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleSync}
                  disabled={!selectedListId || contacts.length === 0 || syncing}
                  className="flex-[2] py-4 bg-[#530093] text-white font-bold rounded-2xl shadow-xl shadow-[#530093]/20 hover:bg-[#3A0068] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {syncing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                  Confirm Sync to Mailchimp
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

import { MailchimpWorkspace } from './MailchimpWorkspace';
import React, { useState, useEffect } from 'react';
import { Mail, DownloadCloud, Users, RefreshCcw, CheckCircle2, Clock, Globe2, Building2 } from 'lucide-react';
import { mailchimpService, MailchimpList } from '../../services/mailchimpService';

interface MailchimpAudiencesViewProps {
  onNavigateToContacts: () => void;
}

export const MailchimpAudiencesView: React.FC<MailchimpAudiencesViewProps> = ({ onNavigateToContacts }) => {
  const [lists, setLists] = useState<MailchimpList[]>([]);
  const [loading, setLoading] = useState(true);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLists = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await mailchimpService.getLists();
      setLists(res.lists || []);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to fetch Mailchimp lists');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLists();
  }, []);

  const handleImportAudience = async (audienceId: string, audienceName: string) => {
    setImportingId(audienceId);
    setImportNotice(null);
    setError(null);
    try {
      const res = await mailchimpService.importAudience(audienceId, 'manual');
      setImportNotice(`Successfully imported ${res.imported} new contacts and updated ${res.updated} contacts from "${audienceName}"!`);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Import failed');
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      <MailchimpWorkspace />
      <div className="text-sm font-bold text-[#1C1726] pt-4">Import audiences into Contacts</div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h2 className="text-xl font-bold text-[#1C1726] tracking-tight">
              Mailchimp Audiences & Subscriber Lists
            </h2>
            <span className="text-[10px] font-mono text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-sm">
              Live API v3 Integration
            </span>
          </div>
          <p className="text-xs text-[#5E5870]">
            View all connected Mailchimp audiences, subscriber counts, and import them directly into your central CRM contacts.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={loadLists}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1C1726] bg-white border border-[#ECE4F3] rounded-xl hover:bg-[#FAF8FC] shadow-xs"
          >
            <RefreshCcw className="w-3.5 h-3.5 text-[#530093]" />
            <span>Refresh Audiences</span>
          </button>

          <button
            onClick={onNavigateToContacts}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-xl shadow-md transition-colors"
          >
            <Users className="w-4 h-4" />
            <span>View Imported Contacts</span>
          </button>
        </div>
      </div>

      {importNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{importNotice}</span>
          </div>
          <button
            onClick={onNavigateToContacts}
            className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs"
          >
            Go to Contacts Directory &rarr;
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 space-y-3">
          <RefreshCcw className="w-6 h-6 text-[#530093] animate-spin" />
          <p className="text-xs text-[#5E5870]">Fetching live Mailchimp audiences...</p>
        </div>
      ) : lists.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-[#ECE4F3] space-y-3">
          <Mail className="w-10 h-10 text-sky-500 mx-auto" />
          <h3 className="text-sm font-bold text-[#1C1726]">No Mailchimp Audiences Found</h3>
          <p className="text-xs text-[#5E5870] max-w-md mx-auto">
            Please ensure your Mailchimp API key is connected under Settings &gt; Integrations.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {lists.map((list) => (
            <div
              key={list.id}
              className="bg-white rounded-2xl border border-[#ECE4F3] p-5 space-y-4 shadow-xs hover:border-[#530093] transition-all flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase">
                    Active Audience
                  </span>
                  <span className="text-[10px] font-mono text-[#5E5870]">
                    ID: {list.id}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#1C1726]">{list.name}</h3>
                <div className="text-xs text-[#5E5870] space-y-1 pt-1">
                  <p className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-sky-600" />
                    <span>Subscribers: <strong className="text-[#1C1726] font-bold">{list.stats.member_count}</strong></span>
                  </p>
                  {list.contact?.country && (
                    <p className="flex items-center gap-1.5">
                      <Globe2 className="w-3.5 h-3.5 text-[#5E5870]" />
                      <span>Country: {list.contact.country}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-[#ECE4F3] flex items-center justify-between gap-3">
                <button
                  disabled={importingId === list.id}
                  onClick={() => handleImportAudience(list.id, list.name)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-xl transition-colors shadow-xs disabled:opacity-50"
                >
                  {importingId === list.id ? (
                    <>
                      <RefreshCcw className="w-4 h-4 animate-spin" />
                      <span>Importing All Subscribers...</span>
                    </>
                  ) : (
                    <>
                      <DownloadCloud className="w-4 h-4" />
                      <span>Import All Contacts</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

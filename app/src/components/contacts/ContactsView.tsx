import React, { useState, useEffect } from 'react';
import {
  Users,
  Search,
  Filter,
  Building2,
  Briefcase,
  MapPin,
  ExternalLink,
  ShieldCheck,
  CheckCircle,
  FileText,
  Mail,
  Loader2,
  RefreshCw,
  Zap,
  CheckCircle2,
  DownloadCloud,
  Tag,
  Clock,
  KeyRound,
  X
} from 'lucide-react';
import { Person, EmailIntelligence } from '../../types/people';
import { peopleService } from '../../services/peopleService';
import { automationService, Automation } from '../../services/automationService';
import { PersonIntelligenceModal } from '../research/PersonIntelligenceModal';
import { EmailDraftModal } from '../outreach/EmailDraftModal';
import { EmptyState } from '../common/EmptyState';

interface ContactsViewProps {
  onNavigateToPeopleResearch?: () => void;
  initialSourceFilter?: string;
}

export const ContactsView: React.FC<ContactsViewProps> = ({
  onNavigateToPeopleResearch,
  initialSourceFilter = 'Mailchimp',
}) => {
  const [contacts, setContacts] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('');
  const [filterVerification, setFilterVerification] = useState('');
  const [filterSource, setFilterSource] = useState(initialSourceFilter);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  
  // Mailchimp contact details modal state
  const [mailchimpModalContact, setMailchimpModalContact] = useState<Person | null>(null);

  // Outreach Intelligence state
  const [emails, setEmails] = useState<Record<string, EmailIntelligence[]>>({});
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [activePersonForEmail, setActivePersonForEmail] = useState<string | null>(null);

  // Automation enrollment state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [selectedAutomationId, setSelectedAutomationId] = useState('');

  const loadContacts = async () => {
    setLoading(true);
    try {
      const data = await peopleService.getAllPeople({
        search: search.trim(),
        department: filterDepartment,
        verification_status: filterVerification,
        source: filterSource,
      });
      setContacts(data);

      // Fetch email intelligence for listed contacts
      if (data.length > 0) {
        const emailData: Record<string, EmailIntelligence[]> = {};
        await Promise.all(
          data.map(async (p) => {
            try {
              const intel = await peopleService.getPersonEmailIntelligence(p.id);
              emailData[p.id] = intel;
            } catch {
              emailData[p.id] = [];
            }
          })
        );
        setEmails(emailData);
      }
    } catch {
      setContacts([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContacts();
    automationService.getAutomations().then(setAutomations);
  }, [search, filterDepartment, filterVerification, filterSource]);

  const toggleSelectAll = () => {
    if (selectedIds.length === contacts.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(contacts.map(c => c.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleEnroll = async () => {
    if (!selectedAutomationId || selectedIds.length === 0) return;
    setIsEnrolling(true);
    try {
      const res = await automationService.enrollContacts(selectedAutomationId, selectedIds);
      alert(`Enrollment results: ${res.enrolled_count} enrolled, ${res.skipped_count} skipped.`);
      setSelectedIds([]);
      setSelectedAutomationId('');
    } catch (err) {
      console.error('Enrollment failed', err);
    } finally {
      setIsEnrolling(false);
    }
  };

  const handleUpdateStatus = async (personId: string, status: Person['verification_status']) => {
    try {
      const updated = await peopleService.updatePerson(personId, { verification_status: status });
      setContacts((prev) => prev.map((p) => (p.id === personId ? { ...p, ...updated } : p)));
      if (selectedPerson?.id === personId) {
        setSelectedPerson((prev) => (prev ? { ...prev, ...updated } : null));
      }
    } catch {
      // Ignore error
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h2 className="text-xl font-bold text-[#1C1726] tracking-tight">
              Contacts Directory (CRM)
            </h2>
            <span className="text-[10px] font-mono text-[#530093] bg-[#530093]/10 px-2 py-0.5 rounded-sm">
              Real Decision Makers & Imported Audiences
            </span>
          </div>
          <p className="text-xs text-[#5E5870]">
            Central CRM database of marketing heads, growth leaders, and imported Mailchimp audiences across your target accounts.
          </p>
        </div>

        <button
          type="button"
          onClick={loadContacts}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1726] bg-white hover:bg-[#FAF8FC] border border-[#ECE4F3] rounded-lg transition-colors shadow-xs self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#530093] ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Contacts</span>
        </button>
      </div>

      {/* Bulk Actions Bar */}
      {selectedIds.length > 0 && (
        <div className="p-4 bg-[#530093] rounded-xl text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in slide-in-from-top-4 duration-300">
          <div className="flex items-center gap-3 font-bold text-sm">
            <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center text-white">
              {selectedIds.length}
            </div>
            <span>Decision Makers Selected</span>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedAutomationId}
              onChange={e => setSelectedAutomationId(e.target.value)}
              className="bg-white/10 border border-white/20 rounded-lg px-3 py-1.5 text-xs font-bold focus:outline-none"
            >
              <option value="" className="text-gray-900">Select Automation...</option>
              {automations.map(a => (
                <option key={a.id} value={a.id} className="text-gray-900">{a.name}</option>
              ))}
            </select>
            <button
              onClick={handleEnroll}
              disabled={isEnrolling || !selectedAutomationId}
              className="inline-flex items-center gap-2 px-4 py-1.5 bg-white text-[#530093] text-xs font-bold rounded-lg hover:bg-white/90 transition-all disabled:opacity-50"
            >
              {isEnrolling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />}
              Enroll in Automation
            </button>
            <button
              onClick={() => setSelectedIds([])}
              className="px-3 py-1.5 text-xs font-medium hover:underline"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Filter and Search Bar (includes Source Filter: Mailchimp / Apollo / Web Research) */}
      <div className="p-4 rounded-xl border border-[#ECE4F3] bg-white shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#5E5870] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, role, company..."
              className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] placeholder-[#5E5870]/60 focus:border-[#530093] focus:outline-none transition-colors"
            />
          </div>

          {/* Source Filter (Mailchimp CRM Requirement) */}
          <div>
            <select
              aria-label="Filter by source"
              value={filterSource}
              onChange={(e) => {
                setFilterSource(e.target.value);
                if (e.target.value === 'Mailchimp') {
                  setFilterDepartment('');
                  setFilterVerification('');
                }
              }}
              className="w-full py-2 px-3 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] font-semibold focus:border-[#530093] focus:outline-none transition-colors"
            >
              <option value="">All Sources</option>
              <option value="Mailchimp">Source: Mailchimp</option>
              <option value="Apollo">Source: Apollo.io</option>
              <option value="Web Research">Source: Web Research</option>
            </select>
          </div>

          {/* Department Filter */}
          <div>
            <select
              aria-label="Filter by department"
              value={filterDepartment}
              onChange={(e) => setFilterDepartment(e.target.value)}
              className="w-full py-2 px-3 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none transition-colors"
            >
              <option value="">All Departments</option>
              <option value="Marketing">Marketing</option>
              <option value="Growth">Growth</option>
              <option value="Digital">Digital & Performance</option>
              <option value="Brand">Brand</option>
            </select>
          </div>

          {/* Verification Status Filter */}
          <div>
            <select
              aria-label="Filter by verification status"
              value={filterVerification}
              onChange={(e) => setFilterVerification(e.target.value)}
              className="w-full py-2 px-3 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none transition-colors"
            >
              <option value="">All Verification Statuses</option>
              <option value="verified">Verified</option>
              <option value="needs_verification">Needs Verification</option>
              <option value="unverified">Unverified</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-[#5E5870] pt-1">
          <span>
            Showing {contacts.length} contact{contacts.length === 1 ? '' : 's'} {filterSource ? `(Source: ${filterSource})` : ''}
          </span>
          <span className="font-mono text-[#530093]">
            Real Provider Data Only · Zero Mock Contacts
          </span>
        </div>
      </div>

      {/* Contacts List or Empty State */}
      {loading ? (
        <div className="py-16 text-center text-xs text-[#5E5870]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#530093]" />
          <span>Loading verified contacts directory...</span>
        </div>
      ) : contacts.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No decision makers found."
          description={filterSource === 'Mailchimp' ? "No Mailchimp contacts imported yet. Go to Settings → Integrations → Mailchimp to import real audiences." : "Contacts will automatically appear here once discovered or imported."}
          actionText={filterSource === 'Mailchimp' ? undefined : "Discover Contacts"}
          onAction={filterSource === 'Mailchimp' ? undefined : onNavigateToPeopleResearch}
        />
      ) : (
        <div className="rounded-xl border border-[#ECE4F3] bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8FC] border-b border-[#ECE4F3] text-[#5E5870] font-medium">
                <tr>
                  <th className="py-3 px-4 w-10">
                    <input 
                      type="checkbox" 
                      className="rounded text-[#530093] focus:ring-[#530093]"
                      checked={selectedIds.length > 0 && selectedIds.length === contacts.length}
                      onChange={toggleSelectAll}
                    />
                  </th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Company & Role</th>
                  <th className="py-3 px-4">Source & Audience</th>
                  <th className="py-3 px-4">Email Intelligence</th>
                  <th className="py-3 px-4">Verification</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE4F3]">
                {contacts.map((contact) => {
                  const isMailchimp = contact.source === 'Mailchimp' || !!contact.mailchimp_member_id;
                  return (
                    <tr key={contact.id} className={`transition-colors ${selectedIds.includes(contact.id) ? 'bg-[#530093]/5' : 'hover:bg-[#FAF8FC]/60'}`}>
                      <td className="py-3 px-4">
                        <input 
                          type="checkbox" 
                          className="rounded text-[#530093] focus:ring-[#530093]"
                          checked={selectedIds.includes(contact.id)}
                          onChange={() => toggleSelectOne(contact.id)}
                        />
                      </td>

                      {/* Contact Name & Role */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${isMailchimp ? 'bg-sky-100 text-sky-700' : 'bg-[#530093]/10 text-[#530093]'}`}>
                            {contact.full_name?.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="font-bold text-[#1C1726] block">
                              {contact.full_name}
                            </span>
                            <span className="text-[11px] text-[#5E5870]">
                              {contact.current_job_title}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Company */}
                      <td className="py-3 px-4 font-semibold text-[#1C1726]">
                        {contact.company_name || 'Target Account'}
                        <div className="text-[10px] text-[#5E5870] font-normal mt-0.5">
                          {contact.department} • {contact.location || 'HQ'}
                        </div>
                      </td>

                      {/* Source & Audience (Requirement Part 4) */}
                      <td className="py-3 px-4">
                        {isMailchimp ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                              <DownloadCloud className="w-2.5 h-2.5 text-sky-600" />
                              Mailchimp
                            </span>
                            <div className="text-[10px] text-[#5E5870] font-mono">
                              Audience: {contact.mailchimp_audience_id || 'Primary'}
                            </div>
                            {contact.mailchimp_status && (
                              <span className="inline-block text-[9px] uppercase px-1 py-0.2 rounded font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                {contact.mailchimp_status}
                              </span>
                            )}
                            {contact.mailchimp_last_synced_at && (
                              <div className="text-[9px] text-[#5E5870]/80">
                                Synced: {new Date(contact.mailchimp_last_synced_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            )}
                          </div>
                        ) : contact.source === 'Apollo' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-orange-50 text-orange-800 border border-orange-200">
                            Apollo.io
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                            Web Research
                          </span>
                        )}
                      </td>

                      {/* Email Intelligence */}
                      <td className="py-3 px-4">
                        {contact.email ? (
                          <div className="space-y-1">
                            <span className="font-mono text-[#1C1726] font-bold text-[10px] block">
                              {contact.email}
                            </span>
                            <span className={`text-[8px] px-1.5 py-0.5 rounded uppercase font-bold border ${
                              contact.verification_status === 'verified'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                            }`}>
                              {contact.verification_status === 'verified' ? 'EMAIL VERIFIED' : 'UNVERIFIED'}
                            </span>
                          </div>
                        ) : emails[contact.id]?.some((e) => e.email) ? (
                          <div className="space-y-1">
                            {emails[contact.id]
                              .filter((e) => e.email)
                              .slice(0, 1)
                              .map((e) => (
                                <div key={e.id} className="flex flex-col gap-1">
                                  <span className="font-mono text-[#1C1726] font-bold text-[10px]">
                                    {e.email}
                                  </span>
                                </div>
                              ))}
                          </div>
                        ) : (
                          <span className="text-[#5E5870] italic text-[11px]">Email Intelligence Pending</span>
                        )}
                      </td>

                      {/* Verification Status */}
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] uppercase font-mono px-2 py-0.5 rounded font-bold border ${
                            contact.verification_status === 'verified'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {contact.verification_status === 'verified' ? 'VERIFIED' : 'NEEDS VERIFICATION'}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isMailchimp && (
                            <button
                              type="button"
                              onClick={() => setMailchimpModalContact(contact)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md transition-colors"
                              title="View real Mailchimp subscriber metadata"
                            >
                              <DownloadCloud className="w-3 h-3" />
                              <span>Mailchimp Info</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActivePersonForEmail(contact.id);
                              setIsEmailModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#530093] bg-white hover:bg-[#FAF8FC] border border-[#ECE4F3] rounded-md transition-colors shadow-xs"
                          >
                            <Mail className="w-3 h-3" />
                            <span>Draft</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedPerson(contact)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#530093] hover:bg-[#3A0068] rounded-md transition-colors shadow-xs"
                          >
                            <FileText className="w-3 h-3" />
                            <span>Dossier</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal 1: Person Intelligence Dossier Modal */}
      <PersonIntelligenceModal
        isOpen={selectedPerson !== null}
        person={selectedPerson}
        onClose={() => setSelectedPerson(null)}
        onUpdateStatus={handleUpdateStatus}
      />
      
      {/* Modal 2: Email Draft Modal */}
      <EmailDraftModal
        isOpen={isEmailModalOpen}
        personId={activePersonForEmail}
        onClose={() => {
          setIsEmailModalOpen(false);
          setActivePersonForEmail(null);
        }}
        onStatusChange={loadContacts}
      />

      {/* Modal 3: Real Mailchimp Contact Information Modal (Requirement Part 4) */}
      {mailchimpModalContact && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#ECE4F3] space-y-5 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-[#ECE4F3] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
                  <DownloadCloud className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#1C1726]">Mailchimp Subscriber Dossier</h3>
                  <p className="text-xs text-[#5E5870]">Real provider data from Mailchimp v3 API</p>
                </div>
              </div>
              <button 
                onClick={() => setMailchimpModalContact(null)}
                className="text-gray-400 hover:text-gray-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-[#FAF8FC] p-3.5 rounded-xl border border-[#ECE4F3] space-y-2 font-mono">
                <div><span className="text-[#5E5870]">FULL_NAME:</span> <strong className="text-[#1C1726]">{mailchimpModalContact.full_name}</strong></div>
                <div><span className="text-[#5E5870]">EMAIL:</span> <strong className="text-[#1C1726]">{mailchimpModalContact.email}</strong></div>
                <div><span className="text-[#5E5870]">STATUS:</span> <span className="text-emerald-700 font-bold uppercase">{mailchimpModalContact.mailchimp_status || 'subscribed'}</span></div>
                <div><span className="text-[#5E5870]">MEMBER_ID:</span> <span className="text-[#530093]">{mailchimpModalContact.mailchimp_member_id || 'N/A'}</span></div>
                <div><span className="text-[#5E5870]">AUDIENCE_ID:</span> <span className="text-[#1C1726]">{mailchimpModalContact.mailchimp_audience_id || 'N/A'}</span></div>
                <div><span className="text-[#5E5870]">ACCOUNT_ID:</span> <span className="text-[#1C1726]">{mailchimpModalContact.mailchimp_account_id || 'N/A'}</span></div>
                <div><span className="text-[#5E5870]">EMAIL_TYPE:</span> <span className="text-[#1C1726]">{mailchimpModalContact.mailchimp_email_type || 'html'}</span></div>
                <div><span className="text-[#5E5870]">VIP:</span> <span className="text-[#1C1726]">{mailchimpModalContact.mailchimp_vip ? 'Yes' : 'No'}</span></div>
                <div><span className="text-[#5E5870]">SOURCE:</span> <span className="text-sky-700 font-bold">{mailchimpModalContact.source || 'Mailchimp'}</span></div>
              </div>

              {mailchimpModalContact.mailchimp_tags && mailchimpModalContact.mailchimp_tags.length > 0 && (
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-[#5E5870] uppercase">Tags</span>
                  <div className="flex flex-wrap gap-1">
                    {mailchimpModalContact.mailchimp_tags.map((t, idx) => (
                      <span key={idx} className="px-2 py-0.5 bg-gray-100 text-gray-800 rounded text-[10px] font-medium">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 bg-gray-50 rounded-xl space-y-1 text-[11px] text-[#5E5870]">
                {mailchimpModalContact.mailchimp_timestamp_opt && (
                  <div>Opt-in: {new Date(mailchimpModalContact.mailchimp_timestamp_opt).toLocaleString()}</div>
                )}
                {mailchimpModalContact.mailchimp_last_changed && (
                  <div>Last Changed: {new Date(mailchimpModalContact.mailchimp_last_changed).toLocaleString()}</div>
                )}
                {mailchimpModalContact.mailchimp_last_synced_at && (
                  <div>Last Synced: {new Date(mailchimpModalContact.mailchimp_last_synced_at).toLocaleString()}</div>
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setMailchimpModalContact(null)}
                className="px-4 py-2 bg-[#530093] hover:bg-[#3A0068] text-white rounded-xl text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

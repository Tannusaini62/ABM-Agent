import React, { useState, useEffect } from 'react';
import { Mail, CheckCircle2, Send, Clock, Inbox, Sparkles, Filter, Loader2, User, Layers, Image as ImageIcon } from 'lucide-react';
import { EmailDraft, EmailDraftStatus } from '../../types/outreach';
import { EmptyState } from '../common/EmptyState';
import { EmailDraftPreview } from './EmailDraftPreview';
import { EmailDraftModal } from './EmailDraftModal';
import { BulkCampaignEngineModal } from './BulkCampaignEngineModal';
import { outreachService } from '../../services/outreachService';
import { NavItemKey } from '../layout/Sidebar';
import { apiClient } from '../../services/apiClient';
import { useActiveCampaign, CampaignPicker, Msg } from '../campaigns/CampaignFlowPanels';
import { AudienceSubsetPicker, Subset } from '../mailchimp/MailchimpWorkspace';

export type OutreachTab = 'drafts' | 'approval-queue' | 'sent' | 'follow-ups';

interface OutreachViewProps {
  initialTab?: OutreachTab;
  onNavigate?: (view: NavItemKey) => void;
}

export const OutreachView: React.FC<OutreachViewProps> = ({
  initialTab = 'drafts',
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<OutreachTab>(initialTab);
  const [drafts, setDrafts] = useState<EmailDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const ac = useActiveCampaign();
  const [lookups, setLookups] = useState<{ people: any[]; accounts: any[] }>({ people: [], accounts: [] });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState('');
  const [lists, setLists] = useState<any[]>([]);
  const [mc, setMc] = useState({ list_id: '', from_name: 'mFilterIt', reply_to: '' });
  const [subset, setSubset] = useState<Subset>(null);
  const [editing, setEditing] = useState<Record<string, { subject: string; body: string }>>({});

  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Bulk Engine Modal State
  const [isBulkEngineOpen, setIsBulkEngineOpen] = useState(false);
  const [activeCampaignId, setActiveCampaignId] = useState<string>('c_default');
  const [activeCampaignName, setActiveCampaignName] = useState<string>('Global Mixed ABM Campaign');

  const loadDrafts = async () => {
    setLoading(true);
    setError(null);
    try {
      const cq = ac.id ? `&campaign_id=${encodeURIComponent(ac.id)}` : '';
      let data: any[] = [];
      if (activeTab === 'follow-ups') {
        data = await apiClient<any[]>(`/api/outreach/follow-ups?x=1${cq}`);
      } else if (activeTab === 'approval-queue') {
        // Pending items to review, plus approved items waiting to be sent.
        const [pend, appr] = await Promise.all([apiClient<any[]>(`/api/email-drafts?status=pending_approval${cq}`), apiClient<any[]>(`/api/email-drafts?status=approved${cq}`)]);
        data = [...pend, ...appr];
      } else {
        const status = activeTab === 'drafts' ? 'draft' : 'sent';
        data = await apiClient<any[]>(`/api/email-drafts?status=${status}${cq}`);
        if (activeTab === 'drafts') data = data.concat(await apiClient<any[]>(`/api/email-drafts?status=edited${cq}`).catch(() => []));
      }
      setDrafts(data as any);
      const [people, accounts] = await Promise.all([apiClient<any[]>('/api/people').catch(() => []), ac.id ? apiClient<any[]>(`/api/campaigns/${ac.id}/accounts`).catch(() => []) : Promise.resolve([])]);
      setLookups({ people, accounts });
      if (ac.id) { setActiveCampaignId(ac.id); setActiveCampaignName(ac.campaign?.name || ac.id); }
    } catch (err: any) {
      setError(err.message || 'Failed to load outreach data');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { if (activeTab === 'approval-queue') apiClient<any>('/api/mailchimp/audiences').then(d => setLists(d.lists || [])).catch(() => {}); }, [activeTab]);
  const act = async (id: string, fn: () => Promise<any>, ok: string) => {
    setBusyId(id); setMsg(null);
    try { await fn(); setMsg({ ok: true, text: ok }); await loadDrafts(); } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setBusyId('');
  };
  const send = (d: any) => {
    if (!mc.list_id || !mc.reply_to) { setMsg({ ok: false, text: 'Choose a Mailchimp audience and reply-to address above first.' }); return; }
    const c = prompt(`Send "${d.subject}" through Mailchimp now? Type SEND to confirm.`);
    if (c !== 'SEND') return;
    act(d.id, () => apiClient(`/api/email-drafts/${d.id}/send-mailchimp`, { method: 'POST', body: JSON.stringify({ ...mc, subset, confirm: 'SEND' }) }), 'Mailchimp confirmed the send. It now appears in Sent.');
  };

  useEffect(() => {
    loadDrafts();
  }, [activeTab, ac.id]);

  const handleOpenDraft = (personId: string) => {
    setSelectedPersonId(personId);
    setIsModalOpen(true);
  };

  const getStatusIcon = (status: OutreachTab) => {
    switch (status) {
      case 'drafts': return Inbox;
      case 'approval-queue': return CheckCircle2;
      case 'sent': return Send;
      case 'follow-ups': return Clock;
      default: return Mail;
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1C1726] tracking-tight">
            Outreach Workflow
          </h2>
          <p className="text-xs text-[#5E5870]">
            Review AI-personalized email pitches, manage the approval queue, and track multi-touch follow-ups
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsBulkEngineOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#530093] hover:bg-[#3A0068] rounded-xl transition-all shadow-md"
          >
            <Layers className="w-4 h-4 text-[#FFCC29]" />
            <span>Bulk Campaign Engine (Multi-Industry)</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate?.('people-research')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-[#530093] bg-purple-50 hover:bg-purple-100 rounded-xl transition-colors border border-purple-200"
          >
            <Sparkles className="w-4 h-4 text-[#A21094]" />
            <span>Generate Single Pitch</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-[#ECE4F3] pb-px overflow-x-auto">
        {(['drafts', 'approval-queue', 'sent', 'follow-ups'] as OutreachTab[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === tab
                ? 'border-[#530093] text-[#530093] font-semibold'
                : 'border-transparent text-[#5E5870] hover:text-[#1C1726]'
            }`}
          >
            {React.createElement(getStatusIcon(tab), { className: "w-4 h-4" })}
            <span className="capitalize">{String(tab || '').replace('-', ' ')}</span>
          </button>
        ))}
      </div>

      <CampaignPicker ac={{ ...ac, campaigns: ac.campaigns }} hint="All outreach below is filtered to this campaign" />
      <Msg m={msg} />
      {activeTab === 'approval-queue' && (
        <div className="flex flex-wrap gap-2 items-center bg-white border rounded-xl p-3 text-xs">
          <b className="text-[#530093]">Send settings</b>
          <select value={mc.list_id} onChange={e => setMc({ ...mc, list_id: e.target.value })} className="border rounded-lg px-2 py-1.5"><option value="">Mailchimp audience (use a test audience first)…</option>{lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          <AudienceSubsetPicker listId={mc.list_id} value={subset} onChange={setSubset} allLabel="Any contact in audience" />
          <input value={mc.from_name} onChange={e => setMc({ ...mc, from_name: e.target.value })} placeholder="From name" className="border rounded-lg px-2 py-1.5" />
          <input value={mc.reply_to} onChange={e => setMc({ ...mc, reply_to: e.target.value })} placeholder="Reply-to (verified domain)" className="border rounded-lg px-2 py-1.5" />
          <span className="text-slate-500">Only approved emails can be sent; recipients must be subscribed in the audience{subset ? ` and be in ${subset.type} "${subset.name}"` : ''}.</span>
        </div>)}

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-[#530093]" />
        </div>
      ) : error ? (
        <div className="p-8 text-center bg-red-50 rounded-xl border border-red-100">
           <p className="text-sm text-red-600">{error}</p>
           <button onClick={loadDrafts} className="mt-4 text-xs font-bold text-red-700 underline uppercase">Retry</button>
        </div>
      ) : drafts.length === 0 ? (
        <EmptyState
          icon={getStatusIcon(activeTab)}
          title={`No ${String(activeTab || '').replace('-', ' ')} found.`}
          description="Outreach drafts appear here after they are generated for researched contacts."
          actionText="Go to Research"
          onAction={() => onNavigate?.('people-research')}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {(drafts as any[]).map((d: any) => {
            const person = d.person && d.person.full_name ? d.person : lookups.people.find(p => p.id === d.person_id);
            const account = d.account || lookups.accounts.find(a => a.id === d.account_id);
            const campaignName = d.campaign?.name || ac.campaigns.find(c => c.id === d.campaign_id)?.name || d.campaign_id || '—';
            const step = String(d.variant_type || '').startsWith('sequence_step_') ? Number(String(d.variant_type).split('_').pop()) : null;
            const ed = editing[d.id];
            return (
              <div key={d.id} className="p-4 bg-white border border-[#ECE4F3] rounded-xl text-xs space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-[#FAF8FC] flex items-center justify-center border border-[#ECE4F3]"><User className="w-4 h-4 text-[#530093]" /></div>
                    <div>
                      <div className="text-sm font-bold text-[#1C1726]">{person?.full_name || d.person_id}</div>
                      <div className="text-[11px] text-[#5E5870]">{person?.current_job_title || '—'} · {account?.company_name || person?.company_name || '—'}</div>
                      <div className="text-[10px] text-slate-400">Campaign: {campaignName}{step ? ` · Email ${step} of 4` : ''}{d.relevant_solution ? ` · ${d.relevant_solution}` : ''}</div>
                    </div>
                  </div>
                  <div className="text-right space-y-1">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${d.status === 'sent' ? 'bg-emerald-100 text-emerald-700' : d.status === 'pending_approval' ? 'bg-amber-100 text-amber-700' : d.status === 'approved' ? 'bg-sky-100 text-sky-700' : d.status === 'paused' ? 'bg-slate-200 text-slate-600' : 'bg-slate-100 text-slate-600'}`}>{String(d.status).replace('_', ' ')}</span>
                    {activeTab === 'sent' && <div className="text-[10px] text-slate-500">{d.sent_at && new Date(d.sent_at).toLocaleString()}<br />Mailchimp {d.provider_campaign_id} · {d.provider_status}</div>}
                    {activeTab === 'follow-ups' && <div className="text-[10px] text-slate-500">{d.due_at ? `Due ${new Date(d.due_at).toLocaleDateString()}` : d.waiting_for}</div>}
                  </div>
                </div>
                {activeTab === 'follow-ups' && d.previous_email && <div className="text-[11px] bg-slate-50 rounded p-2">Previous: <b>{d.previous_email.subject}</b> ({d.previous_email.status}{d.previous_email.sent_at ? `, sent ${new Date(d.previous_email.sent_at).toLocaleDateString()}` : ''})</div>}
                {ed ? (<div className="space-y-1">
                  <input value={ed.subject} onChange={e => setEditing({ ...editing, [d.id]: { ...ed, subject: e.target.value } })} className="w-full border rounded px-2 py-1 font-semibold" />
                  <textarea value={ed.body} rows={6} onChange={e => setEditing({ ...editing, [d.id]: { ...ed, body: e.target.value } })} className="w-full border rounded px-2 py-1" />
                </div>) : (<div className="border-t border-[#FAF8FC] pt-2"><div className="font-bold text-[#1C1726] mb-1">{d.subject}</div><div className="text-[#5E5870] whitespace-pre-wrap">{d.body}</div>{d.cta && <div className="text-[#530093] mt-1">CTA: {d.cta}</div>}</div>)}
                <div className="flex flex-wrap gap-2 pt-1">
                  {d.status !== 'sent' && !ed && <button onClick={() => setEditing({ ...editing, [d.id]: { subject: d.subject, body: d.body } })} className="text-[#530093] font-semibold">Edit</button>}
                  {ed && <button disabled={busyId === d.id} onClick={() => act(d.id, async () => { await apiClient(`/api/email-drafts/${d.id}`, { method: 'PATCH', body: JSON.stringify({ subject: ed.subject, body: ed.body, cta: d.cta, status: 'edited' }) }); const c = { ...editing }; delete c[d.id]; setEditing(c); }, 'Saved. Edited emails must be approved again.')} className="text-emerald-700 font-semibold">Save</button>}
                  {['draft', 'edited', 'rejected', 'paused'].includes(d.status) && !ed && <button disabled={busyId === d.id} onClick={() => act(d.id, () => apiClient(`/api/email-drafts/${d.id}/submit`, { method: 'POST' }), 'Sent to Approval Queue.')} className="text-amber-700 font-semibold">Submit for approval</button>}
                  {d.status === 'pending_approval' && <>
                    <button disabled={busyId === d.id} onClick={() => act(d.id, () => apiClient(`/api/email-drafts/${d.id}/approve`, { method: 'POST', body: JSON.stringify({}) }), 'Approved.')} className="text-emerald-700 font-semibold">Approve</button>
                    <button disabled={busyId === d.id} onClick={() => { const r = prompt('Reason for rejection?') || ''; act(d.id, () => apiClient(`/api/email-drafts/${d.id}/reject`, { method: 'POST', body: JSON.stringify({ rejection_reason: r }) }), 'Rejected.'); }} className="text-red-600 font-semibold">Reject</button></>}
                  {d.status === 'approved' && <button disabled={busyId === d.id} onClick={() => send(d)} className="text-white bg-[#530093] rounded px-2 py-0.5 font-semibold">{busyId === d.id ? 'Sending…' : 'Send via Mailchimp'}</button>}
                  {activeTab === 'follow-ups' && d.status !== 'sent' && <button disabled={busyId === d.id} onClick={() => act(d.id, () => apiClient(`/api/email-drafts/${d.id}/pause`, { method: 'POST' }), d.status === 'paused' ? 'Resumed.' : 'Paused.')} className="text-slate-600 font-semibold">{d.status === 'paused' ? 'Resume' : 'Pause'}</button>}
                  {person?.id && <button onClick={() => handleOpenDraft(person.id)} className="text-slate-500 ml-auto">Open contact drafts</button>}
                </div>
              </div>);
          })}
        </div>
      )}

      <EmailDraftModal
        isOpen={isModalOpen}
        personId={selectedPersonId}
        onClose={() => {
          setIsModalOpen(false);
          setSelectedPersonId(null);
        }}
        onStatusChange={loadDrafts}
      />
      {/* Bulk Campaign Engine Modal */}
      <BulkCampaignEngineModal
        campaignId={activeCampaignId}
        campaignName={activeCampaignName}
        isOpen={isBulkEngineOpen}
        onClose={() => setIsBulkEngineOpen(false)}
        onShowSuccess={(title, msg) => {
          loadDrafts();
        }}
        onShowError={(title, msg) => {
          console.error(title, msg);
        }}
      />
    </div>
  );
};

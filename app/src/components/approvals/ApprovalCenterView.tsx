import React, { useEffect, useState } from 'react';
import { ShieldCheck, Check, X, AlertCircle, Send, Loader2 } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

const TABS = ['pending', 'approved', 'rejected', 'consumed', 'invalidated'] as const;

export function ApprovalCenterView() {
  const [tab, setTab] = useState<typeof TABS[number]>('pending');
  const [items, setItems] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [approver, setApprover] = useState(() => { try { return localStorage.getItem('abm_approver') || ''; } catch { return ''; } });
  const [note, setNote] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    const d: any = await apiClient(`/api/approvals?status=${tab}`);
    setItems(d.approvals || []);
  };
  useEffect(() => { load().catch(e => setMsg({ ok: false, text: e.message })); setSelected(null); }, [tab]);

  const decide = async (decision: 'approved' | 'rejected') => {
    if (!approver.trim()) { setMsg({ ok: false, text: 'Enter your name as approver.' }); return; }
    try { localStorage.setItem('abm_approver', approver); } catch {}
    setBusy(true); setMsg(null);
    try {
      const d: any = await apiClient(`/api/approvals/${selected.id}/decide`, { method: 'POST', body: JSON.stringify({ decision, approver, note }) });
      setSelected(d.approval); setMsg({ ok: true, text: `Marked ${decision}.` }); load();
    } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };

  const send = async () => {
    setBusy(true); setMsg(null);
    try {
      const d: any = await apiClient(`/api/mc/campaigns/${selected.ref_id}/send`, { method: 'POST', body: JSON.stringify({ approval_id: selected.id, confirm: confirmText }) });
      setMsg({ ok: true, text: `${d.note}. Mailchimp campaign ${d.mailchimp?.id}, status: ${d.mailchimp?.status}` });
      setConfirmText(''); load();
    } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  };

  const s = selected?.summary || {};
  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-xl font-bold text-[#1C1726] flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-[#530093]" /> Approval Center</h1>
        <p className="text-xs text-slate-500 mt-1">Every send and credit-consuming action waits here. An approval covers the exact content and recipients shown; any change afterwards needs a new approval.</p>
      </div>
      <div className="flex gap-1">
        {TABS.map(t => (
          <button key={t} onClick={() => setTab(t)} className={`text-xs px-3 py-1.5 rounded-lg capitalize ${tab === t ? 'bg-[#530093] text-white font-semibold' : 'bg-white border text-slate-600'}`}>{t}</button>
        ))}
      </div>
      {msg && <div className={`text-xs rounded-lg p-2 border flex gap-2 ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}><AlertCircle className="w-3.5 h-3.5 mt-0.5" />{msg.text}</div>}
      <div className="grid grid-cols-5 gap-4">
        <div className="col-span-2 bg-white border rounded-xl divide-y max-h-[70vh] overflow-auto">
          {items.length === 0 && <p className="p-4 text-xs text-slate-500">Nothing {tab}.</p>}
          {items.map(a => (
            <button key={a.id} onClick={() => { setSelected(a); setMsg(null); }} className={`w-full text-left p-3 hover:bg-[#FAF8FC] ${selected?.id === a.id ? 'bg-[#530093]/5' : ''}`}>
              <div className="text-xs font-semibold text-[#1C1726]">{a.title}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">{a.kind} · {new Date(a.created_at).toLocaleString()}{a.decided_by && ` · ${a.status} by ${a.decided_by}`}</div>
            </button>
          ))}
        </div>
        <div className="col-span-3 bg-white border rounded-xl p-4 space-y-3">
          {!selected && <p className="text-xs text-slate-500">Select an item to review.</p>}
          {selected && (
            <>
              <div>
                <h2 className="font-semibold text-sm">{selected.title}</h2>
                <p className="text-[11px] text-slate-500">Status: <b>{selected.status}</b> · requested {new Date(selected.created_at).toLocaleString()}
                  {selected.decided_at && ` · decided ${new Date(selected.decided_at).toLocaleString()} by ${selected.decided_by}`}
                  {selected.consumed_at && ` · executed ${new Date(selected.consumed_at).toLocaleString()}`}</p>
              </div>
              {selected.kind === 'mailchimp_send' ? (
                <div className="space-y-2 text-xs">
                  <div className="grid grid-cols-2 gap-2">
                    <div><span className="text-slate-500">Mailchimp campaign:</span> {s.campaign_id}</div>
                    <div><span className="text-slate-500">Audience:</span> {s.audience_id}</div>
                    <div><span className="text-slate-500">Role:</span> {s.role || '—'}</div>
                    <div><span className="text-slate-500">Solution:</span> {s.solution || '—'}</div>
                  </div>
                  <div><span className="text-slate-500">Subject:</span> <b>{s.subject}</b></div>
                  <details><summary className="cursor-pointer text-[#530093]">{(s.recipients || []).length} recipients</summary>
                    <div className="mt-1 max-h-32 overflow-auto bg-slate-50 rounded p-2">{(s.recipients || []).join(', ')}</div></details>
                  <iframe title="email preview" srcDoc={s.html} className="w-full h-80 border rounded-lg bg-white" sandbox="" />
                </div>
              ) : (
                <pre className="text-[11px] bg-slate-50 rounded p-2 overflow-auto max-h-80">{JSON.stringify(s, null, 2)}</pre>
              )}

              {selected.status === 'pending' && (
                <div className="space-y-2 border-t pt-3">
                  <div className="flex gap-2">
                    <input value={approver} onChange={e => setApprover(e.target.value)} placeholder="Approver name" className="text-xs border rounded-lg px-2 py-1.5 w-40" />
                    <input value={note} onChange={e => setNote(e.target.value)} placeholder="Note (optional)" className="text-xs border rounded-lg px-2 py-1.5 flex-1" />
                  </div>
                  <div className="flex gap-2">
                    <button disabled={busy} onClick={() => decide('approved')} className="text-xs font-semibold bg-emerald-600 text-white rounded-lg px-3 py-1.5 flex items-center gap-1"><Check className="w-3.5 h-3.5" />Approve</button>
                    <button disabled={busy} onClick={() => decide('rejected')} className="text-xs font-semibold bg-white border border-red-300 text-red-700 rounded-lg px-3 py-1.5 flex items-center gap-1"><X className="w-3.5 h-3.5" />Reject</button>
                  </div>
                </div>
              )}

              {selected.status === 'approved' && selected.kind === 'mailchimp_send' && (
                <div className="border-t pt-3 space-y-2">
                  <p className="text-xs text-slate-600">Final step. This sends the real Mailchimp campaign to the recipients above. Type <b>SEND</b> to confirm.</p>
                  <div className="flex gap-2">
                    <input value={confirmText} onChange={e => setConfirmText(e.target.value)} placeholder="SEND" className="text-xs border rounded-lg px-2 py-1.5 w-28" />
                    <button disabled={busy || confirmText !== 'SEND'} onClick={send} className="text-xs font-semibold bg-[#530093] text-white rounded-lg px-3 py-1.5 flex items-center gap-1 disabled:opacity-40">
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}Send campaign</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

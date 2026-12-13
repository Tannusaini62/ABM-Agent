// Mailchimp-style audience workspace + a reusable Segment / Tag / Group picker.
// All data comes live from the connected Mailchimp account.
import React, { useEffect, useState } from 'react';
import { Loader2, Search, Tag, Users, Layers, FolderTree, RefreshCw, AlertCircle } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

export type Subset = { type: 'segment' | 'tag' | 'group'; id: string; name: string; category_id?: string } | null;

export function useAudienceOverview(listId: string) {
  const [ov, setOv] = useState<any>(null); const [err, setErr] = useState(''); const [loading, setLoading] = useState(false);
  const load = () => {
    if (!listId) { setOv(null); return; }
    setLoading(true); setErr('');
    apiClient<any>(`/api/mc/lists/${listId}/overview`).then(setOv).catch(e => setErr(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, [listId]);
  return { ov, err, loading, reload: load };
}

// Dropdown: whole audience, or a Segment / Tag / Group made in Mailchimp.
export function AudienceSubsetPicker({ listId, value, onChange, allLabel = 'Entire audience (no filter)' }: { listId: string; value: Subset; onChange: (s: Subset) => void; allLabel?: string }) {
  const { ov, err, loading } = useAudienceOverview(listId);
  useEffect(() => { onChange(null); }, [listId]);
  if (!listId) return null;
  const key = value ? `${value.type}:${value.category_id || ''}:${value.id}` : '';
  return (
    <span className="inline-flex items-center gap-1">
      <select value={key} disabled={loading} onChange={e => {
        const v = e.target.value; if (!v) return onChange(null);
        const [type, cat, id] = v.split(':');
        if (type === 'group') { const g = ov.groups.find((x: any) => x.category_id === cat); const i = g?.interests.find((x: any) => x.id === id); return onChange({ type: 'group', id, category_id: cat, name: `${g?.title}: ${i?.name}` }); }
        const src = type === 'tag' ? ov.tags : ov.segments; const it = src.find((x: any) => String(x.id) === id);
        onChange({ type: type as any, id, name: it?.name || id });
      }} className="border rounded-lg px-2 py-1.5 text-xs max-w-[260px]">
        <option value="">{loading ? 'Loading segments & tags…' : allLabel}</option>
        {ov?.tags?.length > 0 && <optgroup label="Tags">{ov.tags.map((t: any) => <option key={t.id} value={`tag::${t.id}`}>🏷 {t.name} ({t.count})</option>)}</optgroup>}
        {ov?.segments?.length > 0 && <optgroup label="Segments">{ov.segments.map((t: any) => <option key={t.id} value={`segment::${t.id}`}>◧ {t.name} ({t.count})</option>)}</optgroup>}
        {ov?.groups?.map((g: any) => <optgroup key={g.category_id} label={`Group: ${g.title}`}>{g.interests.map((i: any) => <option key={i.id} value={`group:${g.category_id}:${i.id}`}>▣ {i.name} ({i.count})</option>)}</optgroup>)}
      </select>
      {err && <span className="text-[10px] text-red-600" title={err}>segments unavailable</span>}
    </span>);
}

const STATUS = [['', 'All contacts'], ['subscribed', 'Subscribed'], ['unsubscribed', 'Unsubscribed'], ['cleaned', 'Cleaned'], ['pending', 'Pending'], ['transactional', 'Non-subscribed']];
const badge: Record<string, string> = { subscribed: 'bg-emerald-50 text-emerald-700', unsubscribed: 'bg-slate-100 text-slate-600', cleaned: 'bg-red-50 text-red-600', pending: 'bg-amber-50 text-amber-700', transactional: 'bg-sky-50 text-sky-700' };
const stars = (n: number) => '★★★★★'.slice(0, Math.max(0, Math.min(5, n || 0))).padEnd(5, '☆');

export function MailchimpWorkspace() {
  const [lists, setLists] = useState<any[]>([]); const [listId, setListId] = useState(''); const [listErr, setListErr] = useState('');
  const { ov, err: ovErr, loading: ovLoading, reload } = useAudienceOverview(listId);
  const [tab, setTab] = useState<'contacts' | 'tags' | 'segments' | 'groups'>('contacts');
  const [filter, setFilter] = useState<{ status: string; subset: Subset; search: string }>({ status: '', subset: null, search: '' });
  const [data, setData] = useState<any>(null); const [page, setPage] = useState(1); const [loading, setLoading] = useState(false); const [err, setErr] = useState('');
  const [sel, setSel] = useState<string[]>([]); const [tagName, setTagName] = useState(''); const [msg, setMsg] = useState('');

  useEffect(() => { apiClient<any>('/api/mc/lists').then(d => { setLists(d.lists || []); if (d.lists?.[0]) setListId(d.lists[0].id); }).catch(e => setListErr(e.message)); }, []);
  const loadMembers = async (p = 1, f = filter) => {
    if (!listId) return; setLoading(true); setErr(''); setSel([]);
    const qs = new URLSearchParams({ page: String(p), per_page: '25' });
    if (f.search) qs.set('search', f.search);
    if (f.status) qs.set('status', f.status);
    if (f.subset?.type === 'group') { qs.set('interest_id', f.subset.id); qs.set('category_id', f.subset.category_id || ''); }
    else if (f.subset) qs.set('segment_id', f.subset.id);
    try { setData(await apiClient(`/api/mc/lists/${listId}/members?${qs}`)); setPage(p); } catch (e: any) { setErr(e.message); }
    setLoading(false);
  };
  useEffect(() => { setFilter({ status: '', subset: null, search: '' }); setTab('contacts'); }, [listId]);
  useEffect(() => { loadMembers(1); }, [listId, filter.status, filter.subset?.id]);
  const openSubset = (s: Subset) => { setFilter({ ...filter, subset: s, search: '' }); setTab('contacts'); };
  const tagAction = async (action: 'add' | 'remove') => {
    if (!tagName.trim() || !sel.length) return;
    if (!confirm(`${action === 'add' ? 'Add' : 'Remove'} tag "${tagName}" ${action === 'add' ? 'to' : 'from'} ${sel.length} contact(s) in Mailchimp?`)) return;
    try { const d: any = await apiClient(`/api/mc/lists/${listId}/tags`, { method: 'POST', body: JSON.stringify({ emails: sel, tag: tagName, action, confirm: true }) }); setMsg(`Updated ${d.updated} contact(s)${d.failed?.length ? `, ${d.failed.length} failed` : ''}.`); reload(); loadMembers(page); }
    catch (e: any) { setMsg(e.message); }
  };
  const st = ov?.list?.stats; const pages = data ? Math.max(1, Math.ceil((data.total || 0) / 25)) : 1;
  const pct = (v: any) => typeof v === 'number' ? `${v.toFixed(1)}%` : '—';

  if (listErr) return <div className="bg-white border rounded-2xl p-5 text-sm text-red-700 flex gap-2"><AlertCircle className="w-4 h-4 mt-0.5" />Mailchimp is not reachable: {listErr}. Connect it in Settings → Integrations.</div>;
  return (
    <div className="bg-white border border-[#ECE4F3] rounded-2xl overflow-hidden">
      {/* Audience header like Mailchimp */}
      <div className="px-5 pt-5 pb-3 border-b">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold text-[#241C15]">Audience</h2>
          <select value={listId} onChange={e => setListId(e.target.value)} className="border rounded-lg px-3 py-1.5 text-sm">{lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          <button onClick={() => { reload(); loadMembers(page); }} className="text-slate-500 hover:text-[#241C15]" title="Refresh"><RefreshCw className={`w-4 h-4 ${ovLoading || loading ? 'animate-spin' : ''}`} /></button>
        </div>
        {st && <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mt-4">
          {[['Total contacts', (st.member_count || 0) + (st.unsubscribe_count || 0) + (st.cleaned_count || 0)], ['Subscribed', st.member_count], ['Unsubscribed', st.unsubscribe_count], ['Cleaned', st.cleaned_count], ['Avg. open rate', pct(st.open_rate)], ['Avg. click rate', pct(st.click_rate)]].map(([l, v]) => (
            <div key={l as string} className="border rounded-xl p-3"><div className="text-[11px] text-slate-500">{l}</div><div className="text-lg font-semibold text-[#241C15]">{typeof v === 'number' ? v.toLocaleString() : v}</div></div>))}
        </div>}
        <div className="flex gap-5 mt-4 text-sm">
          {([['contacts', 'All contacts', Users], ['tags', `Tags (${ov?.tags?.length ?? 0})`, Tag], ['segments', `Segments (${ov?.segments?.length ?? 0})`, Layers], ['groups', `Groups (${ov?.groups?.length ?? 0})`, FolderTree]] as const).map(([k, l, I]) => (
            <button key={k} onClick={() => setTab(k)} className={`pb-2 inline-flex items-center gap-1.5 ${tab === k ? 'border-b-2 border-[#007C89] text-[#007C89] font-semibold' : 'text-slate-600'}`}><I className="w-4 h-4" />{l}</button>))}
        </div>
      </div>
      {ovErr && <div className="px-5 py-2 text-xs text-red-600">{ovErr}</div>}

      {tab === 'contacts' && (<div>
        <div className="flex flex-wrap items-center gap-2 px-5 py-3 border-b bg-[#F6F6F4]">
          <select value={filter.status} onChange={e => setFilter({ ...filter, status: e.target.value })} className="border rounded-lg px-2 py-1.5 text-xs bg-white">{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <AudienceSubsetPicker listId={listId} value={filter.subset} onChange={s => setFilter(f => ({ ...f, subset: s }))} allLabel="Any tag, segment or group" />
          <div className="relative"><Search className="w-3.5 h-3.5 absolute left-2 top-2 text-slate-400" /><input value={filter.search} onChange={e => setFilter({ ...filter, search: e.target.value })} onKeyDown={e => e.key === 'Enter' && loadMembers(1)} placeholder="Search by email or name" className="border rounded-lg pl-7 pr-2 py-1.5 text-xs w-56" /></div>
          {sel.length > 0 && <span className="ml-auto inline-flex items-center gap-1 text-xs">
            <b>{sel.length} selected</b>
            <input value={tagName} onChange={e => setTagName(e.target.value)} placeholder="Tag name" className="border rounded-lg px-2 py-1 w-32" />
            <button onClick={() => tagAction('add')} className="bg-[#007C89] text-white rounded-lg px-2 py-1">Add tag</button>
            <button onClick={() => tagAction('remove')} className="border rounded-lg px-2 py-1 bg-white">Remove tag</button></span>}
        </div>
        {msg && <div className="px-5 py-2 text-xs text-[#007C89]">{msg}</div>}
        {err && <div className="px-5 py-2 text-xs text-red-600">{err}</div>}
        <table className="w-full text-sm">
          <thead className="text-[11px] uppercase tracking-wide text-slate-500 border-b"><tr>
            <th className="p-3 w-8"><input type="checkbox" checked={!!data?.members?.length && sel.length === data.members.length} onChange={() => setSel(sel.length === data?.members?.length ? [] : (data?.members || []).map((m: any) => m.email))} /></th>
            <th className="text-left p-3">Email address</th><th className="text-left p-3">Name</th><th className="text-left p-3">Company</th><th className="text-left p-3">Email marketing</th><th className="text-left p-3">Tags</th><th className="text-left p-3">Rating</th><th className="text-left p-3">Last changed</th></tr></thead>
          <tbody>
            {loading && <tr><td colSpan={8} className="p-8 text-center text-slate-400"><Loader2 className="w-5 h-5 animate-spin inline" /></td></tr>}
            {!loading && data?.members?.map((m: any) => (
              <tr key={m.id} className="border-b hover:bg-[#F6F6F4]">
                <td className="p-3"><input type="checkbox" checked={sel.includes(m.email)} onChange={() => setSel(s => s.includes(m.email) ? s.filter(x => x !== m.email) : [...s, m.email])} /></td>
                <td className="p-3 text-[#007C89]">{m.email}</td><td className="p-3">{m.name || '—'}</td><td className="p-3 text-slate-600">{m.company || '—'}</td>
                <td className="p-3"><span className={`text-[11px] rounded-full px-2 py-0.5 ${badge[m.status] || 'bg-slate-100'}`}>{m.status === 'transactional' ? 'Non-subscribed' : m.status}</span></td>
                <td className="p-3"><div className="flex flex-wrap gap-1">{m.tags.map((t: any) => <button key={t.id} onClick={() => openSubset({ type: 'tag', id: String(t.id), name: t.name })} className="text-[10px] bg-[#E0F1F2] text-[#00585F] rounded px-1.5 py-0.5">{t.name}</button>)}</div></td>
                <td className="p-3 text-amber-500 text-xs">{stars(m.rating)}</td><td className="p-3 text-xs text-slate-500">{m.last_changed ? new Date(m.last_changed).toLocaleDateString() : '—'}</td>
              </tr>))}
            {!loading && data && !data.members?.length && <tr><td colSpan={8} className="p-8 text-center text-slate-400 text-xs">No contacts match.</td></tr>}
          </tbody>
        </table>
        {data && !filter.search && <div className="flex items-center gap-3 px-5 py-3 text-xs">
          <button disabled={page <= 1} onClick={() => loadMembers(page - 1)} className="disabled:opacity-30">‹ Prev</button>
          <span>Page {page} of {pages}</span>
          <button disabled={page >= pages} onClick={() => loadMembers(page + 1)} className="disabled:opacity-30">Next ›</button>
          <span className="text-slate-500">{Number(data.total || 0).toLocaleString()} contacts{filter.subset ? ` in ${filter.subset.type} "${filter.subset.name}"` : ''}{filter.status ? ` · ${filter.status}` : ''}</span>
        </div>}
      </div>)}

      {(tab === 'tags' || tab === 'segments') && (
        <table className="w-full text-sm">
          <thead className="text-[11px] uppercase tracking-wide text-slate-500 border-b"><tr><th className="text-left p-3">{tab === 'tags' ? 'Tag' : 'Segment'} name</th><th className="text-left p-3">Contacts</th><th className="text-left p-3">Updated</th><th></th></tr></thead>
          <tbody>{(ov?.[tab] || []).map((t: any) => (
            <tr key={t.id} className="border-b hover:bg-[#F6F6F4]"><td className="p-3 font-medium">{tab === 'tags' ? '🏷 ' : '◧ '}{t.name}</td><td className="p-3">{Number(t.count || 0).toLocaleString()}</td><td className="p-3 text-xs text-slate-500">{t.updated_at ? new Date(t.updated_at).toLocaleDateString() : '—'}</td>
              <td className="p-3 text-right"><button onClick={() => openSubset({ type: tab === 'tags' ? 'tag' : 'segment', id: String(t.id), name: t.name })} className="text-xs text-[#007C89] font-semibold">View contacts →</button></td></tr>))}
            {!(ov?.[tab] || []).length && <tr><td colSpan={4} className="p-8 text-center text-slate-400 text-xs">No {tab} in this audience. Create them in Mailchimp; they appear here automatically.</td></tr>}</tbody>
        </table>)}

      {tab === 'groups' && (<div className="p-5 space-y-4">
        {(ov?.groups || []).map((g: any) => (<div key={g.category_id} className="border rounded-xl">
          <div className="px-4 py-2 border-b bg-[#F6F6F4] text-sm font-semibold">{g.title} <span className="text-[11px] font-normal text-slate-500">({g.type})</span></div>
          {g.interests.map((i: any) => <div key={i.id} className="flex items-center px-4 py-2 border-b last:border-0 text-sm"><span className="flex-1">▣ {i.name}</span><span className="w-24 text-slate-600">{i.count.toLocaleString()}</span>
            <button onClick={() => openSubset({ type: 'group', id: i.id, category_id: g.category_id, name: `${g.title}: ${i.name}` })} className="text-xs text-[#007C89] font-semibold">View contacts →</button></div>)}
        </div>))}
        {!(ov?.groups || []).length && <p className="text-xs text-slate-400 text-center py-6">No groups in this audience.</p>}
      </div>)}
    </div>);
}

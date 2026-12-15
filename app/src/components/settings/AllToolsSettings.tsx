import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Loader2, KeyRound, ExternalLink, Save, Plug, Eye, EyeOff, Trash2 } from 'lucide-react';
import { apiClient } from '../../services/apiClient';

interface Field {
  env: string; label: string; kind: 'secret' | 'text' | 'select'; placeholder: string | null; help: string | null;
  options: { value: string; label: string }[] | null; source: 'settings' | 'env' | 'none'; value: string; masked: string | null;
}
interface Tool { id: string; name: string; group: string; description: string; docs: string | null; testable: boolean; connected: boolean; fields: Field[] }
type Test = { ok: boolean; message: string };

const SOURCE_LABEL: Record<Field['source'], string> = { settings: 'Saved here', env: 'From .env', none: 'Not set' };

/** Settings → Integrations → All tools: every API key in one place. Saving connects the tool at once (no .env edit, no restart). */
export const AllToolsSettings: React.FC<{ only?: string[] }> = ({ only }) => {
  const [tools, setTools] = useState<Tool[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string | null>>({});
  const [show, setShow] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, Test>>({});
  const [storedIn, setStoredIn] = useState<{ file: string; database: boolean } | null>(null);

  const load = () => apiClient<any>('/api/settings/tool-keys')
    .then(d => { setTools(d.tools || []); setStoredIn(d.stored_in || null); setError(null); })
    .catch(e => setError(e.message)).finally(() => setLoading(false));
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => tools.filter(t => !only || only.includes(t.id)), [tools, only]);
  const groups = useMemo(() => Array.from(new Set(shown.map(t => t.group))), [shown]);

  const set = (env: string, v: string | null) => setEdits(e => ({ ...e, [env]: v }));
  const dirty = (t: Tool) => t.fields.some(f => f.env in edits);

  const save = async (t: Tool) => {
    const values: Record<string, string | null> = {};
    for (const f of t.fields) if (f.env in edits) values[f.env] = edits[f.env];
    setSaving(t.id);
    try {
      const d = await apiClient<any>('/api/settings/tool-keys', { method: 'PUT', body: JSON.stringify({ values }) });
      setTools(d.tools || []);
      setEdits(e => { const n = { ...e }; for (const f of t.fields) delete n[f.env]; return n; });
      setTests(x => ({ ...x, ...(d.tests || {}), ...(!d.tests?.[t.id] ? { [t.id]: { ok: true, message: d.changed?.length ? 'Saved and applied' : 'No changes' } } : {}) }));
    } catch (e: any) { setTests(x => ({ ...x, [t.id]: { ok: false, message: e.message } })); }
    finally { setSaving(null); }
  };
  const test = async (t: Tool) => {
    setTesting(t.id);
    try { const r = await apiClient<Test>(`/api/settings/tool-keys/test/${t.id}`, { method: 'POST' }); setTests(x => ({ ...x, [t.id]: r })); }
    catch (e: any) { setTests(x => ({ ...x, [t.id]: { ok: false, message: e.message } })); }
    finally { setTesting(null); }
  };

  if (loading) return <div className="flex items-center gap-2 text-xs text-[#5E5870]"><Loader2 className="w-4 h-4 animate-spin" /> Loading tools…</div>;
  if (error) return <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">{error}</div>;

  return (
    <div className="space-y-6">
      {!only && (
        <div className="p-3 rounded-xl bg-[#FAF8FC] border border-[#ECE4F3] text-xs text-[#5E5870] flex gap-2">
          <KeyRound className="w-4 h-4 text-[#530093] shrink-0 mt-0.5" />
          <div>
            Paste each tool's keys here and click <b>Save &amp; connect</b>. The tool connects at once: no .env file, no code change, no restart.
            A key saved here is used instead of the one in .env; remove it to go back to .env.
            {storedIn && <> Saved in <code className="text-[11px]">{storedIn.file}</code>{storedIn.database ? ' and encrypted in the database' : ''}.</>}
          </div>
        </div>
      )}
      {groups.map(g => (
        <div key={g} className="space-y-3">
          {!only && <h3 className="text-sm font-semibold text-[#1C1726]">{g}</h3>}
          {shown.filter(t => t.group === g).map(t => {
            const r = tests[t.id];
            const hasKeys = t.fields.some(f => f.kind === 'secret');
            return (
              <div key={t.id} className="rounded-xl border border-[#ECE4F3] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#1C1726]">{t.name}</span>
                      {hasKeys && (t.connected
                        ? <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">Key set</span>
                        : <span className="text-[10px] font-medium text-[#5E5870] bg-[#F4F1F8] border border-[#ECE4F3] rounded px-1.5 py-0.5">Not connected</span>)}
                    </div>
                    <p className="text-[11px] text-[#5E5870]">{t.description}</p>
                  </div>
                  {t.docs && <a href={t.docs} target="_blank" rel="noreferrer" className="text-[11px] text-[#530093] inline-flex items-center gap-1 whitespace-nowrap">Get key <ExternalLink className="w-3 h-3" /></a>}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {t.fields.map(f => {
                    const edited = f.env in edits; const v = edited ? (edits[f.env] ?? '') : f.value;
                    return (
                      <div key={f.env}>
                        <label className="flex items-center justify-between text-[11px] font-medium text-[#5E5870] mb-1">
                          <span>{f.label} <code className="text-[10px] text-[#9A93A8]">{f.env}</code></span>
                          <span className={f.source === 'settings' ? 'text-[#530093]' : f.source === 'env' ? 'text-emerald-700' : 'text-[#9A93A8]'}>{edited ? 'Changed' : SOURCE_LABEL[f.source]}</span>
                        </label>
                        {f.kind === 'select' ? (
                          <select value={v} onChange={e => set(f.env, e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none">
                            {(f.options || []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                        ) : (
                          <div className="flex items-center gap-1">
                            <input
                              type={f.kind === 'secret' && !show[f.env] ? 'password' : 'text'} autoComplete="off" spellCheck={false}
                              value={v} onChange={e => set(f.env, e.target.value)}
                              placeholder={f.kind === 'secret' && f.masked && !edited ? `${f.masked} (leave empty to keep)` : (f.placeholder || '')}
                              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#ECE4F3] bg-white text-[#1C1726] focus:border-[#530093] focus:outline-none"
                            />
                            {f.kind === 'secret' && (
                              <button type="button" title={show[f.env] ? 'Hide' : 'Show'} onClick={() => setShow(s => ({ ...s, [f.env]: !s[f.env] }))} className="p-2 text-[#5E5870] hover:text-[#1C1726]">
                                {show[f.env] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            )}
                            {f.source === 'settings' && (
                              <button type="button" title="Remove the saved value (use .env again)" onClick={() => set(f.env, null)} className="p-2 text-[#5E5870] hover:text-red-600">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                        {f.help && <p className="text-[10px] text-[#9A93A8] mt-1">{f.help}</p>}
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" disabled={!dirty(t) || saving === t.id} onClick={() => save(t)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#530093] hover:bg-[#3A0068] disabled:opacity-40 rounded-lg">
                    {saving === t.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save &amp; connect
                  </button>
                  {t.testable && (
                    <button type="button" disabled={testing === t.id} onClick={() => test(t)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#530093] border border-[#ECE4F3] hover:bg-[#FAF8FC] rounded-lg">
                      {testing === t.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plug className="w-3.5 h-3.5" />} Test connection
                    </button>
                  )}
                  {r && (
                    <span className={`inline-flex items-center gap-1 text-[11px] ${r.ok ? 'text-emerald-700' : 'text-red-600'}`}>
                      {r.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />} {r.message}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};

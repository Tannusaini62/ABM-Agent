import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

declare const __APP_VERSION__: string;

/** Shows a bar when the app was updated after this page was opened, with one button to load the new version. */
export function NewVersionBanner() {
  const [latest, setLatest] = useState<string | null>(null);
  const mine = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'unknown';
  useEffect(() => {
    let stop = false;
    const check = async () => {
      try {
        const r = await fetch('/api/version', { cache: 'no-store' }); if (!r.ok) return;
        const { version } = await r.json();
        if (!stop && version && version !== 'unknown' && mine !== 'unknown' && version !== mine) setLatest(version);
      } catch { /* server restarting: try again later */ }
    };
    check();
    const t = setInterval(check, 30_000);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => { stop = true; clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [mine]);
  if (!latest) return null;
  return (
    <div className="sticky top-0 z-50 flex items-center justify-center gap-3 bg-[#F5C242] px-4 py-2 text-sm text-[#1C1726]">
      <span>A new version of the app is ready ({latest}). You are looking at {mine}.</span>
      <button onClick={() => window.location.reload()} className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C1726] px-3 py-1 text-xs font-semibold text-white">
        <RefreshCw className="h-3.5 w-3.5" /> Load new version
      </button>
    </div>
  );
}

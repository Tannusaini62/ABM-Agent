// Images inside the email itself (inline "cid:" attachments) instead of links to this app.
// Why: the app often runs on a private address (Codespaces, localhost, a company network). Mail apps cannot
// open that address, so the mFilterIt logo and the banner were missing. Outlook desktop also blocks linked
// pictures until the reader clicks "Download pictures"; inline pictures show at once.
// The tracking pixel stays a link (it has to reach the app to count an open).

export type ImageRef = { kind: 'logo'; variant: 'colour' | 'white' } | { kind: 'asset'; id: string } | { kind: 'designer_banner' } | { kind: 'draft_banner'; id: string };
export interface InlineImage { cid: string; name: string; mime: string; data: Buffer }
export interface GraphAttachment { '@odata.type': string; name: string; contentType: string; contentBytes: string; contentId: string; isInline: true }

const SRC = /src="(https?:\/\/[^"]+?)"/g;
/** What app image a URL points at, or null for anything else (pure, tested). */
export function imageRefOf(url: string): ImageRef | null {
  let u: URL; try { u = new URL(url); } catch { return null; }
  const p = u.pathname;
  let m = p.match(/^\/brand\/mfilterit-logo(-white)?\.png$/); if (m) return { kind: 'logo', variant: m[1] ? 'white' : 'colour' };
  m = p.match(/^\/api\/email-assets\/(ast_[a-z0-9_]+)\/raw$/i); if (m) return { kind: 'asset', id: m[1] };
  if (p === '/api/email-assets/banner') return { kind: 'designer_banner' };
  m = p.match(/^\/api\/email-banner\/([^/]+)\.png$/); if (m) return { kind: 'draft_banner', id: decodeURIComponent(m[1]) };
  return null;
}
const keyOf = (r: ImageRef) => r.kind === 'logo' ? `logo-${r.variant}` : r.kind === 'asset' ? r.id : r.kind === 'draft_banner' ? `banner-${r.id}` : 'designer-banner';

/** Replaces app image links with cid: pictures. `load` returns the bytes or null (then the link is kept).
 *  Max 2.5 MB of pictures in one email (Microsoft Graph takes up to 3 MB in one request). */
export async function inlineImages(html: string, load: (r: ImageRef) => Promise<{ mime: string; data: Buffer } | null>, maxBytes = 2_500_000): Promise<{ html: string; images: InlineImage[] }> {
  const urls = Array.from(new Set(Array.from(String(html || '').matchAll(SRC)).map(m => m[1])));
  const byKey = new Map<string, InlineImage | null>(); const cidOf = new Map<string, string>(); let total = 0;
  for (const url of urls) {
    const ref = imageRefOf(url.replace(/&amp;/g, '&')); if (!ref) continue;
    const key = keyOf(ref);
    if (!byKey.has(key)) {
      let img: InlineImage | null = null;
      try {
        const got = await load(ref);
        if (got?.data?.length && total + got.data.length <= maxBytes) {
          const ext = (got.mime.split('/')[1] || 'png').replace('jpeg', 'jpg');
          img = { cid: `${key.replace(/[^a-z0-9_-]/gi, '')}@mfilterit`, name: `${key}.${ext}`, mime: got.mime, data: got.data }; total += got.data.length;
        }
      } catch { img = null; }
      byKey.set(key, img);
    }
    const img = byKey.get(key); if (img) cidOf.set(url, img.cid);
  }
  const out = String(html || '').replace(SRC, (all, url) => cidOf.has(url) ? `src="cid:${cidOf.get(url)}"` : all);
  return { html: out, images: Array.from(byKey.values()).filter(Boolean) as InlineImage[] };
}

/** Microsoft Graph attachments for the inline pictures. */
export const graphAttachments = (images: InlineImage[]): GraphAttachment[] => images.map(i => ({
  '@odata.type': '#microsoft.graph.fileAttachment', name: i.name, contentType: i.mime, contentBytes: i.data.toString('base64'), contentId: i.cid, isInline: true,
}));

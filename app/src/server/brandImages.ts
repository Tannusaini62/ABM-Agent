// Brand image generator (mFilterIt creative guidelines).
// Images are drawn from fixed brand templates, so every image follows the guidelines:
//   colours  #530093 medium purple → #A21094 reddish magenta gradient, #FFCC29 orange-yellow, #201E1E solid black, light grey
//   type     headline in a Proxima-Nova-like geometric sans (Montserrat, free licence), body text lighter
//   logo     white logo on the gradient, colour logo on white
//   patterns hexagon grid, dot grid, vertical gradient bars, rounded hexagon, gradient bar
// An optional picture (uploaded, or made by Gemini from a prompt) is placed inside the brand hexagon.
// Output: PNG (mail apps do not show SVG).
import fs from 'fs';
import path from 'path';

export const BRAND = { purple: '#530093', magenta: '#A21094', yellow: '#FFCC29', black: '#201E1E', grey: '#E6E7E8', text: '#3D3850' };
export const FORMATS: Record<string, { w: number; h: number; label: string }> = {
  email_banner: { w: 1200, h: 400, label: 'Email banner (1200 × 400)' },
  social: { w: 1200, h: 628, label: 'LinkedIn / social post (1200 × 628)' },
  square: { w: 1080, h: 1080, label: 'Square post (1080 × 1080)' },
};
export const STYLES: Record<string, string> = {
  gradient: 'Purple gradient, white logo, hexagon pattern',
  light: 'White background, colour logo, gradient bars and dots',
  split: 'Gradient text panel with a picture in the brand hexagon',
};

export interface BrandImageInput {
  format: string; style: string; headline: string; subtitle?: string; cta?: string;
  picture?: { mime: string; base64: string } | null;
}

const esc = (s: any) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Splits text into lines that fit `maxW` px at `size` px (Montserrat widths, estimated). Pure (tested). */
export function wrapText(text: string, size: number, maxW: number, maxLines: number, bold = true): string[] {
  const avg = size * (bold ? 0.62 : 0.55);
  const words = String(text || '').trim().split(/\s+/).filter(Boolean); const lines: string[] = []; let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length * avg <= maxW || !cur) cur = next; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { const kept = lines.slice(0, maxLines); kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, '') + '…'; return kept; }
  return lines;
}
/** Rounded hexagon path (the brand shape) centred at cx,cy. */
export function hexPath(cx: number, cy: number, r: number): string {
  const pts = Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 180 * (60 * i); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  return 'M' + pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' L') + ' Z';
}
const hexGrid = (w: number, h: number, r: number, stroke: string, opacity: number) => {
  const out: string[] = []; const dx = r * 1.5, dy = r * Math.sqrt(3);
  for (let col = 0, x = 0; x < w + r; col++, x += dx) for (let y = (col % 2) * dy / 2; y < h + r; y += dy) out.push(`<path d="${hexPath(x, y, r)}"/>`);
  return `<g fill="none" stroke="${stroke}" stroke-width="1.4" opacity="${opacity}">${out.join('')}</g>`;
};
const dots = (x: number, y: number, cols: number, rows: number, gap: number, fill: string, r = 3.2) =>
  `<g fill="${fill}">${Array.from({ length: cols * rows }, (_, i) => `<circle cx="${x + (i % cols) * gap}" cy="${y + Math.floor(i / cols) * gap}" r="${r}"/>`).join('')}</g>`;
const bars = (x: number, y: number, h: number, n = 5, w = 16, gap = 22) =>
  Array.from({ length: n }, (_, i) => `<rect x="${x + i * gap}" y="${y}" width="${w}" height="${h}" fill="url(#barG)"/>`).join('');

const logoData = (() => { const cache: Record<string, string> = {}; return (kind: 'white' | 'colour') => {
  if (cache[kind]) return cache[kind];
  const f = path.join(process.cwd(), 'public', 'brand', kind === 'white' ? 'mfilterit-logo-white.png' : 'mfilterit-logo.png');
  cache[kind] = 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'); return cache[kind];
}; })();

/** Builds the SVG for one brand image. Pure apart from reading the logo file. */
export function brandSvg(inp: BrandImageInput): string {
  const fm = FORMATS[inp.format] || FORMATS.email_banner; const { w, h } = fm;
  const style = STYLES[inp.style] ? inp.style : 'gradient';
  const pad = Math.round(Math.min(w, h) * (h <= 420 ? 0.12 : 0.08));
  const pic = inp.picture?.base64 ? `data:${inp.picture.mime};base64,${inp.picture.base64}` : '';
  const onDark = style !== 'light';
  // Text block area
  const picW = style === 'split' || pic ? Math.round(w * (w / h > 2 ? 0.34 : 0.42)) : 0;
  const textW = w - pad * 2 - (picW ? picW + pad * 0.5 : 0);
  const hSize = Math.round(h <= 420 ? 46 : w === h ? 72 : 58);
  const sSize = Math.round(hSize * 0.46);
  const hl = wrapText(inp.headline, hSize, textW, h <= 420 ? 2 : 3);
  const sl = inp.subtitle ? wrapText(inp.subtitle, sSize, textW, 2, false) : [];
  const logoH = Math.round(h <= 420 ? 30 : 40); const logoW = logoH * 6;
  const logoY = pad * 0.75;
  let y = logoY + logoH + (h <= 420 ? 34 : 70) + hSize * 0.8;
  const tColor = onDark ? '#FFFFFF' : BRAND.black; const sColor = onDark ? 'rgba(255,255,255,0.85)' : BRAND.text;
  const head = hl.map((l, i) => `<text x="${pad}" y="${(y + i * hSize * 1.15).toFixed(0)}" font-family="Montserrat" font-weight="800" font-size="${hSize}" fill="${tColor}">${esc(l)}</text>`).join('');
  y += hl.length * hSize * 1.15 + (sl.length ? sSize * 0.4 : 0);
  const sub = sl.map((l, i) => `<text x="${pad}" y="${(y + i * sSize * 1.35).toFixed(0)}" font-family="Montserrat" font-weight="400" font-size="${sSize}" fill="${sColor}">${esc(l)}</text>`).join('');
  y += sl.length * sSize * 1.35 + (h <= 420 ? 10 : 30);
  let cta = '';
  if (inp.cta && y + sSize * 2.2 < h - pad * 0.3) {
    const cw = Math.min(textW, inp.cta.length * sSize * 0.62 + sSize * 2.2), ch = sSize * 2.1;
    cta = `<rect x="${pad}" y="${y.toFixed(0)}" width="${cw.toFixed(0)}" height="${ch.toFixed(0)}" rx="${(ch / 2).toFixed(0)}" fill="${onDark ? BRAND.yellow : 'url(#brandG)'}"/>` +
      `<text x="${(pad + cw / 2).toFixed(0)}" y="${(y + ch / 2 + sSize * 0.36).toFixed(0)}" text-anchor="middle" font-family="Montserrat" font-weight="700" font-size="${sSize}" fill="${onDark ? BRAND.black : '#FFFFFF'}">${esc(inp.cta)}</text>`;
  }
  const defs = `<defs>
<linearGradient id="brandG" x1="0" y1="0" x2="1" y2="0.35"><stop offset="0" stop-color="${BRAND.purple}"/><stop offset="0.55" stop-color="${BRAND.purple}"/><stop offset="1" stop-color="${BRAND.magenta}"/></linearGradient>
<linearGradient id="barG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BRAND.magenta}"/><stop offset="0.5" stop-color="${BRAND.purple}"/><stop offset="1" stop-color="${BRAND.purple}"/></linearGradient>
<clipPath id="hexClip"><path d="${hexPath(w - pad - picW / 2, h / 2, Math.min(picW / 2, h * 0.84 / Math.sqrt(3)))}"/></clipPath></defs>`;
  const cx = w - pad - picW / 2, cy = h / 2, r = Math.min(picW / 2, h * 0.84 / Math.sqrt(3));
  const picture = picW ? (pic
    ? `<path d="${hexPath(cx, cy, r + 8)}" fill="${onDark ? 'rgba(255,255,255,0.18)' : BRAND.grey}"/><image href="${pic}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#hexClip)"/>`
    : `<path d="${hexPath(cx, cy, r)}" fill="none" stroke="${onDark ? '#FFFFFF' : BRAND.purple}" stroke-width="${Math.max(6, r * 0.06).toFixed(0)}" opacity="0.9"/><path d="${hexPath(cx, cy, r * 0.62)}" fill="${onDark ? 'rgba(255,255,255,0.16)' : 'url(#brandG)'}"/>`) : '';
  let bg = '';
  if (style === 'gradient') bg = `<rect width="${w}" height="${h}" fill="url(#brandG)"/>${hexGrid(w, h, Math.round(h / 9), '#FFFFFF', 0.08)}${dots(w - pad - 7 * 26, h - pad * 0.9 - 2 * 26, 7, 3, 26, 'rgba(255,255,255,0.35)')}`;
  else if (style === 'light') bg = `<rect width="${w}" height="${h}" fill="#FFFFFF"/><rect x="0" y="${h - 10}" width="${w}" height="10" fill="url(#brandG)"/>${dots(w - pad - 6 * 24, pad * 0.75, 6, 4, 24, BRAND.purple)}${picW ? '' : bars(w - pad - 5 * 22, h - pad - h * 0.32, h * 0.32)}`;
  else bg = `<rect width="${w}" height="${h}" fill="${BRAND.grey}"/><path d="M0,0 H${(w - picW - pad * 1.2).toFixed(0)} L${(w - picW - pad * 0.4).toFixed(0)},${h} H0 Z" fill="url(#brandG)"/>${hexGrid(w - picW - pad, h, Math.round(h / 9), '#FFFFFF', 0.07)}${dots(w - pad - 5 * 24, h - pad * 0.6, 5, 1, 24, BRAND.purple)}`;
  const logo = `<image href="${logoData(onDark ? 'white' : 'colour')}" x="${pad}" y="${logoY.toFixed(0)}" width="${logoW}" height="${logoH}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${bg}${picture}${logo}${head}${sub}${cta}</svg>`;
}

let resvgMod: any = null;
/** Renders the brand image to PNG. */
export async function renderBrandPng(inp: BrandImageInput): Promise<Buffer> {
  if (!resvgMod) resvgMod = await import('@resvg/resvg-js');
  const dir = path.join(process.cwd(), 'assets', 'fonts');
  const fontFiles = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.ttf')).map(f => path.join(dir, f)) : [];
  const r = new resvgMod.Resvg(brandSvg(inp), { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Montserrat' }, fitTo: { mode: 'original' } });
  return Buffer.from(r.render().asPng());
}

/** Optional picture from Gemini (no text in it: the brand template adds the words and logo). */
export async function aiPicture(client: any, prompt: string): Promise<{ mime: string; base64: string; model: string }> {
  const models = [process.env.GEMINI_IMAGE_MODEL, 'gemini-3.1-flash-image-preview', 'gemini-2.5-flash-image'].filter(Boolean) as string[];
  const full = `${prompt}\n\nStyle: clean, modern B2B technology illustration. Colours: deep purple #530093, magenta #A21094, small touches of yellow #FFCC29, white. No text, no letters, no logos, no watermarks.`;
  const errs: string[] = [];
  for (const model of Array.from(new Set(models))) {
    try {
      const r: any = await client.models.generateContent({ model, contents: full, config: { responseModalities: ['IMAGE', 'TEXT'] } });
      const part = (r?.candidates?.[0]?.content?.parts || []).find((p: any) => p?.inlineData?.data);
      if (part) return { mime: part.inlineData.mimeType || 'image/png', base64: part.inlineData.data, model };
      errs.push(`${model}: no image returned`);
    } catch (e: any) { errs.push(`${model}: ${String(e?.message || e).slice(0, 120)}`); }
  }
  throw Object.assign(new Error(`Could not make a picture with Gemini (${errs.join('; ')}).`), { code: 502 });
}

// ---------------------------------------------------------------------------------------------
// Email banner, made automatically for every email: 600 × 200 px (the size mail apps show).
// Brand gradient (#530093 → #A21094), the email's title in white Montserrat, a yellow (#FFCC29) accent,
// a small line-art vector on the right that fits the product, and the white mFilterIt logo.
export const EMAIL_BANNER = { w: 600, h: 200 };
export type BannerIcon = 'shield' | 'search' | 'cart' | 'bank' | 'phone' | 'chart' | 'tag' | 'megaphone';
/** Picks the small vector for a product (pure, tested). */
export function bannerIconFor(product: string): BannerIcon {
  const p = String(product || '').toLowerCase();
  if (/mule|merchant|bank|scam|transaction|payment|kyc|onboarding/.test(p)) return 'bank';
  if (/mobile|app\b|app |install|carrier|dcb/.test(p)) return 'phone';
  if (/commerce|ecommerce|retail|shelf|marketplace/.test(p)) return 'cart';
  if (/counterfeit|brand protection|impersonat|trademark/.test(p)) return 'tag';
  if (/brand safety|placement|monitor|mpulse/.test(p)) return 'search';
  if (/branding|campaign validation|awareness/.test(p)) return 'megaphone';
  if (/google|meta|pmax|performance|affiliate|web traffic|full funnel|click/.test(p)) return 'chart';
  return 'shield';
}
/** Line-art icons drawn in a 100 × 100 box (white strokes, one yellow detail). */
function iconSvg(kind: BannerIcon): string {
  const s = `fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"`;
  const y = `fill="none" stroke="${BRAND.yellow}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"`;
  switch (kind) {
    case 'bank': return `<path ${s} d="M12 38 L50 16 L88 38 Z"/><path ${s} d="M22 46 V74 M40 46 V74 M60 46 V74 M78 46 V74 M12 84 H88"/><circle cx="50" cy="31" r="4" fill="${BRAND.yellow}"/>`;
    case 'phone': return `<rect ${s} x="30" y="10" width="40" height="80" rx="8"/><path ${s} d="M44 80 H56"/><path ${y} d="M40 46 L48 54 L62 38"/>`;
    case 'cart': return `<path ${s} d="M8 18 H22 L32 64 H78 L88 32 H28"/><circle cx="38" cy="80" r="6" ${s}/><circle cx="72" cy="80" r="6" ${s}/><path ${y} d="M46 46 L53 53 L66 40"/>`;
    case 'tag': return `<path ${s} d="M48 12 H86 V50 L50 86 L12 48 Z"/><circle cx="70" cy="28" r="6" ${y}/><path ${s} d="M36 50 L50 64"/>`;
    case 'search': return `<circle ${s} cx="42" cy="42" r="26"/><path ${s} d="M62 62 L86 86"/><path ${y} d="M30 42 L39 51 L55 34"/>`;
    case 'megaphone': return `<path ${s} d="M16 40 V60 H30 L70 80 V20 L30 40 Z"/><path ${s} d="M30 60 L36 84 H46 L42 64"/><path ${y} d="M80 36 Q90 50 80 64"/>`;
    case 'chart': return `<path ${s} d="M12 86 H88"/><rect ${s} x="18" y="56" width="14" height="24"/><rect ${s} x="43" y="40" width="14" height="40"/><rect ${s} x="68" y="24" width="14" height="56"/><path ${y} d="M14 40 L40 22 L58 30 L86 10"/>`;
    default: return `<path ${s} d="M50 8 L84 22 V48 C84 70 68 84 50 92 C32 84 16 70 16 48 V22 Z"/><path ${y} d="M34 50 L46 62 L68 38"/>`;
  }
}
export interface EmailBannerInput { title: string; product?: string | null; icon?: BannerIcon }
/** SVG for the 600 × 200 email banner. Pure apart from reading the logo file. */
export function emailBannerSvg(inp: EmailBannerInput): string {
  const { w, h } = EMAIL_BANNER; const pad = 28;
  const title = String(inp.title || '').replace(/\s+/g, ' ').trim() || 'Stop fraud before it costs you';
  const lines = wrapText(title, 24, 410, 2);
  const size = lines.length > 1 ? 24 : 26;
  const top = lines.length > 1 ? 92 : 108;
  const head = lines.map((l, i) => `<text x="${pad}" y="${top + i * 31}" font-family="Montserrat" font-weight="800" font-size="${size}" fill="#FFFFFF">${esc(l)}</text>`).join('');
  const barY = top + (lines.length - 1) * 31 + 16;
  const sub = inp.product ? `<text x="${pad}" y="${barY + 26}" font-family="Montserrat" font-weight="600" font-size="12" fill="rgba(255,255,255,0.85)">${esc(wrapText(inp.product, 12, 380, 1, false)[0] || '')}</text>` : '';
  const cx = 494, cy = 112, r = 60;
  const icon = iconSvg(inp.icon || bannerIconFor(inp.product || title));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="0.4"><stop offset="0" stop-color="${BRAND.purple}"/><stop offset="0.55" stop-color="${BRAND.purple}"/><stop offset="1" stop-color="${BRAND.magenta}"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#bg)"/>${hexGrid(w, h, 24, '#FFFFFF', 0.07)}
<rect x="0" y="${h - 6}" width="${w}" height="6" fill="${BRAND.yellow}"/>
${dots(pad, 26, 5, 2, 14, 'rgba(255,255,255,0.35)', 2.2)}
<image href="${logoData('white')}" x="${w - 18 - 114}" y="16" width="114" height="19"/>
${head}<rect x="${pad}" y="${barY}" width="44" height="4" rx="2" fill="${BRAND.yellow}"/>${sub}
<path d="${hexPath(cx, cy, r)}" fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.55)" stroke-width="2"/>
<g transform="translate(${cx - 31} ${cy - 31}) scale(0.62)">${icon}</g>
</svg>`;
}
/** The 600 × 200 PNG banner for one email. */
export async function renderEmailBanner(inp: EmailBannerInput): Promise<Buffer> {
  if (!resvgMod) resvgMod = await import('@resvg/resvg-js');
  const dir = path.join(process.cwd(), 'assets', 'fonts');
  const fontFiles = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.ttf')).map(f => path.join(dir, f)) : [];
  const r = new resvgMod.Resvg(emailBannerSvg(inp), { font: { fontFiles, loadSystemFonts: false, defaultFontFamily: 'Montserrat' }, fitTo: { mode: 'original' } });
  return Buffer.from(r.render().asPng());
}

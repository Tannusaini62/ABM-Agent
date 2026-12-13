// Brand Image Studio: makes on-brand images and keeps every image in one library.
// Library = collection email_assets (MySQL), the same one Email Designer and the campaign logo/banner picker use.
// Each new image is also saved to Google Drive (folder Images/<folder>) when Drive is connected.
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import { FORMATS, STYLES, renderBrandPng, aiPicture, type BrandImageInput } from './brandImages.js';

type Store = { getCollection<T = any>(c: string): Promise<T[]>; setCollection<T = any>(c: string, items: T[]): Promise<void> };
const ASSETS = 'email_assets';
const now = () => new Date().toISOString();
const newId = () => 'ast_' + crypto.randomBytes(5).toString('hex');

export interface StudioDeps {
  upsert: (coll: string, rec: any) => Promise<any>;
  gemini: () => any | null;
  drive: { configured: () => boolean; upload: (folder: string, name: string, mime: string, data: Buffer, props?: Record<string, string>) => Promise<{ drive_file_id: string; drive_url: string }> };
}

/** Checks the form. Returns a plain-language error or null. Pure (tested). */
export function checkStudioInput(b: any): string | null {
  if (!FORMATS[b?.format]) return 'Choose a size.';
  if (!STYLES[b?.style]) return 'Choose a style.';
  const hl = String(b?.headline || '').trim();
  if (!hl) return 'Write a headline.';
  if (hl.length > 90) return 'Keep the headline under 90 characters.';
  if (String(b?.subtitle || '').length > 140) return 'Keep the line under the headline under 140 characters.';
  if (String(b?.cta || '').length > 30) return 'Keep the button text under 30 characters.';
  return null;
}

export function registerImageStudioRoutes(app: Express, store: Store, deps: StudioDeps) {
  const fail = (res: Response, e: any) => res.status(Number(e?.code) >= 400 && Number(e?.code) < 600 ? Number(e.code) : 500).json({ error: true, message: e?.message || String(e) });
  const save = async (rec: any, data: Buffer) => {
    let drive: any = {}; let note: string | null = null;
    if (deps.drive.configured()) {
      try { drive = await deps.drive.upload(`Images/${rec.folder}`, `${rec.id}_${rec.name}`, rec.mime, data, { abm_asset: rec.id }); }
      catch (e: any) { note = `Saved in the app. Google Drive did not take it (${e?.message || e}).`; }
    } else note = 'Saved in the app. Connect Google Drive (Settings → Integrations) to keep a copy there too.';
    const full = { ...rec, data_base64: data.toString('base64'), size: data.length, mailchimp_url: null, created_at: now(), ...drive };
    await deps.upsert(ASSETS, full);
    const { data_base64, ...meta } = full;
    return { asset: { ...meta, stored_in: drive.drive_file_id ? 'google_drive' : 'app', url: `/api/email-assets/${rec.id}/raw` }, note };
  };

  app.get('/api/image-studio/options', (_req: Request, res: Response) => {
    res.json({ formats: Object.entries(FORMATS).map(([id, f]) => ({ id, ...f })), styles: Object.entries(STYLES).map(([id, label]) => ({ id, label })),
      ai_pictures: !!deps.gemini(), drive: deps.drive.configured() });
  });

  // Preview (nothing saved) or create (saved to the library + Drive).
  app.post('/api/image-studio/generate', async (req: Request, res: Response) => {
    try {
      const b = req.body || {}; const bad = checkStudioInput(b); if (bad) return res.status(400).json({ error: true, message: bad });
      let picture: BrandImageInput['picture'] = null; let pictureNote: string | null = null; let aiModel: string | null = null;
      if (b.picture_asset_id) {
        const a = (await store.getCollection<any>(ASSETS)).find(x => x.id === b.picture_asset_id);
        if (!a?.data_base64) return res.status(400).json({ error: true, message: 'That picture is not in the image library.' });
        picture = { mime: a.mime, base64: a.data_base64 };
      } else if (b.picture_base64) {
        // A picture made in the preview (or uploaded from the computer) is reused as it is.
        const mime = String(b.picture_mime || 'image/png');
        if (!/^image\/(png|jpe?g|webp)$/.test(mime)) return res.status(400).json({ error: true, message: 'The picture must be PNG, JPG or WEBP.' });
        if (String(b.picture_base64).length > 8_000_000) return res.status(400).json({ error: true, message: 'The picture is too big (max about 6 MB).' });
        picture = { mime, base64: String(b.picture_base64) }; if (b.picture_from_ai) aiModel = String(b.ai_model || 'Gemini');
      } else if (String(b.ai_prompt || '').trim()) {
        const client = deps.gemini(); if (!client) return res.status(503).json({ error: true, message: 'AI pictures need GEMINI_API_KEY on the server.' });
        const p = await aiPicture(client, String(b.ai_prompt).slice(0, 600)); picture = { mime: p.mime, base64: p.base64 }; aiModel = p.model;
      }
      const input: BrandImageInput = { format: b.format, style: b.style, headline: String(b.headline).trim(), subtitle: String(b.subtitle || '').trim(), cta: String(b.cta || '').trim(), picture };
      const png = await renderBrandPng(input);
      if (b.save !== true) return res.json({ preview: 'data:image/png;base64,' + png.toString('base64'), ...(aiModel && picture && !b.picture_base64 ? { ai_picture: { base64: picture.base64, mime: picture.mime, model: aiModel } } : {}) });
      const by = (req as any).user?.email || 'admin';
      // A new AI picture is kept in the library too, so it can be reused without paying for it again.
      if (aiModel && picture) {
        const pr = await save({ id: newId(), name: 'ai-picture.png', folder: 'AI pictures', mime: picture.mime, kind: 'ai_picture', prompt: String(b.ai_prompt).slice(0, 600), model: aiModel, created_by: by }, Buffer.from(picture.base64, 'base64'));
        pictureNote = pr.note;
      }
      const slug = input.headline.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';
      const out = await save({ id: newId(), name: `${slug}.png`, folder: b.format === 'email_banner' ? 'Banners' : 'Social posts', mime: 'image/png', kind: 'generated',
        format: b.format, style: b.style, headline: input.headline, subtitle: input.subtitle || null, cta: input.cta || null, prompt: b.ai_prompt || null,
        picture_asset_id: b.picture_asset_id || null, campaign_id: b.campaign_id || null, created_by: by }, png);
      res.json({ ...out, note: out.note || pictureNote });
    } catch (e) { fail(res, e); }
  });
}

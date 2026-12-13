// Finds the presentation (deck) for a product among the files you keep in Google Drive, checks it
// live in Drive at the moment the email is written, and returns ONLY its link (nothing is uploaded
// or attached). Decks come from the Knowledge Base import of your Drive folder.
import { driveConfigured, deckInfo } from './googleDrive.js';

type Store = { getCollection<T = any>(c: string): Promise<T[]> };
export interface ProductDeck { title: string; url: string; drive_file_id: string; anyone_with_link: boolean; folder?: string; matched_by: string }

const DECK_TYPES = new Set(['pptx', 'ppt', 'pdf', 'key']);
const words = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 2 && !['the', 'and', 'for', 'with', 'mfilterit', 'detection', 'solution', 'solutions', 'prevention', 'monitoring', 'by'].includes(w));

/** Best deck for a product: product name in the file title or folder counts most, the deck's text a little. */
export async function findDeckForProduct(store: Store, product: string): Promise<ProductDeck | null> {
  if (!product) return null;
  const docs = await store.getCollection<any>('kb_documents');
  const name = String(product).toLowerCase();
  const pw = words(product);
  let best: any = null; let bestScore = 0; let why = '';
  for (const d of docs) {
    if (!d.drive_file_id || !DECK_TYPES.has(String(d.content_type || '').toLowerCase()) || d.status === 'failed') continue;
    const title = `${d.title || ''} ${d.file_name || ''}`.toLowerCase();
    const folder = String(d.folder || '').toLowerCase();
    let score = 0; let reason = '';
    if (d.solution && String(d.solution).toLowerCase() === name) { score += 10; reason = 'tagged with this product'; }
    if (title.includes(name)) { score += 8; reason ||= 'product name in the file name'; }
    if (folder.includes(name)) { score += 6; reason ||= 'product name in the folder'; }
    const hitT = pw.filter(w => title.includes(w)).length, hitF = pw.filter(w => folder.includes(w)).length;
    if (pw.length) { score += 4 * hitT / pw.length + 3 * hitF / pw.length; if (!reason && (hitT || hitF)) reason = 'product words in the file/folder name'; }
    const text = String(d.preview || '').toLowerCase();
    if (text.includes(name)) { score += 1.5; reason ||= 'product named inside the deck'; }
    if (score > bestScore) { best = d; bestScore = score; why = reason; }
  }
  // No product-specific deck → use the general mFilterIt company / capabilities deck if there is one.
  if (!best || bestScore < 2) {
    const general = docs.filter(d => d.drive_file_id && DECK_TYPES.has(String(d.content_type || '').toLowerCase()) && d.status !== 'failed')
      .find(d => /company|corporate|capabilit|overview|credential|introduc|mfilterit/i.test(`${d.title || ''} ${d.file_name || ''}`));
    if (!general) return null; best = general; why = 'general mFilterIt deck (no product-specific deck found)';
  }
  // Live check in Drive: still there? current link? can people outside the company open it?
  const live = await deckInfo(best.drive_file_id).catch(() => null);
  if (live?.trashed) return null;
  if (!live) return { title: best.title || best.file_name, url: `https://drive.google.com/file/d/${best.drive_file_id}/view?usp=sharing`, drive_file_id: best.drive_file_id, anyone_with_link: false, folder: best.folder, matched_by: why + ' (not re-checked in Drive)' };
  return { title: best.title || live.name, url: live.webViewLink, drive_file_id: best.drive_file_id, anyone_with_link: live.anyone_with_link, folder: best.folder, matched_by: why };
}

// Google Drive file storage (permanent). Uses the OAuth refresh token from the environment;
// access tokens are refreshed automatically and kept only in memory (never stored or logged).
//
// Env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, GOOGLE_DRIVE_ROOT_FOLDER_ID
// Layout inside the root folder:
//   Application Storage/
//     Knowledge Base/<folder>/   Email Assets/   Imports/   Exports/   Migration Backups/   Data Files/
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
export const APP_FOLDER = 'Application Storage';
export const SUBFOLDERS = ['Knowledge Base', 'Emails', 'Email Assets', 'Imports', 'Exports', 'Migration Backups', 'Data Files'];

// The refresh token comes from GOOGLE_REFRESH_TOKEN, or from the in-app "Connect Google Drive"
// sign-in (stored encrypted in MySQL and loaded by driveOAuth.ts).
let storedRefreshToken = '';
export const setStoredRefreshToken = (t: string) => { if (t !== storedRefreshToken) { storedRefreshToken = t; token = null; } };
const refreshToken = () => String(process.env.GOOGLE_REFRESH_TOKEN || '').trim() || storedRefreshToken;
export const driveClientConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const driveConfigured = () => driveClientConfigured() && !!refreshToken();

let token: { value: string; exp: number } | null = null;
async function accessToken(): Promise<string> {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  if (!driveConfigured()) throw new Error('Google Drive is not connected. Open Settings → Integrations and click "Connect Google Drive".');
  const r = await fetch(TOKEN_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, refresh_token: refreshToken(), grant_type: 'refresh_token' }),
  });
  const d: any = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error(`Google Drive sign-in failed: ${d.error_description || d.error || r.status}. The refresh token may be expired or revoked — reconnect Google Drive.`);
  token = { value: d.access_token, exp: Date.now() + (d.expires_in || 3600) * 1000 };
  return token.value;
}

async function api(path: string, init: RequestInit = {}, base = API): Promise<any> {
  const r = await fetch(base + path, { ...init, headers: { Authorization: `Bearer ${await accessToken()}`, ...(init.headers as any) } });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    let m = t; try { m = JSON.parse(t).error?.message || t; } catch {}
    throw new Error(`Google Drive ${r.status}: ${String(m).slice(0, 200)}`);
  }
  return r;
}

const folderCache = new Map<string, string>();
const q = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
async function findOrCreateFolder(name: string, parent: string): Promise<string> {
  const key = parent + '/' + name;
  if (folderCache.has(key)) return folderCache.get(key)!;
  const query = `name='${q(name)}' and '${parent}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const found: any = await (await api(`/files?q=${encodeURIComponent(query)}&fields=files(id)&supportsAllDrives=true&includeItemsFromAllDrives=true`)).json();
  let id = found.files?.[0]?.id;
  if (!id) {
    const made: any = await (await api('/files?fields=id&supportsAllDrives=true', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: [parent] }) })).json();
    id = made.id;
  }
  folderCache.set(key, id);
  return id;
}

/** Folder id for a path like "Knowledge Base/DAG" inside Application Storage (created if missing). */
export async function folderFor(subpath: string): Promise<string> {
  let id = await findOrCreateFolder(APP_FOLDER, String(process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID || '').trim() || 'root');
  for (const part of subpath.split('/').map(s => s.trim()).filter(Boolean)) id = await findOrCreateFolder(part, id);
  return id;
}

/** Creates Application Storage and all standard subfolders. */
export async function ensureLayout(): Promise<Record<string, string>> {
  const out: Record<string, string> = { [APP_FOLDER]: await folderFor('') };
  for (const s of SUBFOLDERS) out[s] = await folderFor(s);
  return out;
}

export interface DriveFile { drive_file_id: string; drive_url: string; size: number; mime: string; name: string }

/** Uploads bytes (multipart; files up to ~25 MB as the app allows today). */
export async function uploadFile(subpath: string, name: string, mime: string, data: Buffer, appProps: Record<string, string> = {}): Promise<DriveFile> {
  const parent = await folderFor(subpath);
  const boundary = 'abm' + Math.random().toString(36).slice(2);
  const meta = { name, parents: [parent], appProperties: appProps };
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${mime || 'application/octet-stream'}\r\n\r\n`),
    data, Buffer.from(`\r\n--${boundary}--`),
  ]);
  const f: any = await (await api('/files?uploadType=multipart&fields=id,webViewLink,size&supportsAllDrives=true', { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body }, UPLOAD)).json();
  return { drive_file_id: f.id, drive_url: f.webViewLink, size: Number(f.size || data.length), mime, name };
}

/** Replaces the content of an existing Drive file (same id and link). Optionally renames it. */
export async function updateFile(fileId: string, mime: string, data: Buffer, name?: string): Promise<DriveFile> {
  const boundary = 'abm' + Math.random().toString(36).slice(2);
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(name ? { name } : {})}\r\n--${boundary}\r\nContent-Type: ${mime || 'application/octet-stream'}\r\n\r\n`),
    data, Buffer.from(`\r\n--${boundary}--`),
  ]);
  const f: any = await (await api(`/files/${fileId}?uploadType=multipart&fields=id,webViewLink,size&supportsAllDrives=true`, { method: 'PATCH', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body }, UPLOAD)).json();
  return { drive_file_id: f.id, drive_url: f.webViewLink, size: Number(f.size || data.length), mime, name: name || '' };
}
/** Update the file if we have its id (and it still exists), otherwise create it. */
export async function saveFile(subpath: string, name: string, mime: string, data: Buffer, fileId?: string | null, appProps: Record<string, string> = {}): Promise<DriveFile> {
  if (fileId) { try { return await updateFile(fileId, mime, data, name); } catch (e: any) { if (!/404|not found|trashed/i.test(String(e?.message))) throw e; } }
  return uploadFile(subpath, name, mime, data, appProps);
}

/** Starts a resumable upload so the BROWSER can send the file straight to Google Drive
 *  (no size limit from our server). Origin makes Google allow the browser's PUT (CORS). */
export async function createUploadSession(subpath: string, name: string, mime: string, size: number, origin: string, appProps: Record<string, string> = {}): Promise<string> {
  const parent = await folderFor(subpath);
  const r = await fetch(`${UPLOAD}/files?uploadType=resumable&supportsAllDrives=true&fields=id,webViewLink,size,name`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime || 'application/octet-stream', 'X-Upload-Content-Length': String(size), Origin: origin },
    body: JSON.stringify({ name, parents: [parent], appProperties: appProps }),
  });
  const url = r.headers.get('location');
  if (!r.ok || !url) throw new Error(`Google Drive upload could not start (${r.status}): ${(await r.text().catch(() => '')).slice(0, 200)}`);
  return url;
}
export async function fileInfo(fileId: string): Promise<{ id: string; name: string; size: number; webViewLink: string; mimeType: string }> {
  const d: any = await (await api(`/files/${encodeURIComponent(fileId)}?fields=id,name,size,webViewLink,mimeType&supportsAllDrives=true`)).json();
  return { ...d, size: Number(d.size || 0) };
}

// ---- Reading files the user put in Drive themselves (needs drive.readonly) ----
export interface DriveEntry { id: string; name: string; mimeType: string; modifiedTime: string; size: number; webViewLink: string; path: string }
const GOOGLE_EXPORT: Record<string, { mime: string; ext: string }> = {
  'application/vnd.google-apps.presentation': { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', ext: 'pptx' },
  'application/vnd.google-apps.document': { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx' },
  'application/vnd.google-apps.spreadsheet': { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ext: 'xlsx' },
};
/** Every file under a folder, including subfolders (path = subfolder names). */
export async function listFolderTree(folderId: string, path = '', depth = 0, out: DriveEntry[] = []): Promise<DriveEntry[]> {
  if (depth > 8) return out;
  let pageToken = '';
  do {
    const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
    const d: any = await (await api(`/files?q=${q}&pageSize=200&fields=nextPageToken,files(id,name,mimeType,modifiedTime,size,webViewLink)&supportsAllDrives=true&includeItemsFromAllDrives=true${pageToken ? '&pageToken=' + pageToken : ''}`)).json();
    for (const f of d.files || []) {
      if (f.mimeType === 'application/vnd.google-apps.folder') await listFolderTree(f.id, path ? `${path}/${f.name}` : f.name, depth + 1, out);
      else out.push({ id: f.id, name: f.name, mimeType: f.mimeType, modifiedTime: f.modifiedTime, size: Number(f.size || 0), webViewLink: f.webViewLink, path });
    }
    pageToken = d.nextPageToken || '';
  } while (pageToken);
  return out;
}
/** Bytes of a Drive file; Google Slides/Docs/Sheets are exported as PPTX/DOCX/XLSX. */
export async function downloadAny(f: { id: string; mimeType: string; name: string }): Promise<{ buffer: Buffer; file_name: string }> {
  const ex = GOOGLE_EXPORT[f.mimeType];
  if (ex) {
    const r = await api(`/files/${encodeURIComponent(f.id)}/export?mimeType=${encodeURIComponent(ex.mime)}`);
    return { buffer: Buffer.from(await r.arrayBuffer()), file_name: /\.[a-z0-9]+$/i.test(f.name) ? f.name : `${f.name}.${ex.ext}` };
  }
  return { buffer: await downloadFile(f.id), file_name: f.name };
}
export const folderIdFromLink = (v: string) => (String(v || '').match(/folders\/([A-Za-z0-9_-]{10,})/) || String(v || '').match(/[?&]id=([A-Za-z0-9_-]{10,})/) || [])[1] || (/^[A-Za-z0-9_-]{15,}$/.test(String(v || '').trim()) ? String(v).trim() : '');

// ---- Product decks: searched live in your Drive when an email is made ----
const DECK_MIMES = ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.google-apps.presentation', 'application/pdf'];
export interface Deck { id: string; name: string; mimeType: string; modifiedTime: string; size: number; webViewLink: string; score: number }
/** Finds presentations/PDFs in Drive whose name or text mentions the product (best first). */
export async function findDecks(product: string, limit = 5): Promise<Deck[]> {
  const words = String(product || '').replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/).filter(w => w.length > 2);
  if (!words.length) return [];
  const esc = (w: string) => w.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const types = DECK_MIMES.map(m => `mimeType='${m}'`).join(' or ');
  const phrase = esc(words.join(' '));
  const q = `trashed=false and (${types}) and (name contains '${phrase}' or fullText contains '${phrase}' or ${words.map(w => `name contains '${esc(w)}'`).join(' or ')})`;
  const d: any = await (await api(`/files?q=${encodeURIComponent(q)}&pageSize=30&fields=files(id,name,mimeType,modifiedTime,size,webViewLink)&supportsAllDrives=true&includeItemsFromAllDrives=true`)).json();
  const lw = words.map(w => w.toLowerCase());
  return (d.files || []).map((f: any) => {
    const n = String(f.name).toLowerCase();
    const score = (n.includes(lw.join(' ')) ? 10 : 0) + lw.filter(w => n.includes(w)).length * 3 + (f.mimeType !== 'application/pdf' ? 1 : 0);
    return { id: f.id, name: f.name, mimeType: f.mimeType, modifiedTime: f.modifiedTime, size: Number(f.size || 0), webViewLink: f.webViewLink, score };
  }).sort((a: Deck, b: Deck) => b.score - a.score || b.modifiedTime.localeCompare(a.modifiedTime)).slice(0, limit);
}
/** PDF of a deck: PDFs as-is, Google Slides exported, PPTX converted via a temporary Slides copy (deleted after). */
export async function deckPdf(f: { id: string; mimeType: string; name: string }): Promise<Buffer> {
  if (f.mimeType === 'application/pdf') return downloadFile(f.id);
  let slidesId = f.id; let temp = false;
  if (f.mimeType !== 'application/vnd.google-apps.presentation') {
    const c: any = await (await api(`/files/${encodeURIComponent(f.id)}/copy?supportsAllDrives=true&fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: `_abm_pdf_${f.name}`, mimeType: 'application/vnd.google-apps.presentation' }) })).json();
    slidesId = c.id; temp = true;
  }
  try {
    const r = await api(`/files/${encodeURIComponent(slidesId)}/export?mimeType=application%2Fpdf`);
    return Buffer.from(await r.arrayBuffer());
  } finally { if (temp) await api(`/files/${encodeURIComponent(slidesId)}?supportsAllDrives=true`, { method: 'DELETE' }).catch(() => {}); }
}

/** Live state of a file in Drive, including whether anyone with the link can open it. */
export async function deckInfo(fileId: string): Promise<{ name: string; webViewLink: string; trashed: boolean; anyone_with_link: boolean }> {
  const d: any = await (await api(`/files/${encodeURIComponent(fileId)}?fields=name,webViewLink,trashed,shared,permissions(type,role)&supportsAllDrives=true`)).json();
  const anyone = Array.isArray(d.permissions) ? d.permissions.some((p: any) => p.type === 'anyone') : false;
  return { name: d.name, webViewLink: d.webViewLink, trashed: !!d.trashed, anyone_with_link: anyone };
}

export async function downloadFile(fileId: string): Promise<Buffer> {
  const r = await api(`/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`);
  return Buffer.from(await r.arrayBuffer());
}

export async function trashFile(fileId: string): Promise<void> {
  await api(`/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
}

/** Bytes of a stored record's file: inline base64 (legacy) or its Drive copy. */
export async function recordBytes(rec: any): Promise<Buffer> {
  if (rec?.data_base64) return Buffer.from(rec.data_base64, 'base64');
  if (rec?.drive_file_id) return downloadFile(rec.drive_file_id);
  throw new Error('File content is not available');
}

/** Round-trip test: upload a tiny file, read it back, move it to trash. */
export async function driveSelfTest(): Promise<{ ok: boolean; error?: string; folders?: Record<string, string> }> {
  try {
    const folders = await ensureLayout();
    const probe = Buffer.from('mFilterIt ABM storage check ' + new Date().toISOString());
    const f = await uploadFile('Data Files', '_storage_check.txt', 'text/plain', probe);
    const back = await downloadFile(f.drive_file_id);
    await trashFile(f.drive_file_id).catch(() => {});
    return back.equals(probe) ? { ok: true, folders } : { ok: false, error: 'Uploaded file read back differently' };
  } catch (e: any) { return { ok: false, error: e?.message || String(e) }; }
}

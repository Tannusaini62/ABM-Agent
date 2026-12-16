// Permanent database: your MySQL server (see mysqlStore.ts), with Google Drive for files.
// mysqlStore.ts exposes a small collection/doc API; this file keeps every app collection on top of it
// with the same interface everywhere, so all routes and modules work unchanged.
//
// Each record is stored as exact JSON (`_json`), so ids, timestamps, nested data and field order are
// preserved. Record order is kept in `_abm_meta/<collection>`.
// File bytes (`data_base64`) are moved to Google Drive and replaced by `drive_file_id`.
import crypto from 'crypto';
import { driveConfigured, uploadFile, downloadFile, saveFile as driveSaveFile } from './googleDrive.js';
import { mysqlConfigured, mysqlClient } from './mysqlStore.js';

// True when the MySQL settings are present.
export const dbConfigured = () => mysqlConfigured();

const META = '_abm_meta';
const INLINE_FILE_LIMIT = 0;            // every data_base64 goes to Drive when Drive is configured
const DOC_LIMIT = 900_000;              // bytes of JSON kept inside one record row
const CACHE_MS = 15_000;                // short cache: several server instances can run at once
// Big collections are stored "packed": many records per row (~700 KB each), so loading them takes a
// few reads instead of one read per record.
const PACKED = new Set(['kb_chunks', 'kb_documents', 'short_links', 'tiny_urls', 'li_email_events', 'apollo_profiles', 'li_email_drafts', 'prospect_lists']);
// Of those, the big content lives in Google Drive ("Application Storage/Data Files/<name>/"); the
// database keeps only a pointer row. Falls back to the database if Drive is not connected.
const IN_DRIVE = new Set(['kb_chunks', 'kb_documents', 'li_email_drafts', 'prospect_lists', 'apollo_profiles']);
const PACK_BYTES = 700_000;
const packCol = (c: string) => `${c}__packed`;

let conn: any = null;
export const __setDbForTest = (x: any) => { conn = x; };
export function db(): any {
  if (conn) return conn;
  if (!mysqlConfigured()) throw new Error(process.env.VERCEL
    ? 'The database is not connected. In Vercel → Settings → Environment Variables add MYSQL_URL (a cloud MySQL such as TiDB Cloud, mysql://user:password@host:4000/abm_agent) and SESSION_SECRET, then redeploy. The MySQL inside your Codespace cannot be reached from Vercel.'
    : 'The database is not connected. Add the MySQL settings (MYSQL_URL, or MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD and MYSQL_DATABASE).');
  conn = mysqlClient();
  return conn;
}

const docId = (rec: any, i: number) => {
  const raw = rec && (typeof rec.id === 'string' || typeof rec.id === 'number') ? String(rec.id) : '';
  if (raw && raw.length <= 700 && !raw.includes('/') && raw !== '.' && raw !== '..' && !/^__.*__$/.test(raw)) return raw;
  return '_h_' + crypto.createHash('sha1').update(raw || JSON.stringify(rec) || String(i)).digest('hex');
};

export class TableStore {
  public persistStatus: Map<string, { ok: boolean; at: string; error?: string }> = new Map();
  private cache = new Map<string, { at: number; items: any[]; ver?: string }>();
  private known = new Map<string, Map<string, string>>();   // collection -> docId -> stored JSON
  private writeQueue = new Map<string, Promise<void>>();

  /** Forces the next read of this collection to come from MySQL. */
  invalidate(collection: string) { this.cache.delete(collection); }
  isAvailable() { return true; }

  /** Moves file bytes to Drive; returns the record as it is stored (no data_base64). */
  private async offloadFiles(collection: string, rec: any): Promise<any> {
    if (!rec || typeof rec !== 'object' || typeof rec.data_base64 !== 'string' || rec.data_base64.length <= INLINE_FILE_LIMIT || !driveConfigured()) return rec;
    if (rec.drive_file_id) { const { data_base64, ...rest } = rec; return rest; } // already in Drive
    const buf = Buffer.from(rec.data_base64, 'base64');
    const folder = collection === 'email_assets' ? 'Email Assets' : 'Data Files/' + collection;
    const f = await uploadFile(folder, String(rec.name || rec.file_name || rec.id || 'file'), rec.mime || 'application/octet-stream', buf, { abm_collection: collection, abm_id: String(rec.id || '') });
    const { data_base64, ...rest } = rec;
    return { ...rest, drive_file_id: f.drive_file_id, drive_url: f.drive_url, size: rest.size || f.size };
  }

  private async loadPacked(collection: string, meta: any): Promise<any[]> {
    if (meta.drive && Array.isArray(meta.files)) {
      const parts = await Promise.all(meta.files.slice(0, Number(meta.packs || meta.files.length)).map((id: string) => downloadFile(id)));
      return parts.flatMap(b => JSON.parse(b.toString('utf-8') || '[]'));
    }
    const snap = await db().collection(packCol(collection)).get();
    const docs = snap.docs.map((d: any) => ({ id: d.id, v: d.data() })).filter((x: any) => Number(x.v.n) < Number(meta.packs || 0)).sort((a: any, b: any) => Number(a.v.n) - Number(b.v.n));
    const items: any[] = [];
    for (const d of docs) items.push(...JSON.parse(d.v._json || '[]'));
    return items;
  }
  /** Writes the whole collection as packed documents, then marks it packed (atomic switch via META). */
  private async writePacked(collection: string, items: any[]): Promise<string> {
    const fs = db(); const packs: string[] = []; let cur: string[] = []; let size = 2;
    for (const rec of items) { const j = JSON.stringify(rec); if (size + j.length > PACK_BYTES && cur.length) { packs.push('[' + cur.join(',') + ']'); cur = []; size = 2; } cur.push(j); size += j.length + 1; }
    if (cur.length) packs.push('[' + cur.join(',') + ']');
    const stamp = new Date().toISOString();
    if (IN_DRIVE.has(collection) && this.driveOk()) try {
      const prev = (await fs.collection(META).doc(collection).get()).data() || {};
      const old: string[] = Array.isArray(prev.files) ? prev.files : [];
      const files: string[] = [];
      for (let i = 0; i < packs.length; i++) {
        const f = await driveSaveFile('Data Files/' + collection, `${collection}_part${String(i + 1).padStart(3, '0')}.json`, 'application/json', Buffer.from(packs[i]), old[i] || null, { abm_collection: collection, abm_part: String(i) });
        files.push(f.drive_file_id);
      }
      await fs.collection(META).doc(collection).set({ packed: true, drive: true, files: files.concat(old.slice(files.length)), packs: packs.length, count: items.length, updated_at: stamp });
      return stamp;
    } catch (e: any) {
      // Drive not reachable (e.g. sign-in expired): save in the database instead so nothing is lost.
      console.warn(`[Drive] could not save "${collection}" (${e?.message}); saved in the database instead`);
      this.driveSaveError = String(e?.message || e).slice(0, 200);
      this.driveDownUntil = Date.now() + 15 * 60_000;
    }
    let batch = fs.batch(); let bytes = 0; let ops = 0;
    for (let i = 0; i < packs.length; i++) {
      if (ops >= 400 || bytes + packs[i].length > 8_000_000) { await batch.commit(); batch = fs.batch(); bytes = 0; ops = 0; }
      batch.set(fs.collection(packCol(collection)).doc('p' + String(i).padStart(4, '0')), { n: i, _json: packs[i], _updated: stamp }); bytes += packs[i].length; ops++;
    }
    if (ops) await batch.commit();
    await fs.collection(META).doc(collection).set({ packed: true, packs: packs.length, count: items.length, updated_at: stamp });
    return stamp;
  }

  private async load(collection: string): Promise<any[]> {
    const fs = db();
    if (PACKED.has(collection) && !mysqlConfigured()) {
      const meta = await fs.collection(META).doc(collection).get();
      if (meta.exists && meta.data()?.packed) {
        this.lastVer.set(collection, String(meta.data()?.updated_at || ''));
        const items = await this.loadPacked(collection, meta.data());
        if (IN_DRIVE.has(collection) && !meta.data()?.drive && this.driveOk() && items.length) {
          try { this.lastVer.set(collection, await this.writePacked(collection, items)); if (Date.now() >= this.driveDownUntil) console.log(`[Drive] moved "${collection}" to Google Drive`); } catch (e: any) { console.warn(`[Drive] could not move "${collection}": ${e?.message}`); }
        }
        return items;
      }
    }
    const [snap, meta] = await Promise.all([fs.collection(collection).get(), fs.collection(META).doc(collection).get()]);
    this.lastVer.set(collection, String(meta.exists ? (meta.data()?.updated_at || '') : ''));
    const byId = new Map<string, any>(); const known = new Map<string, string>();
    for (const d of snap.docs) {
      const v = d.data();
      let json: string | null = v._json ?? null;
      if (!json && v._drive_json_id) json = (await downloadFile(v._drive_json_id)).toString('utf-8');
      if (!json) continue;
      known.set(d.id, json); byId.set(d.id, { rec: JSON.parse(json), at: v._updated || '' });
    }
    const order: string[] = meta.exists ? (meta.data()?.ids || []) : [];
    const seen = new Set(order);
    // Records written by another instance after our order list: newest first, in front.
    const extra = [...byId.keys()].filter(id => !seen.has(id)).sort((a, b) => String(byId.get(b).at).localeCompare(String(byId.get(a).at)));
    const items = [...extra, ...order].filter(id => byId.has(id)).map(id => byId.get(id).rec);
    this.known.set(collection, known);
    // One-time switch to packed storage (old per-record documents are left in place, unused).
    if (PACKED.has(collection) && items.length && !mysqlConfigured()) { // MySQL: keep one row per record
      try { this.lastVer.set(collection, await this.writePacked(collection, items)); console.log(`[Database] packed "${collection}" (${items.length} records)`); }
      catch (e: any) { console.warn(`[Database] could not pack "${collection}": ${e?.message}`); }
    }
    return items;
  }

  private lastVer = new Map<string, string>();
  driveSaveError = '';
  private driveDownUntil = 0; // after a Drive failure, don't retry Drive for 15 minutes
  // With MySQL as the database, app data stays in MySQL (Drive is used only for files such as KB uploads).
  private driveOk = () => !mysqlConfigured() && driveConfigured() && Date.now() >= this.driveDownUntil;
  async getCollection<T = any>(collection: string): Promise<T[]> {
    const c = this.cache.get(collection);
    if (c && Date.now() - c.at < CACHE_MS) return c.items as T[];
    // Saves reads: check the collection's 1 "last changed" stamp; reload all records only if another
    // server instance changed it. 
    if (c) {
      try {
        const meta = await db().collection(META).doc(collection).get();
        const ver = String(meta.exists ? (meta.data()?.updated_at || '') : '');
        if (ver && ver === this.lastVer.get(collection)) { c.at = Date.now(); return c.items as T[]; }
      } catch { c.at = Date.now(); return c.items as T[]; }
    }
    try {
      const items = await this.load(collection);
      this.cache.set(collection, { at: Date.now(), items });
      return items as T[];
    } catch (e: any) {
      console.error(`[Database] could not read "${collection}": ${e?.message}`);
      if (c) return c.items as T[];
      throw new Error(`Database read failed for ${collection}: ${e?.message}`);
    }
  }

  async setCollection<T = any>(collection: string, items: T[]): Promise<void> {
    this.cache.set(collection, { at: Date.now(), items: items as any[] });
    const prev = this.writeQueue.get(collection) || Promise.resolve();
    const run = prev.then(async () => {
      const latest = this.cache.get(collection)?.items || (items as any[]);
      if (PACKED.has(collection) && !mysqlConfigured()) {
        try {
          for (let i = 0; i < latest.length; i++) {
            const rec: any = latest[i];
            if (rec && typeof rec.data_base64 === 'string' && driveConfigured()) latest[i] = { ...(await this.offloadFiles(collection, rec)), data_base64: rec.data_base64 };
          }
          const stored = latest.map((r: any) => { if (r && typeof r.data_base64 === 'string' && r.drive_file_id) { const { data_base64, ...rest } = r; return rest; } return r; });
          this.lastVer.set(collection, await this.writePacked(collection, stored));
          this.persistStatus.set(collection, { ok: true, at: new Date().toISOString() });
        } catch (e: any) {
          console.error(`[Database] FAILED to save "${collection}": ${e?.message || e}`);
          this.persistStatus.set(collection, { ok: false, at: new Date().toISOString(), error: e?.message || String(e) });
        }
        return;
      }
      try {
        const fs = db();
        if (!this.known.has(collection)) await this.load(collection).catch(() => this.known.set(collection, new Map()));
        const known = this.known.get(collection)!;
        const ids: string[] = []; const writes: { id: string; data: any }[] = []; const seen = new Set<string>();
        for (let i = 0; i < latest.length; i++) {
          let rec: any = latest[i];
          const id = docId(rec, i); if (seen.has(id)) continue; seen.add(id); ids.push(id);
          if (rec && typeof rec.data_base64 === 'string' && driveConfigured()) {
            rec = await this.offloadFiles(collection, rec);
            latest[i] = { ...rec, data_base64: (latest[i] as any).data_base64 }; // keep bytes in this instance's memory
          }
          const json = JSON.stringify(rec);
          if (known.get(id) === json) continue;
          const now = new Date().toISOString();
          if (Buffer.byteLength(json) > DOC_LIMIT && !mysqlConfigured()) { // MySQL rows have no 1 MB limit
            if (!driveConfigured()) throw new Error(`Record ${id} is larger than 1 MB and Google Drive is not configured.`);
            const f = await uploadFile('Data Files/' + collection, `${id}.json`, 'application/json', Buffer.from(json), { abm_collection: collection, abm_id: id });
            writes.push({ id, data: { _drive_json_id: f.drive_file_id, _updated: now } });
          } else writes.push({ id, data: { _json: json, _updated: now } });
          known.set(id, json);
        }
        const removed = [...known.keys()].filter(id => !seen.has(id));
        // Writes are sent in batches of up to 500 operations.
        let batch = fs.batch(); let ops = 0; let bytes = 0;
        const flush = async () => { if (ops) await batch.commit(); batch = fs.batch(); ops = 0; bytes = 0; };
        for (const w of writes) {
          const sz = (w.data._json?.length || 200);
          if (ops >= 450 || bytes + sz > 8_000_000) await flush();
          batch.set(fs.collection(collection).doc(w.id), w.data); ops++; bytes += sz;
        }
        for (const id of removed) { if (ops >= 450) await flush(); batch.delete(fs.collection(collection).doc(id)); ops++; known.delete(id); }
        await flush();
        const stamp = new Date().toISOString();
        await fs.collection(META).doc(collection).set({ ids, updated_at: stamp });
        this.lastVer.set(collection, stamp);
        this.persistStatus.set(collection, { ok: true, at: new Date().toISOString() });
      } catch (e: any) {
        const msg = e?.message || String(e);
        console.error(`[Database] FAILED to save "${collection}": ${msg}`);
        this.known.delete(collection); // re-sync on next write
        this.persistStatus.set(collection, { ok: false, at: new Date().toISOString(), error: msg });
      }
    });
    this.writeQueue.set(collection, run.catch(() => {}));
    await run;
  }

  async selfTest(): Promise<{ ok: boolean; key_type: string; error?: string }> {
    try {
      const probe = [{ id: 'probe', at: new Date().toISOString() }];
      await this.setCollection('_persistence_probe', probe);
      const st = this.persistStatus.get('_persistence_probe');
      if (!st?.ok) return { ok: false, key_type: 'mysql', error: st?.error };
      this.cache.delete('_persistence_probe'); this.known.delete('_persistence_probe');
      const back = await this.getCollection<any>('_persistence_probe');
      return back[0]?.at === probe[0].at ? { ok: true, key_type: 'mysql' } : { ok: false, key_type: 'mysql', error: 'Write succeeded but read-back returned different data' };
    } catch (e: any) { return { ok: false, key_type: 'mysql', error: e?.message }; }
  }

  async getItem<T = any>(collection: string, id: string): Promise<T | null> {
    return ((await this.getCollection<any>(collection)).find(i => i?.id === id) || null) as T | null;
  }
  async insertItem<T = any>(collection: string, item: T): Promise<T> {
    const items = [...await this.getCollection<T>(collection)];
    const idx = items.findIndex((i: any) => i?.id === (item as any)?.id);
    if (idx !== -1) items[idx] = item; else items.unshift(item);
    await this.setCollection(collection, items);
    return item;
  }
  async updateItem<T = any>(collection: string, id: string, updates: Partial<T>): Promise<T | null> {
    const items = [...await this.getCollection<T>(collection)];
    const idx = items.findIndex((i: any) => i?.id === id);
    if (idx === -1) return null;
    const updated = { ...items[idx], ...updates, updated_at: new Date().toISOString() } as T;
    items[idx] = updated;
    await this.setCollection(collection, items);
    return updated;
  }
  async deleteItem(collection: string, id: string): Promise<boolean> {
    const items = await this.getCollection(collection);
    const filtered = items.filter((i: any) => i?.id !== id);
    if (filtered.length === items.length) return false;
    await this.setCollection(collection, filtered);
    return true;
  }
}

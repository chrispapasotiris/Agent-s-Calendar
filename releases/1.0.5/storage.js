/* Persistence adapter: IndexedDB first, localStorage fallback, memory last resort.
 * The UI only talks to this module, never to a browser database directly.
 */
import { normalizeEvent, normalizeSettings, validateBackup, SCHEMA_VERSION } from './core.js';

const DB_NAME = 'orbit-calendar';
const DB_VERSION = 1;
const LS_KEY = 'orbit.calendar.v1';

export class CalendarStore extends EventTarget {
  constructor() { super(); this.db = null; this.events = []; this.settings = normalizeSettings(); this.mode = 'memory'; this._ready = this.init(); }
  async init() {
    try {
      this.db = await new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains('events')) db.createObjectStore('events', { keyPath: 'id' }); if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' }); };
        req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); req.onblocked = () => reject(new Error('database blocked'));
      });
      this.mode = 'indexeddb';
      this.events = await this._all('events');
      const meta = await this._get('meta', 'settings'); this.settings = normalizeSettings(meta?.value);
      if (!this.events.length && !meta) { const fallback = this._readLS(); if (fallback) { this.events = fallback.events; this.settings = fallback.settings; await this.replaceAll(this.events, this.settings); } }
    } catch {
      const fallback = this._readLS(); this.events = fallback?.events || []; this.settings = fallback?.settings || normalizeSettings();
      this.mode = this._lsAvailable() ? 'localstorage' : 'memory';
    }
    this.events = this.events.filter(e => !e.deleted).map(e => { try { return normalizeEvent(e); } catch { return null; } }).filter(Boolean);
    return this;
  }
  ready() { return this._ready; }
  _lsAvailable() { try { localStorage.setItem('__orbit_test', '1'); localStorage.removeItem('__orbit_test'); return true; } catch { return false; } }
  _readLS() { try { const raw = localStorage.getItem(LS_KEY); return raw ? validateBackup(JSON.parse(raw)) : null; } catch { return null; } }
  _tx(store, mode, fn) { return new Promise((resolve, reject) => { const tx = this.db.transaction(store, mode); const req = fn(tx.objectStore(store)); tx.oncomplete = () => resolve(req?.result); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('aborted')); }); }
  _all(store) { return this._tx(store, 'readonly', s => s.getAll()); }
  _get(store, key) { return this._tx(store, 'readonly', s => s.get(key)); }
  _mirror() { if (this.mode !== 'indexeddb') { try { localStorage.setItem(LS_KEY, JSON.stringify(this.snapshot())); } catch { /* quota/private mode: keep in-memory */ } } }
  _emit() { this._mirror(); this.dispatchEvent(new Event('change')); }
  async saveEvent(raw) {
    const event = normalizeEvent(raw);
    if (this.db) await this._tx('events', 'readwrite', s => s.put(event));
    const i = this.events.findIndex(e => e.id === event.id); if (i >= 0) this.events[i] = event; else this.events.push(event);
    this._emit(); return event;
  }
  async deleteEvent(id) {
    if (this.db) await this._tx('events', 'readwrite', s => s.delete(id));
    this.events = this.events.filter(e => e.id !== id); this._emit();
  }
  async saveSettings(patch) {
    this.settings = normalizeSettings({ ...this.settings, ...patch });
    if (this.db) await this._tx('meta', 'readwrite', s => s.put({ key: 'settings', value: this.settings }));
    this._emit(); return this.settings;
  }
  async replaceAll(events, settings = this.settings) {
    const clean = validateBackup({ schemaVersion: SCHEMA_VERSION, events, settings });
    if (this.db) { await this._tx('events', 'readwrite', s => s.clear()); for (const e of clean.events) await this._tx('events', 'readwrite', s => s.put(e)); await this._tx('meta', 'readwrite', s => s.put({ key: 'settings', value: clean.settings })); }
    this.events = clean.events; this.settings = clean.settings; this._emit();
  }
  async mergeEvents(events) {
    const clean = events.map(normalizeEvent); let added = 0, updated = 0;
    for (const e of clean) { const exists = this.events.some(x => x.id === e.id); exists ? updated++ : added++; await this.saveEvent(e); }
    return { added, updated };
  }
  snapshot() { return { app: 'Orbit Calendar', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), events: this.events, settings: this.settings }; }
  getEvent(id) { return this.events.find(e => e.id === id) || null; }
}

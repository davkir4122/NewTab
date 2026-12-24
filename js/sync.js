// Backup and sync (Pro): your apps, modes, widgets and settings follow you to Chrome on your other
// computers through chrome.storage.sync (Chrome's own sync; no server of ours).
//
// chrome.storage.sync is small: about 100 KB in total and 8 KB per item, with a limit on how often
// it can be written. So only the light parts go there, split into 6 KB pieces:
//   settings, each mode's name / apps (no icon images) / built-in wallpaper choice / widgets,
//   and the Focus preferences.
// Wallpaper photos, app icons, notes and other large data stay on this computer (and in your
// backup file). When everything doesn't fit, widgets are left out first, then apps.
import * as store from './store.js';
import { note } from './quiet-errors.js';

const SYNC = globalThis.chrome?.storage?.sync;
const META = 'rt:sync:meta';
const PART = 'rt:sync:p';
const PART_SIZE = 6000;           // characters per piece (each item may hold 8 KB)
const MAX_TOTAL = 90 * 1024;      // stay under the 100 KB total
const MAX_PARTS = 15;
const DEVICE = 'sync:device';
const LAST = 'sync:last';         // { at, hash, pulledAt } on this computer
const BUILTIN_WALLS = new Set(['builtin', 'dusk', 'glen', 'mist']);
const SECRET_DATA = { agenda: ['url'] }; // a widget field that's a secret address never leaves this computer

export const SYNC_LIMIT_NOTE = 'Wallpaper photos, icons and notes stay on this computer.';

let hooks = null, device = '', timer = null, status = { text: 'Not synced yet' }, last = {};

const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

export const syncStatus = () => status;

async function isOn() {
  if (!SYNC || !hooks) return false;
  try { return !!(await hooks.enabled()); } catch { return false; }
}

/** The part of the state that syncs, as small as it can be. level 0 = everything, 1 = no widgets, 2 = settings only. */
function compact(st, focus, level = 0) {
  const out = { v: 1, settings: { ...st.settings }, modeSettings: st.modeSettings || {}, focus };
  delete out.settings.syncOn; // turning sync on or off is per computer
  out.profiles = (st.profiles || []).map((p) => {
    const q = { id: p.id, name: p.name, showSearch: p.showSearch };
    if (BUILTIN_WALLS.has(p.wallpaper)) q.wallpaper = p.wallpaper;
    if (level < 2) q.apps = (p.apps || []).map((a) => ({ id: a.id, name: a.name, url: a.url, ...(a.builtin ? { builtin: a.builtin } : {}), ...(a.icon?.kind === 'remote' ? { icon: a.icon } : {}) }));
    if (level < 1) {
      q.widgets = (p.widgets || []).map((w) => {
        const drop = SECRET_DATA[w.type];
        if (!drop) return w;
        const data = { ...w.data };
        for (const k of drop) delete data[k];
        return { ...w, data };
      });
    }
    return q;
  });
  return out;
}

async function myDevice() {
  if (device) return device;
  device = (await store.get(DEVICE))[DEVICE];
  if (!device) { device = Math.random().toString(36).slice(2, 12); await store.set({ [DEVICE]: device }); }
  return device;
}

/** Writes this computer's settings to Chrome sync now. */
async function push() {
  const st = hooks.getState();
  if (!st) return;
  const focus = (await store.get('focus:prefs'))['focus:prefs'] || null;
  let level = 0, json = '';
  for (; level <= 2; level++) {
    json = JSON.stringify(compact(st, focus, level));
    if (json.length <= MAX_TOTAL && Math.ceil(json.length / PART_SIZE) <= MAX_PARTS) break;
  }
  if (level > 2) { status = { text: 'Too much to sync, use a backup file instead', error: true }; return; }
  const h = hash(json);
  if (h === last.hash) { status = { text: `Up to date · ${ago(last.at || Date.now())}` }; return; }
  const parts = Math.ceil(json.length / PART_SIZE);
  const items = { [META]: { at: Date.now(), device: await myDevice(), parts, hash: h, level } };
  for (let i = 0; i < parts; i++) items[PART + i] = json.slice(i * PART_SIZE, (i + 1) * PART_SIZE);
  const stale = [];
  for (let i = parts; i < MAX_PARTS; i++) stale.push(PART + i);
  await SYNC.set(items);
  await SYNC.remove(stale).catch(() => {});
  last = { at: items[META].at, hash: h };
  await store.set({ [LAST]: last });
  status = { text: `Synced ${ago(last.at)}${level ? (level === 1 ? ' (without widgets)' : ' (settings only)') : ''}` };
}

async function readRemote() {
  const meta = (await SYNC.get(META))[META];
  if (!meta?.parts || meta.parts > MAX_PARTS) return null;
  const keys = Array.from({ length: meta.parts }, (_, i) => PART + i);
  const got = await SYNC.get(keys);
  const json = keys.map((k) => got[k] || '').join('');
  if (hash(json) !== meta.hash) return null; // pieces from two different writes: wait for the next one
  try { return { meta, data: JSON.parse(json), hash: meta.hash }; } catch { return null; }
}

/** Puts synced data into a local state: settings, and each mode's apps, widgets and wallpaper. */
export function mergeSynced(local, data) {
  if (!local || !data?.profiles) return local;
  const st = structuredClone(local);
  const keepOn = st.settings?.syncOn;
  st.settings = { ...st.settings, ...data.settings, syncOn: keepOn };
  if (data.modeSettings) st.modeSettings = { ...st.modeSettings, ...data.modeSettings };
  for (const rp of data.profiles) {
    let p = st.profiles.find((x) => x.id === rp.id);
    if (!p) { p = { id: rp.id, name: rp.name, apps: [], widgets: [], wallpaper: 'builtin' }; st.profiles.push(p); }
    p.name = rp.name || p.name;
    if (rp.showSearch !== undefined) p.showSearch = rp.showSearch;
    if (rp.wallpaper) p.wallpaper = rp.wallpaper;
    if (rp.apps) {
      const old = new Map((p.apps || []).map((a) => [a.id, a]));
      p.apps = rp.apps.map((a) => ({ ...(old.get(a.id) || { icon: null }), ...a }));
    }
    if (rp.widgets) {
      const old = new Map((p.widgets || []).map((w) => [w.id, w]));
      p.widgets = rp.widgets.map((w) => {
        const mine = old.get(w.id);
        const secret = SECRET_DATA[w.type] || [];
        const data = { ...w.data };
        for (const k of secret) if (mine?.data?.[k] !== undefined) data[k] = mine.data[k];
        return { ...w, data };
      });
    }
  }
  return st;
}

async function pullIfNewer({ force = false } = {}) {
  const remote = await readRemote();
  if (!remote) return false;
  if (!force && (remote.meta.device === (await myDevice()) || remote.hash === last.hash || remote.meta.at <= (last.pulledAt || 0))) return false;
  last = { ...last, hash: remote.hash, pulledAt: remote.meta.at, at: remote.meta.at };
  await store.set({ [LAST]: last });
  if (remote.data.focus) await store.set({ 'focus:prefs': remote.data.focus });
  await hooks.setState(remote.data);
  status = { text: `Synced ${ago(remote.meta.at)}` };
  return true;
}

/**
 * Start syncing. getState() → the live state; setState(data) merges synced data in;
 * enabled() → true when sync is on (and Pro). Pulls newer settings from Chrome sync first.
 */
export async function initSync(h) {
  hooks = h;
  if (!SYNC) return;
  last = (await store.get(LAST))[LAST] || {};
  if (last.at) status = { text: `Synced ${ago(last.at)}` };
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'sync' || !changes[META]) return;
    if (!(await isOn())) return;
    pullIfNewer().catch((e) => note('sync pull', e));
  });
  if (await isOn()) await pullIfNewer().catch((e) => note('sync pull', e));
}

/** Called after every local save: pushes a few seconds later (Chrome limits how often sync is written). */
export function schedulePush() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!(await isOn())) return;
    try { await push(); } catch (e) { status = { text: 'Couldn’t sync just now, will try again', error: true }; note('sync push', e); }
  }, 8000);
}

/** Sync now (the toggle being turned on). push: true sends this computer's settings. */
export async function syncNow({ push: doPush = true } = {}) {
  if (!SYNC || !hooks) return;
  try {
    const remote = await readRemote();
    // Another computer already synced: take its settings first, unless it was this one.
    if (remote && remote.meta.device !== (await myDevice()) && remote.hash !== last.hash) await pullIfNewer({ force: true });
    else if (doPush) await push();
  } catch (e) { status = { text: 'Couldn’t sync just now', error: true }; note('sync now', e); }
}

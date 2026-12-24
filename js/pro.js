// Ridgeline Tab Pro: a one-time licence bought on Gumroad unlocks the Pro features.
// The key is checked with Gumroad's public licence API (no server of ours). Once checked, it's
// trusted offline and re-checked about once a week; a refund or chargeback turns Pro off.
import * as store from './store.js';

export const PRODUCT_ID = 'FlUnWfK1itVvPL3O1ho7YA==';
export const BUY_URL = 'https://davkir.gumroad.com/l/oikmqr';
export const PRICE = '$3';
export const PRICE_LABEL = '$3 once';
const VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';

// Automated tests only: the test harness flips this in a throwaway copy of the extension.
// It is false in every build that ships, and nothing at runtime can change it.
const TEST_BYPASS = false;

export const PRO_FEATURES = [
  ['3D wallpapers', 'Your own photos, with the clock tucked behind the subject'],
  ['Focus mode', 'Pomodoro timer that blocks distracting sites during focus time'],
  ['Tab workspaces', 'Save a window of tabs by name and reopen it later'],
  ['Daily goals', 'To-dos with a daily goal and a streak'],
  ['Study sounds', 'Rain, café and lo-fi, made live with no recordings'],
  ['Wallpaper packs', 'Glen, Mist and Dusk, plus automatic day and night switching'],
  ['Backup and sync', 'Settings follow you between Chrome profiles, plus file backups'],
];

const KEY = 'pro:licence';
const WEEK = 7 * 24 * 3600 * 1000;
let cached = TEST_BYPASS ? { ok: true, key: 'TEST', email: 'test@example.com', at: Date.now() } : null;
let loaded = TEST_BYPASS;
const listeners = new Set();

export const onProChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => { try { fn(cached?.ok === true); } catch { /* ignore */ } });

async function verify(key, { count = false } = {}) {
  const body = new URLSearchParams({ product_id: PRODUCT_ID, license_key: key.trim(), increment_uses_count: String(count) });
  const r = await fetch(VERIFY_URL, { method: 'POST', body, credentials: 'omit', cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!j.success) {
    if (r.status >= 500) throw new Error('Gumroad isn’t answering right now. Try again in a minute.');
    return { ok: false, reason: j.message || 'That key wasn’t recognised.' };
  }
  const p = j.purchase || {};
  if (p.refunded || p.chargebacked || p.disputed) return { ok: false, reason: 'This purchase was refunded.' };
  if (p.subscription_ended_at || p.subscription_cancelled_at || p.subscription_failed_at) return { ok: false, reason: 'This subscription has ended.' };
  return { ok: true, email: p.email || '', uses: j.uses || 0 };
}

/** True when Pro is unlocked. Uses the saved result; re-checks in the background once a week. */
export async function isPro() {
  if (!loaded) {
    cached = (await store.get(KEY))[KEY] || null;
    loaded = true;
  }
  if (!TEST_BYPASS && cached?.ok && Date.now() - (cached.at || 0) > WEEK) recheck();
  return cached?.ok === true;
}
/** The answer right now (call isPro() once at start-up first). */
export const isProNow = () => cached?.ok === true;

async function recheck() {
  const key = cached?.key;
  if (!key) return;
  try {
    const res = await verify(key);
    cached = res.ok ? { ...cached, at: Date.now() } : { key, ok: false, reason: res.reason, at: Date.now() };
    await store.set({ [KEY]: cached });
    emit();
  } catch { /* offline: keep what we have */ }
}

/** Unlocks Pro with a licence key. Returns { ok, reason }. */
export async function activate(key) {
  if (!key || !key.trim()) return { ok: false, reason: 'Paste your licence key first.' };
  let res;
  try { res = await verify(key, { count: true }); }
  catch (e) { return { ok: false, reason: e.message || 'Couldn’t reach Gumroad. Check your connection.' }; }
  if (res.ok && res.uses > 5) res = { ok: false, reason: 'This key is already used on 5 computers.' };
  if (res.ok) {
    cached = { key: key.trim(), ok: true, email: res.email || '', at: Date.now() };
    await store.set({ [KEY]: cached });
    emit();
  }
  return res;
}

export async function deactivate() {
  cached = null;
  await store.remove(KEY);
  emit();
}

export const proEmail = () => cached?.email || '';

// Another tab unlocked (or removed) Pro: follow it.
store.onChange?.((changes) => {
  if (!changes[KEY] || TEST_BYPASS) return;
  const next = changes[KEY].newValue || null;
  if ((next?.ok === true) === (cached?.ok === true)) { cached = next; return; }
  cached = next;
  emit();
});

/** A small lock button that opens the buy page: "Unlock Pro $3". */
export function unlockButton(label = `Unlock Pro ${PRICE}`, cls = 'btn primary sm pro-unlock') {
  const a = document.createElement('a');
  a.className = cls;
  a.href = BUY_URL;
  a.target = '_blank';
  a.rel = 'noopener';
  a.innerHTML = `${LOCK_SVG}<span></span>`;
  a.querySelector('span').textContent = label;
  return a;
}
export const LOCK_SVG = '<svg class="lock-ico" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/></g></svg>';

// Pro: a one-time licence bought on Gumroad unlocks the extra wallpapers and the 3D Wallpaper Engine.
// The key is checked with Gumroad's public licence API (no server of ours). Once checked, it's
// trusted offline and re-checked about once a week; a refund or chargeback turns Pro off.
import * as store from './store.js';

// ---- Fill these in after creating the product on Gumroad ----
export const PRODUCT_ID = '';              // Gumroad → product → Content → License key → product_id
export const BUY_URL = 'https://gumroad.com/'; // the product's page, e.g. https://dave.gumroad.com/l/ridgeline-pro
export const PRICE_LABEL = '$3 once';

const KEY = 'pro:licence';
const WEEK = 7 * 24 * 3600 * 1000;
let cached = null;
const listeners = new Set();

export const onProChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => { try { fn(cached?.ok === true); } catch { /* ignore */ } });

async function verify(key, { count = false } = {}) {
  if (!PRODUCT_ID) throw new Error('Pro isn’t set up yet.');
  const body = new URLSearchParams({ product_id: PRODUCT_ID, license_key: key.trim(), increment_uses_count: String(count) });
  const r = await fetch('https://api.gumroad.com/v2/licenses/verify', { method: 'POST', body, credentials: 'omit', cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!j.success) return { ok: false, reason: j.message || 'That key wasn’t recognised.' };
  const p = j.purchase || {};
  if (p.refunded || p.chargebacked || p.disputed) return { ok: false, reason: 'This purchase was refunded.' };
  if (p.subscription_ended_at || p.subscription_cancelled_at || p.subscription_failed_at) return { ok: false, reason: 'This subscription has ended.' };
  return { ok: true, email: p.email || '', uses: j.uses || 0 };
}

/** True when Pro is unlocked. Uses the saved result; re-checks in the background once a week. */
export async function isPro() {
  if (!cached) cached = (await store.get(KEY))[KEY] || null;
  if (cached?.ok && Date.now() - (cached.at || 0) > WEEK) recheck();
  return cached?.ok === true;
}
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
  cached = { key: key.trim(), ok: res.ok, email: res.email || '', reason: res.reason || '', at: Date.now() };
  if (res.ok) await store.set({ [KEY]: cached });
  emit();
  return res;
}

export async function deactivate() {
  cached = null;
  await store.remove(KEY);
  emit();
}

export const proEmail = () => cached?.email || '';

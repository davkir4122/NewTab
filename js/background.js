// Ridgeline Tab's background service worker.
//
//  - Gmail accounts widget: reads Gmail's inbox feed here, not in the page (see below).
//  - Modes → Separate tabs: puts a mode's tabs away and brings the other mode's back.
//  - Focus (Pro): runs the Pomodoro clock and blocks the sites on your list during focus time,
//    with declarativeNetRequest rules that exist only while a focus session is running.
//  - Study sounds (Pro): an offscreen page plays them, so they keep going when you leave the tab.
//
// Nothing here talks to a server of ours. Optional access (tabs, Gmail) is checked before use.

const hasPerm = (req) => chrome.permissions.contains(req).catch(() => false);

/* ---------------- Gmail accounts ---------------- */
//
// Gmail accounts (js/google-widget.js) asks Gmail's inbox feed which email is signed in at
// /u/0, /u/1, … until a number isn't signed in. For that last number Gmail answers with an
// old-style "sign in required" (HTTP Basic auth), and when a page makes the request the browser
// pops up a Username / Password box over the new tab. Requests made here, in the background,
// never show that box: the answer just comes back as "not signed in".
// Needs the optional https://mail.google.com/* access, asked for from the widget.
const GMAIL = 'https://mail.google.com/*';

// Second safeguard: take the "sign in required" header off Gmail's feed replies to these requests,
// so there's nothing a browser could show a sign-in box for. Session rules last until the browser
// closes; added when this worker starts and again when Gmail access is granted.
const NO_SIGNIN_BOX = {
  id: 1,
  priority: 1,
  action: { type: 'modifyHeaders', responseHeaders: [{ header: 'www-authenticate', operation: 'remove' }] },
  condition: { urlFilter: '|https://mail.google.com/mail/u/*/feed/atom', resourceTypes: ['xmlhttprequest', 'other'] },
};
async function gmailRule() {
  try {
    if (!(await hasPerm({ origins: [GMAIL] }))) return;
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [1], addRules: [NO_SIGNIN_BOX] });
  } catch { /* not supported: the background request alone already avoids the box */ }
}
gmailRule();
chrome.permissions.onAdded?.addListener(gmailRule);

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

async function readGmailSlot(u) {
  if (!(await hasPerm({ origins: [GMAIL] }))) return { error: true, needsAccess: true };
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    // Don't follow a redirect to Google's sign-in page; a signed-in inbox answers on its own.
    const r = await fetch(`https://mail.google.com/mail/u/${u}/feed/atom`, { credentials: 'include', redirect: 'manual', cache: 'no-store', signal: ctrl.signal });
    if (r.type === 'opaqueredirect' || !r.ok) return null;
    const xml = await r.text();
    // <title>Gmail - Inbox for name@gmail.com</title>
    const email = ((xml.match(/<title>([^<]*)<\/title>/) || [])[1]?.match(EMAIL) || xml.match(EMAIL) || [])[0];
    return email ? { index: u, email } : null;
  } catch {
    return { error: true }; // offline, or took too long: not the same as "nobody signed in here"
  } finally {
    clearTimeout(t);
  }
}

// Only Ridgeline Tab's own pages may send messages here (there are no content scripts).
const fromUs = (sender) => sender.id === chrome.runtime.id && !sender.tab?.url?.startsWith('http');

/* ---------------- Separate tabs ---------------- */
//
// Each mode keeps its own open tabs. On a mode switch the new tab page asks this worker to save
// the window's tabs under the old mode, close them, and reopen the tabs saved under the new mode.
// Pinned tabs and the asking tab are left alone. Needs the optional "tabs" permission (to read
// tab addresses): without it nothing is closed, so no tab can be lost.
const tabsKey = (mode) => `modeTabs:${mode}`;
const isNewTab = (url = '') => url.startsWith('chrome://newtab') || url.startsWith(`chrome-extension://${chrome.runtime.id}/newtab.html`) || url.startsWith('edge://newtab');
let swapping = Promise.resolve();

async function swapModeTabs(from, to, keepId, windowId) {
  if (!(await hasPerm({ permissions: ['tabs'] }))) return { error: true, needsAccess: true };
  const tabs = await chrome.tabs.query({ windowId });
  const away = tabs.filter((t) => t.id !== keepId && !t.pinned);
  // Without an address we can't bring a tab back: never close what we couldn't save.
  if (away.some((t) => !t.url && !t.pendingUrl)) return { error: true };
  const saved = away.filter((t) => t.url && !isNewTab(t.url)).map((t) => ({ url: t.url, active: t.active }));
  const got = await chrome.storage.local.get(tabsKey(to));
  const bring = got[tabsKey(to)] || [];
  await chrome.storage.local.set({ [tabsKey(from)]: saved });
  // From a keyboard shortcut there's no new tab page to stay on: show the tab that was in
  // front when this mode was last left, or a new tab page when the mode has no tabs yet.
  const focusOne = !keepId ? Math.max(0, bring.findIndex((t) => t.active)) : -1;
  let opened = 0;
  for (const [i, t] of bring.entries()) {
    try { await chrome.tabs.create({ windowId, url: t.url, active: i === focusOne }); opened++; } catch { /* a page Chrome won't reopen */ }
  }
  if (!keepId && !opened) await chrome.tabs.create({ windowId, active: true }).catch(() => {});
  if (away.length) await chrome.tabs.remove(away.map((t) => t.id)).catch(() => {});
  return { saved: saved.length, opened };
}

/* ---------------- Mode shortcuts (Alt+1 to Alt+5, anywhere in Chrome) ---------------- */
//
// chrome.commands works on any tab, not just the new tab page. If a Ridgeline Tab page is in
// front it does the switch itself (with its animation); otherwise this worker switches the
// saved mode and, with Separate tabs on, swaps the window's tabs.
// Keep in step with SHARED_KEYS in app.js: these settings stay the same in every mode.
const MODE_SHARED_KEYS = ['dayNight', 'dayWall', 'nightWall', 'dayStart', 'nightStart', 'syncOn', 'searchEngine', 'searchApps', 'searchNewTab', 'searchRemember', 'searchAnywhere', 'searchHints', 'modesOn', 'splitModes', 'separateTabs', 'showAdvanced', 'brandfetchId', 'weatherLoc', 'builtinClockTop', 'updateCheck'];

async function switchModeByNumber(n) {
  const st = (await chrome.storage.local.get('state')).state;
  if (!st || !Array.isArray(st.profiles) || st.settings?.modesOn === false) return { skipped: true };
  const target = st.profiles[n - 1];
  if (!target) return { skipped: true };
  // A Ridgeline Tab page that has focus handles it, the same as a click on its mode switch.
  const handled = await chrome.runtime.sendMessage({ type: 'key-mode', id: target.id }).catch(() => null);
  if (handled?.handled) return { byPage: true };
  if (target.id === st.activeProfile) return { same: true };
  const from = st.activeProfile, to = target.id;
  if (st.settings.splitModes) {
    st.modeSettings = st.modeSettings || {};
    st.modeSettings[from] = { ...st.settings };
    const next = st.modeSettings[to] ? { ...st.modeSettings[to] } : { ...st.settings };
    for (const k of MODE_SHARED_KEYS) next[k] = st.settings[k];
    st.settings = next;
    st.settingsMode = to;
  }
  st.activeProfile = to;
  await chrome.storage.local.set({ state: st });
  if (st.settings.separateTabs === true) {
    const win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] }).catch(() => null);
    if (win) {
      const job = swapping.then(() => swapModeTabs(from, to, null, win.id));
      swapping = job.catch(() => {});
      return job;
    }
  }
  return { ok: true };
}

chrome.commands?.onCommand.addListener((cmd) => {
  const m = /^mode-([1-5])$/.exec(cmd || '');
  if (m) switchModeByNumber(Number(m[1])).catch(() => {});
});

/* ---------------- Focus: Pomodoro + site blocker ---------------- */
//
// focus:state  { phase: 'idle' | 'work' | 'break', endsAt, workMin, breakMin, round, block, paused, left }
// focus:prefs  { workMin, breakMin, block, sites: ['youtube.com', …] }
// While phase is 'work' and blocking is on, one dynamic rule blocks the listed sites (main pages
// only). It is removed the moment a break starts or the session stops, and checked whenever this
// worker wakes, so a rule can never outlive its session.
const FOCUS = 'focus:state', PREFS = 'focus:prefs', ALARM = 'focus-phase';
const RULE_BASE = 1000, RULE_MAX = 1050;
const DEFAULT_SITES = ['youtube.com', 'netflix.com', 'reddit.com', 'x.com', 'twitter.com', 'instagram.com', 'facebook.com', 'tiktok.com'];

const cleanSite = (s) => String(s || '').trim().toLowerCase()
  .replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '').replace(/:\d+$/, '');
const validSite = (s) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) && s.length <= 253;

async function prefs() {
  const p = (await chrome.storage.local.get(PREFS))[PREFS] || {};
  return {
    workMin: Math.min(180, Math.max(1, +p.workMin || 25)),
    breakMin: Math.min(60, Math.max(1, +p.breakMin || 5)),
    block: p.block !== false,
    sites: Array.isArray(p.sites) ? p.sites : DEFAULT_SITES,
  };
}

async function setBlocking(on, sites = []) {
  const domains = [...new Set(sites.map(cleanSite).filter(validSite))].slice(0, 500);
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existing.filter((r) => r.id >= RULE_BASE && r.id <= RULE_MAX).map((r) => r.id);
  const addRules = on && domains.length ? [{
    id: RULE_BASE,
    priority: 1,
    action: { type: 'block' },
    condition: { requestDomains: domains, resourceTypes: ['main_frame', 'sub_frame'] },
  }] : [];
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
  return addRules.length > 0;
}

async function chime(kind) {
  try {
    await playSound({ type: 'chime', kind });
    await new Promise((r) => setTimeout(r, 2500)); // let it ring, then close the page if nothing else plays
    await closeOffscreenIfQuiet();
  } catch { /* sounds are best-effort */ }
}

async function applyFocus(st) {
  const p = await prefs();
  await chrome.alarms.clear(ALARM);
  const running = st && st.phase !== 'idle' && !st.paused;
  if (running) chrome.alarms.create(ALARM, { when: Math.max(Date.now() + 1000, st.endsAt) });
  const blocking = running && st.phase === 'work' && st.block !== false; // paused: sites open again
  await setBlocking(blocking, p.sites);
  await chrome.storage.local.set({ [FOCUS]: st || { phase: 'idle' } });
  return st;
}

async function focusCommand(cmd, arg = {}) {
  const p = await prefs();
  let st = (await chrome.storage.local.get(FOCUS))[FOCUS] || { phase: 'idle' };
  const now = Date.now();
  switch (cmd) {
    case 'start': {
      const workMin = Math.min(180, Math.max(1, +arg.workMin || p.workMin));
      const breakMin = Math.min(60, Math.max(1, +arg.breakMin || p.breakMin));
      st = { phase: 'work', workMin, breakMin, round: 1, block: arg.block ?? p.block, endsAt: now + workMin * 60000, startedAt: now };
      break;
    }
    case 'pause':
      if (st.phase !== 'idle' && !st.paused) st = { ...st, paused: true, left: Math.max(0, st.endsAt - now) };
      break;
    case 'resume':
      if (st.paused) { st = { ...st, paused: false, endsAt: now + (st.left || 0) }; delete st.left; }
      break;
    case 'skip':
      if (st.phase !== 'idle') st = nextPhase(st, now);
      break;
    case 'stop':
      st = { phase: 'idle', workMin: st.workMin, breakMin: st.breakMin };
      break;
    case 'refresh':
      break; // re-apply (e.g. the block list changed)
    default:
      return st;
  }
  return applyFocus(st);
}

function nextPhase(st, now) {
  if (st.phase === 'work') return { ...st, phase: 'break', paused: false, endsAt: now + st.breakMin * 60000 };
  return { ...st, phase: 'work', paused: false, round: (st.round || 1) + 1, endsAt: now + st.workMin * 60000 };
}

chrome.alarms?.onAlarm.addListener(async (a) => {
  if (a.name !== ALARM) return;
  const st = (await chrome.storage.local.get(FOCUS))[FOCUS];
  if (!st || st.phase === 'idle' || st.paused) return applyFocus(st);
  if (Date.now() + 1500 < st.endsAt) return applyFocus(st); // woke early: wait again
  const next = nextPhase(st, Date.now());
  await applyFocus(next);
  chime(next.phase);
});

// Whenever the worker wakes: make sure the rules match the session (e.g. after a browser restart).
async function reconcile() {
  const st = (await chrome.storage.local.get(FOCUS))[FOCUS];
  if (st && st.phase !== 'idle' && !st.paused && Date.now() > st.endsAt + 60 * 60000) {
    return applyFocus({ phase: 'idle', workMin: st.workMin, breakMin: st.breakMin }); // long gone: end it
  }
  return applyFocus(st || { phase: 'idle' });
}
chrome.runtime.onStartup.addListener(reconcile);
chrome.runtime.onInstalled.addListener(reconcile);

/* ---------------- Study sounds (offscreen audio) ---------------- */

const OFFSCREEN = 'offscreen.html';
let creating = null;
async function ensureOffscreen() {
  if (!chrome.offscreen) throw new Error('no offscreen');
  const has = await chrome.offscreen.hasDocument?.();
  if (has) return;
  creating ??= chrome.offscreen.createDocument({
    url: OFFSCREEN,
    reasons: ['AUDIO_PLAYBACK'],
    justification: 'Plays the study sounds (rain, café, lo-fi) and the focus timer chime.',
  }).finally(() => { creating = null; });
  await creating;
}
async function playSound(msg) {
  await ensureOffscreen();
  return chrome.runtime.sendMessage({ ...msg, target: 'offscreen' });
}
async function closeOffscreenIfQuiet() {
  const s = (await chrome.storage.local.get('snd:state'))['snd:state'];
  const any = s && Object.values(s.tracks || {}).some((t) => t?.on);
  if (!any && (await chrome.offscreen?.hasDocument?.())) await chrome.offscreen.closeDocument().catch(() => {});
}

/* ---------------- messages ---------------- */

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.target === 'offscreen' || !fromUs(sender)) return false;
  const answer = (p) => { p.then(reply, (e) => reply({ error: true, message: String(e?.message || e) })); return true; };
  switch (msg.type) {
    case 'gmail-slot':
      return answer(readGmailSlot(Number(msg.u) | 0));
    case 'swap-mode-tabs': {
      if (!sender.tab) return false;
      const from = String(msg.from || ''), to = String(msg.to || '');
      if (!from || !to || from === to) return false;
      const job = swapping.then(() => swapModeTabs(from, to, sender.tab.id, sender.tab.windowId));
      swapping = job.catch(() => {});
      return answer(job);
    }
    case 'focus':
      return answer(focusCommand(String(msg.cmd || ''), msg.arg || {}));
    case 'sound':
      // { type: 'sound', state } — the whole mix; the offscreen page fades to it.
      return answer((async () => {
        const any = Object.values(msg.state?.tracks || {}).some((t) => t?.on);
        if (!any) {
          if (await chrome.offscreen?.hasDocument?.()) await chrome.runtime.sendMessage({ target: 'offscreen', type: 'mix', state: msg.state }).catch(() => {});
          setTimeout(closeOffscreenIfQuiet, 1500); // after the fade-out
          return { ok: true };
        }
        await playSound({ type: 'mix', state: msg.state });
        return { ok: true };
      })());
    case 'chime':
      return answer(chime(msg.kind || 'work').then(() => ({ ok: true })));
    default:
      return false;
  }
});

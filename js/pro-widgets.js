// Pro widgets: Focus (Pomodoro + site blocker), Daily goals (to-dos with a goal and a streak),
// Study sounds and Tab workspaces. Each type has `pro: true`; widgets.js shows a locked card in
// their place until Pro is unlocked.
//
// Focus and Study sounds are run by the background worker (js/background.js), so the timer, the
// blocker and the sounds keep going after you leave the new tab. Their state lives in
// chrome.storage.local and every open tab follows it.
import * as store from './store.js';
import { uiConfirm } from './ui-dialog.js';
import { ask } from './perms.js';
import { TRACKS } from './synth.js';

const uid = () => Math.random().toString(36).slice(2, 10);
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inExtension = () => !!globalThis.chrome?.runtime?.id;
const send = (msg) => (inExtension() ? chrome.runtime.sendMessage(msg).catch(() => ({ error: true })) : Promise.resolve({ error: true, preview: true }));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const FOCUS_KEY = 'focus:state';
export const FOCUS_PREFS = 'focus:prefs';
export const SOUND_KEY = 'snd:state';
export const WS_KEY = 'ws:list';
export const DEFAULT_SITES = ['youtube.com', 'netflix.com', 'reddit.com', 'x.com', 'twitter.com', 'instagram.com', 'facebook.com', 'tiktok.com'];

const I = {
  focus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
  goal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c1.5 3 4.5 4.6 4.5 8.5a4.5 4.5 0 0 1-9 0c0-1.7.8-3 1.8-4 .2 1.4 1 2.3 2 2.6C11 7.6 11 5.4 12 3z"/><path d="M8 20h8"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/></svg>',
  ws: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="6" width="17" height="13" rx="2.5"/><path d="M3.5 10h17M7 6V4.5h4V6"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>',
  skip: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M6 6l6 6-6 6M13 6l6 6-6 6"/></svg>',
  stop: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>',
  flame: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M12 2.5c1.8 3.4 5.5 5.3 5.5 10a5.5 5.5 0 0 1-11 0c0-2.1 1-3.7 2.2-4.9.2 1.7 1.2 2.8 2.4 3.2C10.4 7.6 10.5 5 12 2.5z"/></svg>',
  shield: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" d="M12 3.5l7 2.8v5.2c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6.3z"/></svg>',
  rain: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M7 14.5h10a3.5 3.5 0 0 0 .3-7A5 5 0 0 0 7.8 8.6 3 3 0 0 0 7 14.5z"/><path d="M8.5 17.5l-1 2M12.5 17.5l-1 2M16.5 17.5l-1 2"/></g></svg>',
  cafe: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c-.6.8-.6 1.7 0 2.5M12 3.5c-.6.8-.6 1.7 0 2.5"/></g></svg>',
  lofi: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3.5" y="13.5" width="4" height="6" rx="1.5"/><rect x="16.5" y="13.5" width="4" height="6" rx="1.5"/></g></svg>',
};

/* ============================ shared state helpers ============================ */

export async function focusPrefs() {
  const p = (await store.get(FOCUS_PREFS))[FOCUS_PREFS] || {};
  return {
    workMin: Math.min(180, Math.max(1, +p.workMin || 25)),
    breakMin: Math.min(60, Math.max(1, +p.breakMin || 5)),
    block: p.block !== false,
    sites: Array.isArray(p.sites) ? p.sites : DEFAULT_SITES.slice(),
  };
}
export async function setFocusPrefs(patch) {
  const next = { ...(await focusPrefs()), ...patch };
  await store.set({ [FOCUS_PREFS]: next });
  send({ type: 'focus', cmd: 'refresh' }); // the blocker picks up a changed list straight away
  return next;
}
/** Turns typed text into a clean list of sites: one per line or comma, no https:// or paths. */
export function parseSites(text) {
  return [...new Set(String(text || '').split(/[\s,]+/)
    .map((s) => s.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '').replace(/:\d+$/, ''))
    .filter((s) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)))].slice(0, 500);
}

export async function soundState() {
  const s = (await store.get(SOUND_KEY))[SOUND_KEY] || {};
  const tracks = {};
  for (const id of Object.keys(TRACKS)) tracks[id] = { on: !!s.tracks?.[id]?.on, vol: s.tracks?.[id]?.vol ?? 0.6 };
  return { master: s.master ?? 0.8, tracks };
}
async function setSoundState(st) {
  await store.set({ [SOUND_KEY]: st });
  return send({ type: 'sound', state: st });
}

const mmss = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/* A block list editor (used in the Focus widget's settings and in Settings → Focus). */
export function siteEditor(box, { onSaved } = {}) {
  box.classList.add('site-editor');
  box.innerHTML = `<textarea class="site-list" rows="5" spellcheck="false" aria-label="Sites to block during focus" placeholder="youtube.com&#10;reddit.com"></textarea>
    <div class="site-row"><span class="site-msg s-hint"></span><button type="button" class="btn sm ghost site-save">Save list</button></div>`;
  const ta = box.querySelector('textarea'), msg = box.querySelector('.site-msg');
  focusPrefs().then((p) => { ta.value = p.sites.join('\n'); msg.textContent = `${p.sites.length} site${p.sites.length === 1 ? '' : 's'}`; });
  const saveList = async () => {
    const sites = parseSites(ta.value);
    await setFocusPrefs({ sites });
    ta.value = sites.join('\n');
    msg.textContent = `Saved · ${sites.length} site${sites.length === 1 ? '' : 's'}`;
    onSaved?.(sites);
  };
  box.querySelector('.site-save').addEventListener('click', saveList);
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveList(); } e.stopPropagation(); });
  return box;
}

/* ============================ widgets ============================ */

export const proWidgets = {
  /* ---------- Focus: Pomodoro + blocker ---------- */
  focus: {
    pro: true,
    name: 'Focus',
    description: 'Pomodoro timer that blocks your distracting sites while you focus.',
    icon: I.focus,
    hideName: true,
    size: '2x2',
    sizes: ['2x2', '4x2'],
    create: () => ({}),
    mount(body, w, api) {
      body.innerHTML = `
        <div class="fx">
          <div class="fx-top"><span class="fx-phase">Ready</span><span class="fx-shield" hidden title="Blocking your list">${I.shield}<span>Blocking</span></span></div>
          <div class="fx-time">25:00</div>
          <div class="fx-meta"></div>
          <div class="fx-btns">
            <button type="button" class="fx-go">${I.play}<span>Start focus</span></button>
            <button type="button" class="fx-icon fx-skip" title="Skip to next" aria-label="Skip to next" hidden>${I.skip}</button>
            <button type="button" class="fx-icon fx-stop" title="Stop session" aria-label="Stop session" hidden>${I.stop}</button>
          </div>
        </div>`;
      const $ = (c) => body.querySelector(c);
      const phaseEl = $('.fx-phase'), timeEl = $('.fx-time'), metaEl = $('.fx-meta'), go = $('.fx-go'), skip = $('.fx-skip'), stop = $('.fx-stop'), shield = $('.fx-shield');
      const card = body.closest('.widget');
      let st = { phase: 'idle' }, prefs = { workMin: 25, breakMin: 5, block: true, sites: [] };

      function paint() {
        const idle = !st || st.phase === 'idle';
        const left = idle ? prefs.workMin * 60000 : st.paused ? st.left : st.endsAt - Date.now();
        timeEl.textContent = mmss(left);
        phaseEl.textContent = idle ? 'Ready to focus' : st.paused ? 'Paused' : st.phase === 'work' ? 'Focus' : 'Break';
        card?.classList.toggle('fx-on', !idle && !st.paused && st.phase === 'work');
        card?.classList.toggle('fx-break', !idle && st.phase === 'break');
        const blocking = !idle && !st.paused && st.phase === 'work' && st.block !== false && prefs.sites.length > 0;
        shield.hidden = !blocking;
        metaEl.textContent = idle
          ? `${prefs.workMin} min focus · ${prefs.breakMin} min break${prefs.block && prefs.sites.length ? ` · blocks ${prefs.sites.length} site${prefs.sites.length === 1 ? '' : 's'}` : ''}`
          : `Round ${st.round || 1} · next: ${st.phase === 'work' ? `${st.breakMin} min break` : `${st.workMin} min focus`}`;
        go.innerHTML = idle ? `${I.play}<span>Start focus</span>` : st.paused ? `${I.play}<span>Resume</span>` : `${I.pause}<span>Pause</span>`;
        skip.hidden = stop.hidden = idle;
        api.setCount('');
      }
      async function load() {
        [st, prefs] = [(await store.get(FOCUS_KEY))[FOCUS_KEY] || { phase: 'idle' }, await focusPrefs()];
        paint();
      }
      const cmd = async (c) => {
        const res = await send({ type: 'focus', cmd: c });
        if (res && !res.error) { st = res; paint(); } else if (res?.preview) metaEl.textContent = 'Focus runs in the installed extension.';
      };
      go.addEventListener('click', () => cmd(!st || st.phase === 'idle' ? 'start' : st.paused ? 'resume' : 'pause'));
      skip.addEventListener('click', () => cmd('skip'));
      stop.addEventListener('click', () => cmd('stop'));
      load();
      const timer = setInterval(() => { if (!body.isConnected) { clearInterval(timer); return; } if (st && st.phase !== 'idle' && !st.paused) paint(); }, 1000);
      store.onChange?.((c) => { if (body.isConnected && (c[FOCUS_KEY] || c[FOCUS_PREFS])) load(); });
    },
    settings: () => {
      let prefs = null;
      const ready = focusPrefs().then((p) => { prefs = p; });
      const getP = (k, d) => prefs?.[k] ?? d;
      return [
        { label: 'Focus length', stepper: { min: 5, max: 120, step: 5, unit: 'min' }, get: () => getP('workMin', 25), set: (v) => { prefs = { ...prefs, workMin: v }; ready.then(() => setFocusPrefs({ workMin: v })); } },
        { label: 'Break length', stepper: { min: 1, max: 30, step: 1, unit: 'min' }, get: () => getP('breakMin', 5), set: (v) => { prefs = { ...prefs, breakMin: v }; ready.then(() => setFocusPrefs({ breakMin: v })); } },
        { label: 'Block sites while focusing', hint: 'Only during focus time, never in breaks', get: () => getP('block', true), set: (v) => { prefs = { ...prefs, block: v }; ready.then(() => setFocusPrefs({ block: v })); } },
        { label: 'Blocked sites', hint: 'One per line, like youtube.com', custom: (box) => siteEditor(box) },
        { note: 'Changes apply to your next focus session. The blocker turns off the moment a break starts or you stop.' },
      ];
    },
  },

  /* ---------- Daily goals: to-dos with a goal and a streak ---------- */
  goals: {
    pro: true,
    showName: true,
    name: 'Daily goals',
    description: 'To-dos with a daily goal and a streak to keep going.',
    icon: I.goal,
    size: '2x4',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    create: () => ({ title: 'Today', items: [], goal: 3, log: {} }),
    mount(body, w, api) {
      const d = w.data;
      d.items = d.items || []; d.log = d.log || {}; d.goal = d.goal || 3;
      const widget = body.closest('.widget');
      body.innerHTML = `
        <div class="gl">
          <div class="gl-stats">
            <div class="gl-ring" role="img"><svg viewBox="0 0 36 36"><circle class="gl-track" cx="18" cy="18" r="15.5"/><circle class="gl-fill" cx="18" cy="18" r="15.5" pathLength="100"/></svg><b class="gl-n"></b></div>
            <div class="gl-text"><div class="gl-goal"></div><div class="gl-streak">${I.flame}<span></span></div></div>
          </div>
          <ul class="gl-list"></ul>
          <form class="gl-add"><input type="text" maxlength="120" placeholder="Add a task" aria-label="Add a task"></form>
        </div>`;
      const $ = (c) => body.querySelector(c);
      const list = $('.gl-list'), form = $('.gl-add'), input = form.querySelector('input');

      // A new day: tasks finished on earlier days are cleared away (they stay counted in the log).
      function rollover() {
        const today = dayKey();
        if (d.day === today) return false;
        d.day = today;
        d.items = d.items.filter((x) => !x.done || x.doneDay === today);
        // keep about three months of history
        const keys = Object.keys(d.log).sort();
        for (const k of keys.slice(0, Math.max(0, keys.length - 100))) delete d.log[k];
        return true;
      }
      if (rollover()) api.save();

      function draw() {
        if (rollover()) api.save();
        const today = dayKey();
        const done = d.log[today] || 0;
        const s = streakOf(d);
        $('.gl-n').textContent = `${Math.min(done, 99)}`;
        $('.gl-ring').setAttribute('aria-label', `${done} of ${d.goal} done today`);
        $('.gl-fill').style.strokeDasharray = `${Math.min(100, (done / d.goal) * 100)} 100`;
        $('.gl-goal').textContent = done >= d.goal ? `Goal met · ${done}/${d.goal}` : `${done}/${d.goal} today`;
        $('.gl-streak span').textContent = s ? `${s}-day streak` : 'Start a streak';
        $('.gl-streak').title = d.best ? `Best: ${d.best} days` : '';
        widget?.classList.toggle('gl-met', done >= d.goal);
        list.replaceChildren(...[...d.items].sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0)).map((it) => {
          const li = document.createElement('li');
          li.className = 'gl-item' + (it.done ? ' done' : '');
          li.innerHTML = `<button type="button" class="gl-check" role="checkbox" aria-checked="${!!it.done}" aria-label="Done"></button><span class="gl-t"></span><button type="button" class="gl-del" aria-label="Delete task">${I.x}</button>`;
          li.querySelector('.gl-t').textContent = it.text;
          li.querySelector('.gl-check').addEventListener('click', () => toggle(it));
          li.querySelector('.gl-t').addEventListener('click', () => toggle(it));
          li.querySelector('.gl-del').addEventListener('click', () => {
            if (it.done && it.doneDay === dayKey()) d.log[it.doneDay] = Math.max(0, (d.log[it.doneDay] || 0) - 1);
            d.items = d.items.filter((x) => x !== it); api.save(); draw();
          });
          return li;
        }));
        api.setCount('');
      }
      function toggle(it) {
        const today = dayKey();
        if (!it.done) { it.done = true; it.doneDay = today; d.log[today] = (d.log[today] || 0) + 1; }
        else { if (it.doneDay === today) d.log[today] = Math.max(0, (d.log[today] || 0) - 1); it.done = false; delete it.doneDay; }
        d.best = Math.max(d.best || 0, streakOf(d));
        api.save(); draw();
      }
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        d.items.push({ id: uid(), text, done: false });
        input.value = '';
        api.save(); draw();
        list.scrollTop = list.scrollHeight;
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { input.value = ''; input.blur(); } });
      draw();
      // Past midnight with the tab still open: roll over and recount.
      const t = setInterval(() => { if (!body.isConnected) clearInterval(t); else if (d.day !== dayKey()) draw(); }, 60000);
    },
    settings: (w) => [
      { label: 'List name', text: true, max: 32, placeholder: 'Today', get: () => w.data.title, set: (v) => { w.data.title = v || 'Today'; } },
      { label: 'Daily goal', hint: 'Tasks to finish each day to keep the streak', stepper: { min: 1, max: 20, step: 1, unit: 'tasks' }, get: () => w.data.goal || 3, set: (v) => { w.data.goal = v; } },
      { note: 'Finished tasks clear away at midnight. Your streak counts the days you met the goal, in a row.' },
      {
        actions: [
          { label: 'Clear done', disabled: () => !(w.data.items || []).some((x) => x.done), run: () => { w.data.items = w.data.items.filter((x) => !x.done); } },
          {
            label: 'Reset streak…', danger: true,
            run: async () => { if (await uiConfirm({ title: 'Reset the streak?', message: 'Your history of finished tasks is cleared. Tasks stay.', confirmLabel: 'Reset', danger: true })) { w.data.log = {}; w.data.best = 0; } },
          },
        ],
      },
    ],
  },

  /* ---------- Study sounds ---------- */
  sounds: {
    pro: true,
    name: 'Study sounds',
    description: 'Rain, café and lo-fi to study to. Mix them, and keep them on with Focus.',
    icon: I.sound,
    hideName: true,
    size: '2x2',
    sizes: ['2x2', '4x2'],
    create: () => ({}),
    mount(body, w, api) {
      body.innerHTML = `<div class="sd"><div class="sd-head">${I.sound}<span>Study sounds</span></div><div class="sd-rows"></div>
        <label class="sd-master"><span>Volume</span><input type="range" min="0" max="100" step="1" aria-label="Volume"></label></div>`;
      const rows = body.querySelector('.sd-rows'), master = body.querySelector('.sd-master input');
      let st = null;
      const fill = (el) => el.style.setProperty('--fill', `${el.value}%`);
      let pushT = null;
      const push = (now = false) => {
        clearTimeout(pushT);
        const go = async () => {
          const res = await setSoundState(st);
          if (res?.preview) body.querySelector('.sd-head span').textContent = 'Sounds play in the installed extension';
        };
        if (now) go(); else pushT = setTimeout(go, 120);
      };
      function draw() {
        rows.replaceChildren(...Object.entries(TRACKS).map(([id, t]) => {
          const tr = st.tracks[id];
          const row = document.createElement('div');
          row.className = 'sd-row' + (tr.on ? ' on' : '');
          row.innerHTML = `<button type="button" class="sd-play" aria-pressed="${tr.on}"><span class="sd-ico">${I[id]}</span><span class="sd-name"></span><span class="sd-pp">${tr.on ? I.pause : I.play}</span></button><input type="range" min="0" max="100" step="1" class="sd-vol">`;
          row.querySelector('.sd-name').textContent = t.name;
          const b = row.querySelector('.sd-play'), v = row.querySelector('.sd-vol');
          b.setAttribute('aria-label', `${tr.on ? 'Stop' : 'Play'} ${t.name}`);
          v.setAttribute('aria-label', `${t.name} volume`);
          v.value = Math.round(tr.vol * 100); fill(v);
          b.addEventListener('click', () => { tr.on = !tr.on; push(true); draw(); });
          v.addEventListener('input', () => { tr.vol = v.value / 100; fill(v); push(); });
          return row;
        }));
        master.value = Math.round(st.master * 100); fill(master);
        const n = Object.values(st.tracks).filter((x) => x.on).length;
        body.closest('.widget')?.classList.toggle('sd-live', n > 0);
        api.setCount('');
      }
      master.addEventListener('input', () => { st.master = master.value / 100; fill(master); push(); });
      soundState().then((s) => { st = s; draw(); });
      store.onChange?.((c) => {
        if (!c[SOUND_KEY] || !body.isConnected || body.contains(document.activeElement)) return;
        soundState().then((s) => { st = s; draw(); });
      });
    },
    settings: () => [
      { note: 'Every sound is made live in your browser (no recordings), and keeps playing after you leave this tab. Stop it here or with the speaker icon on the tab.' },
      { actions: [{ label: 'Stop all', run: async () => { const s = await soundState(); for (const t of Object.values(s.tracks)) t.on = false; await setSoundState(s); } }] },
    ],
  },

  /* ---------- Tab workspaces ---------- */
  workspaces: {
    pro: true,
    showName: true,
    name: 'Tab workspaces',
    description: 'Save the tabs in this window as a named set and reopen them later.',
    icon: I.ws,
    size: '2x4',
    sizes: ['2x2', '2x4', '4x2', '4x4'],
    create: () => ({ title: 'Workspaces' }),
    mount(body, w, api) {
      body.innerHTML = `<div class="wsx">
          <form class="wsx-save"><input type="text" maxlength="40" placeholder="Name this window" aria-label="Workspace name"><button type="submit" class="btn sm primary">Save</button></form>
          <p class="wsx-msg" hidden></p>
          <ul class="wsx-list"></ul>
        </div>`;
      const form = body.querySelector('.wsx-save'), input = form.querySelector('input'), list = body.querySelector('.wsx-list'), msg = body.querySelector('.wsx-msg');
      const say = (t) => { msg.textContent = t; msg.hidden = !t; };
      let all = [];
      async function load() { all = (await store.get(WS_KEY))[WS_KEY] || []; draw(); }
      function draw() {
        list.replaceChildren(...all.map((ws) => {
          const li = document.createElement('li');
          li.className = 'wsx-item';
          li.innerHTML = `<button type="button" class="wsx-open" title="Open in a new window"><b></b><span></span></button><button type="button" class="wsx-here" title="Open in this window">Here</button><button type="button" class="wsx-del" aria-label="Delete workspace">${I.x}</button>`;
          li.querySelector('b').textContent = ws.name;
          li.querySelector('.wsx-open span').textContent = `${ws.tabs.length} tab${ws.tabs.length === 1 ? '' : 's'}`;
          li.querySelector('.wsx-open').title = `Open in a new window:\n${ws.tabs.slice(0, 12).map((t) => t.title || t.url).join('\n')}${ws.tabs.length > 12 ? '\n…' : ''}`;
          li.querySelector('.wsx-open').addEventListener('click', () => openWs(ws, true));
          li.querySelector('.wsx-here').addEventListener('click', () => openWs(ws, false));
          li.querySelector('.wsx-del').addEventListener('click', async () => {
            if (!(await uiConfirm({ title: `Delete “${ws.name}”?`, message: 'The saved list of tabs is removed. Your open tabs stay open.', confirmLabel: 'Delete', danger: true }))) return;
            all = all.filter((x) => x.id !== ws.id);
            await store.set({ [WS_KEY]: all });
            draw();
          });
          return li;
        }));
        if (!all.length) {
          const li = document.createElement('li');
          li.className = 'wsx-empty';
          li.textContent = 'Open the tabs for a project, then save them here. One click brings them all back.';
          list.append(li);
        }
        api.setCount(all.length ? String(all.length) : '');
      }
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        // First, while this still counts as your click: Chrome asks to allow reading tab addresses.
        const ok = await ask({ permissions: ['tabs'] });
        if (!ok) { say('Ridgeline Tab needs permission to read your tabs to save them.'); return; }
        if (!inExtension()) { say('Workspaces work in the installed extension.'); return; }
        const tabs = await chrome.tabs.query({ currentWindow: true });
        const keep = tabs.filter((t) => /^(https?|file|ftp):/.test(t.url || ''))
          .map((t) => ({ url: t.url, title: (t.title || '').slice(0, 120), pinned: !!t.pinned }));
        if (!keep.length) { say('There are no web pages open in this window to save.'); return; }
        const name = input.value.trim().slice(0, 40) || `Workspace ${all.length + 1}`;
        const same = all.find((x) => x.name.toLowerCase() === name.toLowerCase());
        if (same && !(await uiConfirm({ title: `Replace “${same.name}”?`, message: `It has ${same.tabs.length} tabs. They are replaced by the ${keep.length} open now.`, confirmLabel: 'Replace' }))) return;
        all = [{ id: same?.id || uid(), name, tabs: keep, at: Date.now() }, ...all.filter((x) => x !== same)].slice(0, 50);
        await store.set({ [WS_KEY]: all });
        input.value = '';
        say(`Saved ${keep.length} tab${keep.length === 1 ? '' : 's'} as “${name}”.`);
        setTimeout(() => say(''), 3500);
        draw();
      });
      async function openWs(ws, newWindow) {
        const urls = ws.tabs.map((t) => t.url);
        if (!inExtension()) { urls.forEach((u) => window.open(u, '_blank', 'noopener')); return; }
        try {
          if (newWindow) {
            const win = await chrome.windows.create({ url: urls, focused: true });
            ws.tabs.forEach((t, i) => { if (t.pinned && win.tabs?.[i]) chrome.tabs.update(win.tabs[i].id, { pinned: true }).catch(() => {}); });
          } else {
            for (const t of ws.tabs) await chrome.tabs.create({ url: t.url, active: false, pinned: !!t.pinned });
          }
        } catch { say('Some tabs couldn’t be opened.'); }
      }
      load();
      store.onChange?.((c) => { if (c[WS_KEY] && body.isConnected) load(); });
    },
    settings: (w) => [
      { label: 'Widget name', text: true, max: 32, placeholder: 'Workspaces', get: () => w.data.title, set: (v) => { w.data.title = v || 'Workspaces'; } },
      { note: 'Saving asks once for permission to read your tabs’ addresses. Workspaces are kept only on this computer and in your backups.' },
    ],
  },
};

/** Days in a row the goal was met, counting back from today (or yesterday, if today isn't done yet). */
export function streakOf(d, today = new Date()) {
  const goal = d.goal || 3, log = d.log || {};
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if ((log[dayKey(day)] || 0) < goal) day.setDate(day.getDate() - 1);
  let n = 0;
  while ((log[dayKey(day)] || 0) >= goal && n < 3660) { n++; day.setDate(day.getDate() - 1); }
  return n;
}

/** The card a Pro widget shows while Pro is locked. */
export function lockedBody(body, type, { onUnlock } = {}) {
  body.innerHTML = `<div class="pro-locked"><div class="pl-ico">${type.icon}</div><b class="pl-name"></b><p class="pl-desc"></p></div>`;
  body.querySelector('.pl-name').textContent = type.name;
  body.querySelector('.pl-desc').textContent = type.description;
  if (onUnlock) body.querySelector('.pro-locked').append(onUnlock());
}
export { esc };

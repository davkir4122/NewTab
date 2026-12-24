// Study sounds, made live with the Web Audio API: no recordings are bundled, so there is nothing
// copyrighted in the extension. Each sound is a small synth:
//   rain  filtered noise for the wash, plus random droplets
//   cafe  low murmur (band-passed noise with slow swells, like distant voices) and the odd cup clink
//   lofi  a slow jazzy chord loop on a soft electric-piano voice, a lazy beat and vinyl crackle
// Used by offscreen.html (so sounds keep playing after you leave the new tab).

export const TRACKS = {
  rain: { name: 'Rain' },
  cafe: { name: 'Café' },
  lofi: { name: 'Lo-fi' },
};

function noiseBuffer(ctx, seconds = 4, color = 'white') {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (color === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else if (color === 'pink') {
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11;
      } else d[i] = w;
    }
    // Fade the loop point so it doesn't click.
    const f = Math.min(2048, len >> 4);
    for (let i = 0; i < f; i++) { const k = i / f; d[i] *= k; d[len - 1 - i] *= k; }
  }
  return buf;
}

function loop(ctx, buf, dest) {
  const s = ctx.createBufferSource();
  s.buffer = buf; s.loop = true;
  s.loopStart = 0.05; s.loopEnd = buf.duration - 0.05;
  s.connect(dest);
  s.start(ctx.currentTime, Math.random() * (buf.duration - 0.2));
  return s;
}

/* ---------------- rain ---------------- */
function rain(ctx, out) {
  const nodes = [];
  const wash = ctx.createBiquadFilter(); wash.type = 'lowpass'; wash.frequency.value = 5200;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350;
  const g = ctx.createGain(); g.gain.value = 0.55;
  wash.connect(hp).connect(g).connect(out);
  nodes.push(loop(ctx, noiseBuffer(ctx, 5, 'pink'), wash));
  // a deeper rumble underneath
  const lo = ctx.createBiquadFilter(); lo.type = 'lowpass'; lo.frequency.value = 420;
  const lg = ctx.createGain(); lg.gain.value = 0.35;
  lo.connect(lg).connect(out);
  nodes.push(loop(ctx, noiseBuffer(ctx, 6, 'brown'), lo));
  // droplets
  const drip = noiseBuffer(ctx, 0.05, 'white');
  let alive = true;
  const tick = () => {
    if (!alive) return;
    const n = 2 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + Math.random() * 0.25;
      const s = ctx.createBufferSource(); s.buffer = drip;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800 + Math.random() * 5000; bp.Q.value = 6;
      const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.09 + Math.random() * 0.12, t + 0.002); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      const pan = ctx.createStereoPanner(); pan.pan.value = Math.random() * 1.6 - 0.8;
      s.connect(bp).connect(e).connect(pan).connect(out);
      s.start(t); s.stop(t + 0.06);
    }
  };
  const id = setInterval(tick, 250);
  return { stop() { alive = false; clearInterval(id); nodes.forEach((n) => { try { n.stop(); } catch { /* done */ } }); } };
}

/* ---------------- café ---------------- */
function cafe(ctx, out) {
  const nodes = [], timers = [];
  const room = ctx.createGain(); room.gain.value = 0.9; room.connect(out);
  // murmur: speech-band noise with slow random swells, a few "voices" panned around the room
  const babble = noiseBuffer(ctx, 6, 'pink');
  for (let v = 0; v < 5; v++) {
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 350 + Math.random() * 900; bp.Q.value = 1.4;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1600;
    const g = ctx.createGain(); g.gain.value = 0.0;
    const pan = ctx.createStereoPanner(); pan.pan.value = (v / 4) * 1.4 - 0.7;
    bp.connect(lp).connect(g).connect(pan).connect(room);
    nodes.push(loop(ctx, babble, bp));
    const swell = () => {
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(0.08 + Math.random() * 0.22, t, 0.25 + Math.random() * 0.6);
      bp.frequency.setTargetAtTime(300 + Math.random() * 1000, t, 0.4);
    };
    swell();
    timers.push(setInterval(swell, 600 + Math.random() * 900));
  }
  // room tone
  const hum = ctx.createBiquadFilter(); hum.type = 'lowpass'; hum.frequency.value = 260;
  const hg = ctx.createGain(); hg.gain.value = 0.3;
  hum.connect(hg).connect(room);
  nodes.push(loop(ctx, noiseBuffer(ctx, 5, 'brown'), hum));
  // the odd cup or spoon
  timers.push(setInterval(() => {
    if (Math.random() > 0.35) return;
    const t = ctx.currentTime + Math.random();
    const f = 2200 + Math.random() * 2400;
    for (const [mult, amp] of [[1, 0.05], [2.76, 0.02], [5.4, 0.01]]) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * mult;
      const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(amp, t + 0.003); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      const pan = ctx.createStereoPanner(); pan.pan.value = Math.random() * 1.4 - 0.7;
      o.connect(e).connect(pan).connect(room); o.start(t); o.stop(t + 0.55);
    }
  }, 1500));
  return { stop() { timers.forEach(clearInterval); nodes.forEach((n) => { try { n.stop(); } catch { /* done */ } }); } };
}

/* ---------------- lo-fi ---------------- */
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
// Fmaj7 – Em7 – Dm7 – Cmaj7 (a common, uncopyrightable progression), voiced low and soft.
const CHORDS = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
function lofi(ctx, out) {
  const bpm = 72, beat = 60 / bpm, bar = beat * 4;
  const bus = ctx.createGain(); bus.gain.value = 0.9;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2400; tone.Q.value = 0.5;
  bus.connect(tone).connect(out);
  // wobble: a slow tape-like detune shared by the keys
  const wob = ctx.createOscillator(); wob.frequency.value = 0.35;
  const wobAmt = ctx.createGain(); wobAmt.gain.value = 4; // cents
  wob.connect(wobAmt); wob.start();
  const nodes = [wob];
  // vinyl crackle
  const crackleBuf = (() => {
    const len = ctx.sampleRate * 3, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() < 0.0009 ? (Math.random() * 2 - 1) * 0.8 : (Math.random() * 2 - 1) * 0.012;
    return b;
  })();
  const cr = ctx.createBiquadFilter(); cr.type = 'highpass'; cr.frequency.value = 1200;
  const crg = ctx.createGain(); crg.gain.value = 0.5;
  cr.connect(crg).connect(out);
  nodes.push(loop(ctx, crackleBuf, cr));

  const key = (t, n, len, vel) => {
    const f = midi(n);
    const e = ctx.createGain();
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.06 * vel, t + 0.02); e.gain.exponentialRampToValueAtTime(0.02 * vel, t + 0.6); e.gain.exponentialRampToValueAtTime(0.0001, t + len);
    for (const [type, mult, amp] of [['sine', 1, 1], ['triangle', 2, 0.25], ['sine', 3, 0.08]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * mult;
      wobAmt.connect(o.detune);
      const g = ctx.createGain(); g.gain.value = amp;
      o.connect(g).connect(e); o.start(t); o.stop(t + len + 0.05);
      o.onended = () => { try { wobAmt.disconnect(o.detune); } catch { /* already gone */ } };
    }
    e.connect(bus);
  };
  const noise = noiseBuffer(ctx, 0.3, 'white');
  const kick = (t) => {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    const e = ctx.createGain(); e.gain.setValueAtTime(0.5, t); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(e).connect(bus); o.start(t); o.stop(t + 0.4);
  };
  const snare = (t) => {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.8;
    const e = ctx.createGain(); e.gain.setValueAtTime(0.16, t); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    s.connect(bp).connect(e).connect(bus); s.start(t); s.stop(t + 0.25);
  };
  const hat = (t, a) => {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
    const e = ctx.createGain(); e.gain.setValueAtTime(a, t); e.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(hp).connect(e).connect(bus); s.start(t); s.stop(t + 0.07);
  };
  const bass = (t, n, len) => {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(n - 12);
    const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.12, t + 0.02); e.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(e).connect(bus); o.start(t); o.stop(t + len + 0.05);
  };

  let next = ctx.currentTime + 0.1, barNo = 0;
  const swing = beat * 0.08;
  const schedule = () => {
    while (next < ctx.currentTime + 1.2) {
      const chord = CHORDS[barNo % CHORDS.length];
      chord.forEach((n, i) => key(next + i * 0.012, n, bar * 0.95, 0.8 + Math.random() * 0.2));
      if (Math.random() < 0.6) key(next + beat * 2.5 + swing, chord[3] + 12, beat * 1.2, 0.5); // a little top note
      bass(next, chord[0], beat * 1.8); bass(next + beat * 2.5, chord[0] + 7, beat * 1.2);
      for (let b = 0; b < 4; b++) {
        const t = next + b * beat;
        if (b === 0 || (b === 2 && Math.random() < 0.5)) kick(t);
        if (b === 2 && Math.random() < 0.5) kick(t + beat * 0.5 + swing);
        if (b === 1 || b === 3) snare(t);
        hat(t, 0.04); hat(t + beat / 2 + swing, 0.025);
      }
      next += bar; barNo++;
    }
  };
  schedule();
  const id = setInterval(schedule, 300);
  return { stop() { clearInterval(id); nodes.forEach((n) => { try { n.stop(); } catch { /* done */ } }); } };
}

const MAKERS = { rain, cafe, lofi };

/** A mixer for the three sounds. setMix({ master, tracks: { rain: { on, vol } … } }) fades to it. */
export function createMixer(ctx = new AudioContext()) {
  const master = ctx.createGain(); master.gain.value = 0.8;
  master.connect(ctx.destination);
  const live = {}; // id -> { gain, voice }
  function setMix(state = {}) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(clamp(state.master ?? 0.8), t, 0.15);
    for (const id of Object.keys(MAKERS)) {
      const want = state.tracks?.[id];
      const on = !!want?.on;
      if (on && !live[id]) {
        const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(master);
        live[id] = { gain, voice: MAKERS[id](ctx, gain) };
      }
      const l = live[id];
      if (!l) continue;
      l.gain.gain.setTargetAtTime(on ? clamp(want.vol ?? 0.7) : 0, t, on ? 0.4 : 0.25);
      if (!on) {
        clearTimeout(l.off);
        l.off = setTimeout(() => { if (live[id] === l) { l.voice.stop(); l.gain.disconnect(); delete live[id]; } }, 1500);
      } else clearTimeout(l.off);
    }
  }
  function chime(kind = 'work') {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const notes = kind === 'break' ? [784, 659, 523] : [523, 659, 784];
    notes.forEach((f, i) => {
      const t = ctx.currentTime + 0.05 + i * 0.22;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const e = ctx.createGain(); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.25, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      o.connect(e).connect(ctx.destination); o.start(t); o.stop(t + 1.3);
    });
  }
  const playing = () => Object.keys(live);
  return { ctx, setMix, chime, playing };
}
const clamp = (v) => Math.min(1, Math.max(0, +v || 0));

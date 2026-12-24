// Offscreen page (opened by js/background.js) that plays the study sounds and the focus chime,
// so they keep going after you leave the new tab. Only listens to Ridgeline Tab itself.
import { createMixer } from './synth.js';

let mixer = null;
const get = () => (mixer ??= createMixer());

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.target !== 'offscreen' || sender.id !== chrome.runtime.id) return false;
  if (msg.type === 'mix') get().setMix(msg.state || {});
  else if (msg.type === 'chime') get().chime(msg.kind);
  else if (msg.type === 'status') { reply({ playing: mixer ? mixer.playing() : [], state: mixer?.ctx.state || 'none' }); return false; }
  reply({ ok: true });
  return false;
});

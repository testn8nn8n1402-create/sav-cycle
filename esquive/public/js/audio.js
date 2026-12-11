// Sons synthétisés à la volée (Web Audio) : aucun fichier, aucune musique sous droits.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let noise = null;

  function ensure() {
    if (ctx) return ctx.state === 'running';
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    } catch { ctx = null; }
    return false;
  }

  function unlock() {
    ensure();
    ctx?.resume?.().catch(() => {});
  }

  const live = () => ctx && !muted && ctx.state === 'running';

  function hiss({ dur = 0.3, from = 800, to = 2400, q = 1.2, vol = 0.3, delay = 0 }) {
    if (!live()) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  function tone({ freq = 440, to = freq, dur = 0.15, type = 'sine', vol = 0.2, delay = 0 }) {
    if (!live()) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    unlock,
    get muted() { return muted; },
    toggle() { muted = !muted; return muted; },
    throw: () => hiss({ dur: 0.22, from: 600, to: 1800, vol: 0.08 }),
    whoosh: () => hiss({ dur: 0.35, from: 2600, to: 500, q: 2, vol: 0.18 }),
    splat() { hiss({ dur: 0.25, from: 1400, to: 300, q: 0.7, vol: 0.45 }); tone({ freq: 140, to: 60, dur: 0.18, type: 'triangle', vol: 0.35 }); },
    block() { tone({ freq: 880, to: 1320, dur: 0.12, type: 'triangle', vol: 0.15 }); },
    shield() { [660, 880, 1320].forEach((f, i) => tone({ freq: f, dur: 0.25, type: 'triangle', vol: 0.14, delay: i * 0.07 })); },
    beep(last) { tone({ freq: last ? 1046 : 523, dur: last ? 0.35 : 0.12, type: 'square', vol: 0.08 }); },
    ko() { [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, to: f * 0.97, dur: 0.3, type: 'sawtooth', vol: 0.09, delay: i * 0.16 })); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.15, delay: i * 0.09 })); },
    big() { hiss({ dur: 0.9, from: 300, to: 3000, q: 0.6, vol: 0.25 }); tone({ freq: 90, to: 45, dur: 0.6, type: 'sine', vol: 0.3 }); },
  };
}

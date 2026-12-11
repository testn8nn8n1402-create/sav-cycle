// Contexte audio partagé et bruitages synthétisés (aucun fichier, aucun son sous droits).
export function createAudio() {
  const a = { ctx: null, sfxBus: null, musicBus: null, noise: null, sfxOn: true };

  a.unlock = () => {
    if (!a.ctx) {
      try {
        a.ctx = new AudioContext();
        a.sfxBus = a.ctx.createGain();
        a.sfxBus.gain.value = 0.45;
        a.sfxBus.connect(a.ctx.destination);
        a.musicBus = a.ctx.createGain();
        a.musicBus.connect(a.ctx.destination);
        a.noise = a.ctx.createBuffer(1, a.ctx.sampleRate * 2, a.ctx.sampleRate);
        const d = a.noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch { a.ctx = null; }
    }
    a.ctx?.resume?.().catch(() => {});
  };

  const live = () => a.ctx && a.sfxOn && a.ctx.state === 'running';

  function tone({ f = 440, to = f, dur = 0.15, type = 'sine', vol = 0.2, delay = 0 }) {
    if (!live()) return;
    const t = a.ctx.currentTime + delay;
    const o = a.ctx.createOscillator();
    const g = a.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function hiss({ dur = 0.3, from = 2000, to = 600, q = 1, vol = 0.3, delay = 0, type = 'bandpass' }) {
    if (!live()) return;
    const t = a.ctx.currentTime + delay;
    const src = a.ctx.createBufferSource();
    src.buffer = a.noise;
    const f = a.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = a.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(a.sfxBus);
    src.start(t, Math.random(), dur + 0.05);
  }

  a.sfx = {
    join: () => tone({ f: 880, to: 1320, dur: 0.12, type: 'triangle', vol: 0.06 }),
    freeze: () => { hiss({ dur: 0.18, from: 6000, to: 2500, q: 3, vol: 0.12 }); tone({ f: 1760, to: 1500, dur: 0.15, type: 'triangle', vol: 0.05 }); },
    save: () => [784, 988, 1318].forEach((f, i) => tone({ f, dur: 0.18, type: 'triangle', vol: 0.12, delay: i * 0.06 })),
    crack: () => { hiss({ dur: 0.5, from: 3000, to: 200, q: 0.8, vol: 0.4 }); tone({ f: 90, to: 40, dur: 0.5, vol: 0.3 }); },
    win: () => [523, 659, 784, 1046].forEach((f, i) => tone({ f, dur: 0.22, type: 'triangle', vol: 0.14, delay: i * 0.08 })),
    lost: () => [392, 330, 262].forEach((f, i) => tone({ f, to: f * 0.95, dur: 0.3, type: 'sawtooth', vol: 0.07, delay: i * 0.15 })),
    dawn: () => [440, 554, 659, 880].forEach((f, i) => tone({ f, dur: 0.4, type: 'sine', vol: 0.12, delay: i * 0.12 })),
    night: () => hiss({ dur: 1.6, from: 300, to: 1200, q: 0.5, vol: 0.18 }),
    big: () => { hiss({ dur: 1, from: 400, to: 3000, q: 0.6, vol: 0.2 }); [523, 784, 1046].forEach((f, i) => tone({ f, dur: 0.5, type: 'triangle', vol: 0.1, delay: i * 0.1 })); },
  };
  return a;
}

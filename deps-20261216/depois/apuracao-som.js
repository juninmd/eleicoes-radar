const padrao = () => {
  const C = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  try {
    return C ? new C : null;
  } catch {
    return null;
  }
};
export function criarSom(ligado, fabrica = padrao) {
  let ctx = null;
  let saida = null;
  const garantir = () => {
    if (ctx)
      return ctx;
    ctx = fabrica();
    if (!ctx)
      return null;
    const comp = ctx.createDynamicsCompressor();
    const mestre = ctx.createGain();
    mestre.gain.value = 0.8;
    comp.connect(mestre).connect(ctx.destination);
    saida = comp;
    return ctx;
  };
  const tom = (c, tipo, f0, f1, t, dur, vol) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(saida);
    o.start(t);
    o.stop(t + dur + 0.05);
  };
  const ruido = (c, tipo, freq, t, dur, vol) => {
    const n = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0;i < n; i++)
      d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    s.buffer = buf;
    f.type = tipo;
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(saida);
    s.start(t);
  };
  const tocar = (fn) => {
    try {
      if (!ligado() || !ctx || ctx.state !== "running")
        return;
      fn(ctx, ctx.currentTime + 0.02);
    } catch {}
  };
  return {
    desbloquear() {
      try {
        garantir()?.resume?.();
      } catch {}
    },
    intro() {
      tocar((c, t) => {
        tom(c, "sawtooth", 180, 1400, t, 0.5, 0.07);
        ruido(c, "bandpass", 2400, t + 0.1, 0.4, 0.05);
        tom(c, "sine", 110, 38, t + 0.55, 0.5, 0.55);
        ruido(c, "lowpass", 900, t + 0.55, 0.3, 0.35);
      });
    },
    passou() {
      tocar((c, t) => {
        tom(c, "triangle", 330, 740, t, 0.26, 0.09);
        tom(c, "sine", 660, 990, t + 0.1, 0.18, 0.04);
      });
    },
    vira() {
      tocar((c, t) => {
        tom(c, "triangle", 392, 392, t, 0.12, 0.08);
        tom(c, "triangle", 587, 587, t + 0.1, 0.2, 0.08);
        tom(c, "sine", 90, 50, t, 0.3, 0.12);
      });
    },
    ko() {
      tocar((c, t) => {
        tom(c, "sine", 170, 32, t, 1.3, 0.95);
        ruido(c, "lowpass", 1100, t, 0.7, 0.6);
        ruido(c, "highpass", 3200, t + 0.03, 1.7, 0.28);
        tom(c, "sawtooth", 560, 120, t + 0.3, 1, 0.22);
        tom(c, "square", 280, 60, t + 0.3, 1, 0.1);
        tom(c, "sine", 52, 40, t + 0.2, 2.2, 0.35);
        [261.63, 329.63, 392, 523.25].forEach((f, i) => {
          tom(c, "square", f, f, t + 1.15 + i * 0.13, 0.42, 0.11);
          tom(c, "triangle", f / 2, f / 2, t + 1.15 + i * 0.13, 0.42, 0.14);
        });
      });
    }
  };
}

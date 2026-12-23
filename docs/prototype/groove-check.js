// Simulated players: we know the true habit, so we can measure how close each version gets.
require(process.argv[2]);
const G = globalThis.Groove;
let seed = 7;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const patterns = {
  backbeat: { kick: [0, 8, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  sparse: { kick: [0, 8], snare: [4, 12] },
  sync16: { kick: [0, 3, 6, 10], snare: [4, 12], hat: [2, 6, 10, 14] }
};
const feels = {
  laidback: (d, s) => d === 'snare' ? .020 : d === 'hat' && s % 4 === 2 ? .012 : 0,
  pushed: (d, s) => d === 'snare' ? -.012 : 0,
  none: () => 0
};
const rms = xs => Math.sqrt(xs.reduce((a, x) => a + x * x, 0) / xs.length) * 1000;
const centred = xs => { const m = xs.reduce((a, x) => a + x, 0) / xs.length; return xs.map(x => x - m); };
console.log('pattern   feel      bars noise delay | wrong slot% | error in ms vs true habit: played  grid  random  yours80 yours100');
let worstSlot = 0;
for (const [pn, p] of Object.entries(patterns)) for (const [fn, f] of Object.entries(feels)) for (const [bars, sd, lat, bpm] of [[4, .015, .07, 95], [2, .02, .03, 120], [4, .025, -.04, 95], [8, .015, .07, 95], [8, .025, .07, 95]]) {
  const e = { raw: [], grid: [], rand: [], y80: [], y100: [] }; let wrong = 0, n = 0;
  for (let run = 0; run < 300; run++) {
    const step = 60 / bpm / 4, hits = [];
    for (let b = 0; b < bars; b++) for (const [d, slots] of Object.entries(p)) for (const s of slots) {
      const slip = rnd() < .06 ? (rnd() < .5 ? -1 : 1) * .04 : 0, slot = b * 16 + s, tr = f(d, s);
      hits.push({ drum: d, vel: 1, t: slot * step + tr + lat + gauss() * sd + slip, slot, tr });
    }
    const a = G.analyse(hits, { bpm, bars });
    // match back by actual time
    const rows = a.notes.map(q => { const t = q.slot * step + q.dev + a.shift; const h = hits.reduce((x, y) => Math.abs(y.t - t) + (y.drum === q.drum ? 0 : 9) < Math.abs(x.t - t) + (x.drum === q.drum ? 0 : 9) ? y : x); return { q, h }; });
    n += hits.length; wrong += rows.filter(r => r.q.slot !== r.h.slot).length + hits.length - rows.length;
    const ok = rows.filter(r => r.q.slot === r.h.slot); if (ok.length < 3) continue;
    const err = g => rms(centred(ok.map(r => g(r.q) - r.h.tr)));
    e.raw.push(err(q => q.dev)); e.grid.push(err(() => 0)); e.rand.push(err(() => (rnd() - .5) * .028)); e.y80.push(err(q => G.clean(q, .8))); e.y100.push(err(q => G.clean(q, 1)));
  }
  const m = k => (e[k].reduce((a, x) => a + x, 0) / e[k].length).toFixed(1).padStart(6);
  const w = 100 * wrong / n; worstSlot = Math.max(worstSlot, w);
  console.log(pn.padEnd(9), fn.padEnd(9), bars, ' ', String(sd * 1000).padStart(3), String(lat * 1000).padStart(5), '|', w.toFixed(1).padStart(6), '     |', m('raw'), m('grid'), m('rand'), m('y80'), m('y100'));
}
console.log('worst wrong-slot rate', worstSlot.toFixed(1) + '%');

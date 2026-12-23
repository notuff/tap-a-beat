// Timing clean-up for tapped drum loops. No audio or page code in here,
// so the same file can run in a browser, an app or a test. Times are in seconds.
(function (root) {
  'use strict';

  const median = xs => {
    if (!xs.length) return 0;
    const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  // How far the whole take is shifted against the click (sound delay, reaction).
  // Tries every shift under half an eighth note and keeps the one where the
  // hits line up best with beats, eighths and the chosen grid.
  function findShift(times, beat, perBeat) {
    if (!times.length) return 0;
    const TAU = 2 * Math.PI, max = beat / 4 * 0.95, levels = [[beat, 0.5], [beat / perBeat, 1]];
    if (perBeat % 2 === 0) levels.push([beat / 2, 1]);
    let best = 0, bestScore = -Infinity;
    for (let off = -max; off <= max; off += 0.001) {
      let score = -0.1 * times.length * (off / 0.2) ** 2;
      for (const t of times) for (const [len, w] of levels) score += w * Math.cos(TAU * (t - off) / len);
      if (score > bestScore) { bestScore = score; best = off; }
    }
    return best;
  }

  // hits: [{drum, t, vel}] with t counted from the first beat of the loop.
  // Returns notes with a grid slot and dev: seconds late (+) or early (-).
  function analyse(hits, { bpm, bars, perBeat = 4, anchor = 'kick' }) {
    const beat = 60 / bpm, step = beat / perBeat, total = bars * 4 * perBeat;
    const shift = findShift(hits.map(h => h.t), beat, perBeat);
    let notes = [];
    for (const h of hits) {
      const t = h.t - shift, slot = Math.round(t / step);
      if (slot < 0 || slot > total) continue;
      notes.push({ drum: h.drum, vel: h.vel, slot, dev: t - slot * step });
    }
    // A hit on the very last line belongs to the first beat of the next round.
    notes = notes.filter(n => n.slot < total || !notes.some(o => o.slot === 0 && o.drum === n.drum))
      .map(n => ({ ...n, slot: n.slot % total }));
    // Measure everything against the kick, because only differences are audible.
    const ref = notes.filter(n => n.drum === anchor);
    const zero = median((ref.length > 1 ? ref : notes).map(n => n.dev));
    notes.forEach(n => { n.dev -= zero; });
    const wobble = addFeel(notes, perBeat);
    return { notes, wobble, shift: shift + zero, step, length: total * step };
  }

  // Average that ignores the pull of slips: anything further than 1.5 x the
  // usual wobble counts as exactly that far.
  function steadyMean(xs, wobble) {
    let m = median(xs);
    for (let i = 0; i < 4; i++) {
      m = xs.reduce((a, x) => a + m + Math.max(-1.5 * wobble, Math.min(1.5 * wobble, x - m)), 0) / xs.length;
    }
    return m;
  }

  // The habit: what repeats. First per drum, then per place in the beat, then
  // per place in the bar. "usual" is how big such a habit normally is. The
  // sloppier the take and the fewer the repeats, the less we believe it.
  const LEVELS = [
    { key: (n, pb) => n.drum, usual: 0.015 },
    { key: (n, pb) => n.drum + '/' + n.slot % pb, usual: 0.008 },
    { key: (n, pb) => n.drum + '|' + n.slot % (pb * 4), usual: 0.003 }
  ];
  const groupBy = (notes, key) => {
    const g = new Map();
    for (const n of notes) { const k = key(n); if (g.has(k)) g.get(k).push(n); else g.set(k, [n]); }
    return [...g.values()];
  };

  function addFeel(notes, perBeat) {
    const place = n => n.drum + '/' + n.slot % perBeat, off = [];
    for (const g of groupBy(notes, place)) {
      if (g.length < 2) continue;
      const m = median(g.map(n => n.dev)), few = Math.sqrt(g.length / (g.length - 1));
      g.forEach(n => off.push(Math.abs(n.dev - m) * few));
    }
    const wobble = Math.max(0.004, off.length ? 1.48 * median(off) : 0.02);
    notes.forEach(n => { n.feel = 0; });
    for (const { key, usual } of LEVELS) {
      for (const g of groupBy(notes, n => key(n, perBeat))) {
        const trust = usual ** 2 / (usual ** 2 + wobble ** 2 / g.length);
        const add = trust * steadyMean(g.map(n => n.dev - n.feel), wobble);
        g.forEach(n => { n.feel += add; });
      }
    }
    return wobble;
  }
  // tidy 0 = as played, 1 = only the habit is left.
  const clean = (n, tidy) => n.feel + (1 - tidy) * (n.dev - n.feel);

  root.Groove = { analyse, clean, findShift, median };
})(typeof globalThis !== 'undefined' ? globalThis : this);

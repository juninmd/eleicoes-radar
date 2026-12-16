const EPS = 0.5;
export const logit = (p) => Math.log(p / (1 - p));
export const logistic = (x) => 1 / (1 + Math.exp(-x));
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const firstRoundVotes = (c) => c.a + c.b + c.o;
export const leanOf = (c) => logit((c.a + EPS) / (c.a + c.b + 2 * EPS));
export const othersShare = (c) => {
  const t = firstRoundVotes(c);
  return t > 0 ? c.o / t : 0;
};
export function cityShare(c, alpha, { kappa, eta }) {
  return logistic(alpha + (kappa + eta * othersShare(c)) * leanOf(c));
}
export function raceShare(cities, alpha, p) {
  let num = 0, den = 0;
  for (const c of cities) {
    const w = firstRoundVotes(c);
    num += w * cityShare(c, alpha, p);
    den += w;
  }
  return den > 0 ? num / den : 0.5;
}
export const ALPHA_MAX = 6;
export function solveAlpha(cities, target, p) {
  const w = cities.map(firstRoundVotes);
  const k = cities.map((c) => (p.kappa + p.eta * othersShare(c)) * leanOf(c));
  const share = (alpha) => {
    let num = 0, den = 0;
    for (let i = 0;i < k.length; i++) {
      num += w[i] * logistic(alpha + k[i]);
      den += w[i];
    }
    return den > 0 ? num / den : 0.5;
  };
  const lo0 = share(-ALPHA_MAX), hi0 = share(ALPHA_MAX);
  if (target <= lo0)
    return { alpha: -ALPHA_MAX, limitado: target < lo0 - 0.000000001 };
  if (target >= hi0)
    return { alpha: ALPHA_MAX, limitado: target > hi0 + 0.000000001 };
  let lo = -ALPHA_MAX, hi = ALPHA_MAX;
  for (let i = 0;i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (share(mid) < target)
      lo = mid;
    else
      hi = mid;
  }
  return { alpha: (lo + hi) / 2, limitado: false };
}
export function estimate(cities, alpha, p) {
  return cities.map((c) => {
    const votes = firstRoundVotes(c) * p.ratio;
    const shareA = cityShare(c, alpha, p);
    return { shareA, votesA: votes * shareA, votesB: votes * (1 - shareA), votes };
  });
}
export const alvoValido = (x) => clamp(x, 0.05, 0.95);

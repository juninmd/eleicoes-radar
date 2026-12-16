import { pp } from "./prev.js";
const MIN_MEDIA = 0.03;
export function comparar(c, prev) {
  if (!prev || prev.fonte !== "pesquisas" || typeof prev.media !== "number")
    return null;
  const band = Number.isFinite(prev.lo) && Number.isFinite(prev.hi);
  return { media: prev.media, lo: prev.lo, hi: prev.hi, diff: c.pct - prev.media, dentro: band ? c.pct >= prev.lo && c.pct <= prev.hi : null };
}
export function delta(diff) {
  if (Math.abs(diff) < 0.0005)
    return { seta: "▬", txt: "0,0 p.p.", sr: "igual à média das pesquisas" };
  const up = diff > 0;
  return { seta: up ? "▲" : "▼", txt: `${pp(diff)} p.p.`, sr: `${pp(diff)} pontos percentuais ${up ? "acima" : "abaixo"} da média das pesquisas` };
}
export function resumoFaixa(cmps) {
  const rel = cmps.filter((x) => x.media >= MIN_MEDIA && x.dentro !== null);
  return rel.length ? { dentro: rel.filter((x) => x.dentro).length, total: rel.length } : null;
}

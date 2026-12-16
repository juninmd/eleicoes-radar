import { epochDe } from "./apuracao-ritmo.js";
export const nivelDe = (p) => p < 0.6 ? "aberta" : p < 0.8 ? "leve" : p < 0.95 ? "clara" : "ampla";
export const NIVEL_TXT = { aberta: "Disputa aberta", leve: "Leve vantagem", clara: "Vantagem clara", ampla: "Vantagem ampla" };
const pesquisaDe = (p) => p && p.fonte === "pesquisas" && typeof p.media === "number" && Number.isFinite(p.media) ? { media: p.media, ...Number.isFinite(p.lo) && Number.isFinite(p.hi) ? { lo: p.lo, hi: p.hi } : {} } : null;
function montar(base, x, y) {
  const [favorito, outro] = y.chance > x.chance ? [y, x] : [x, y];
  return { ...base, favorito, outro, nivel: nivelDe(favorito.chance) };
}
export function deProjecao(l, prev) {
  const a = l?.analise;
  if (!l || !a || !(a.base.validos > 0))
    return null;
  const lado = (id) => ({
    id,
    nome: l.nomes[id]?.nome ?? id,
    partido: l.nomes[id]?.partido ?? "",
    chance: a.sim.frente[id] ?? 0,
    pesquisa: pesquisaDe(prev(id)),
    apuracao: a.base.validos > 0 ? (a.base.contados[id] ?? 0) / a.base.validos : null,
    mc: a.sim.faixa[id] ?? [0, 0, 0]
  });
  const total = a.base.validos + a.base.restante;
  return montar({
    turno: 1,
    n: a.sim.n,
    contados: total > 0 ? a.base.validos / total : 0,
    apurados: a.base.validos,
    faltam: a.base.restante,
    decideNoPrimeiro: (a.sim.p1turno[a.a] ?? 0) + (a.sim.p1turno[a.b2] ?? 0),
    segundoTurno: a.sim.segundoTurno,
    defasadas: l.defasadas
  }, lado(a.a), lado(a.b2));
}
export function deChance(l, a, b) {
  const c = l?.chance;
  if (!l || !c)
    return null;
  const nA = l.partes.reduce((s, p) => s + p.a, 0), nB = l.partes.reduce((s, p) => s + p.b, 0);
  const ap = nA + nB > 0 ? nA / (nA + nB) : null;
  const [lo, med, hi] = c.faixa;
  const ancora = l.ancora;
  return montar({
    turno: 2,
    n: c.n,
    contados: c.contados,
    apurados: nA + nB,
    faltam: l.partes.reduce((s, p) => s + p.restante, 0),
    decideNoPrimeiro: null,
    segundoTurno: null,
    defasadas: []
  }, { id: a.id, nome: a.nome, partido: a.partido, chance: c.a, pesquisa: ancora === null ? null : { media: ancora }, apuracao: ap, mc: [lo, med, hi] }, { id: b.id, nome: b.nome, partido: b.partido, chance: c.b, pesquisa: ancora === null ? null : { media: 1 - ancora }, apuracao: ap === null ? null : 1 - ap, mc: [1 - hi, 1 - med, 1 - lo] });
}
const MAX_PONTOS = 240;
export function registrarPrev(hist, p, arquivo) {
  const { favorito: f, outro: o } = p, ult = hist.at(-1);
  const t = epochDe(arquivo), hora = arquivo?.versao?.hora ?? "";
  const datado = Number.isFinite(t) && !!ult && Number.isFinite(ult.t);
  const igual = ult && (Number.isFinite(t) ? ult.t === t : ult.hora === hora);
  const velho = ult && (datado ? t < ult.t : hora < ult.hora);
  if (igual && ult.a === f.id && ult.b === o.id)
    return hist;
  if (velho)
    return hist;
  return [...hist, { hora, t, a: f.id, b: o.id, pa: f.chance }].slice(-MAX_PONTOS);
}
export const curva = (hist, p) => hist.filter((x) => x.a === p.favorito.id && x.b === p.outro.id || x.a === p.outro.id && x.b === p.favorito.id).map((x) => ({ hora: x.hora, p: x.a === p.favorito.id ? x.pa : 1 - x.pa }));

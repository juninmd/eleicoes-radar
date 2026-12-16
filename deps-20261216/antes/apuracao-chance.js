import { logit, logistic, raceShare, firstRoundVotes, solveAlpha, alvoValido } from "./municipio-modelo.js";
import { mulberry32, parteDe, restanteDe } from "./apuracao-projecao.js";
import { toCity } from "./apuracao-municipios.js";
const K = 0.05;
const SIGMA_ORDEM = 0.06;
const LOGIT_POR_PONTO = 4;
const clampP = (p) => Math.min(0.999, Math.max(0.001, p));
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
export function priores(arq, p, alpha, porUf) {
  const grupos = new Map;
  for (const c of arq.cidades) {
    const id = porUf ? c[2] : arq.uf;
    grupos.set(id, [...grupos.get(id) ?? [], toCity(c)]);
  }
  return Object.fromEntries([...grupos].map(([id, cs]) => [id, { prior: raceShare(cs, alpha, p), esperado: sum(cs.map(firstRoundVotes)) * p.ratio }]));
}
export const alphaDe = (arq, p, pesquisa) => pesquisa === null ? 0 : solveAlpha(arq.cidades.map(toCity), alvoValido(pesquisa), p).alpha;
export function sigmas(e, ancorado, partes) {
  const comum = ancorado ? 3 : e?.nacionalSemAncoraRmse ?? 5;
  const parte = partes > 1 ? e?.porTamanho.at(-1)?.rmse ?? 3 : 0;
  return { sigmaComum: comum / 100 * LOGIT_POR_PONTO, sigmaParte: parte / 100 * LOGIT_POR_PONTO };
}
export function partesDe(fontes, pri, idA, idB) {
  const vistos = new Set;
  const out = [];
  const geral = (() => {
    const v = sum(Object.values(pri).map((x) => x.esperado));
    return v > 0 ? sum(Object.values(pri).map((x) => x.prior * x.esperado)) / v : 0.5;
  })();
  for (const [id, d] of fontes) {
    vistos.add(id);
    const pr = pri[id] ?? { prior: geral, esperado: 0 };
    const a = d?.candidatos.find((c) => c.id === idA)?.votos ?? 0, b = d?.candidatos.find((c) => c.id === idB)?.votos ?? 0;
    out.push({ id, a, b, prior: pr.prior, esperado: pr.esperado, restante: a + b > 0 && d ? restanteDe(parteDe(id, d)) : pr.esperado });
  }
  for (const [id, pr] of Object.entries(pri))
    if (!vistos.has(id))
      out.push({ id, a: 0, b: 0, prior: pr.prior, esperado: pr.esperado, restante: pr.esperado });
  return out;
}
export function chance(partes, { sigmaComum, sigmaParte, n = 2000, semente = 7 }) {
  const V = sum(partes.map((p) => p.esperado));
  const C = sum(partes.map((p) => p.a + p.b));
  const R = sum(partes.map((p) => p.restante));
  if (!(C + R > 0))
    return null;
  const obs = partes.filter((p) => p.a + p.b > 0);
  const bruto = C > 0 ? sum(obs.map((p) => (p.a + p.b) * (logit(clampP(p.a / (p.a + p.b))) - logit(clampP(p.prior))))) / C : 0;
  const peso = C > 0 ? C / (C + K * Math.max(V, C)) : 0;
  const delta = peso * bruto;
  const sigmaNu = Math.sqrt(sigmaComum ** 2 * (1 - peso) + (C > 0 ? SIGMA_ORDEM ** 2 : 0));
  const vivos = partes.filter((p) => p.restante > 0).map((p) => {
    const q = p.a + p.b > 0 ? (p.a + p.b) / (p.a + p.b + p.restante) : 0;
    const proprio = q > 0 ? logit(clampP(p.a / (p.a + p.b))) : 0;
    return { r: p.restante, centro: q * proprio + (1 - q) * (logit(clampP(p.prior)) + delta), sigma: sigmaParte * (1 - q) };
  });
  const contA = sum(partes.map((p) => p.a));
  const rnd = mulberry32(semente);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const shares = [];
  let ganhaA = 0, ganhaB = 0;
  for (let i = 0;i < n; i++) {
    const nu = sigmaNu * normal();
    const escala = Math.exp(0.03 * normal());
    let A = contA, T = C;
    for (const p of vivos) {
      const r = p.r * escala;
      A += r * logistic(p.centro + nu + p.sigma * normal());
      T += r;
    }
    const s = T > 0 ? A / T : 0.5;
    shares.push(s);
    if (s > 0.5)
      ganhaA++;
    else if (s < 0.5)
      ganhaB++;
  }
  shares.sort((x, y) => x - y);
  const q = (p) => shares[Math.floor(p * (shares.length - 1))];
  const previa = V > 0 ? sum(partes.map((p) => p.esperado * p.prior)) / V : 0.5;
  const comDesvio = V > 0 ? sum(partes.map((p) => p.esperado * logistic(logit(clampP(p.prior)) + delta))) / V : previa;
  return { a: ganhaA / n, b: ganhaB / n, empate: (n - ganhaA - ganhaB) / n, faixa: [q(0.05), q(0.5), q(0.95)], previa, desvio: comDesvio - previa, peso, contados: C + R > 0 ? C / (C + R) : 0, n };
}
export function createChance() {
  const pri = new Map;
  let memo = null;
  return {
    ler({ params, erros, arq, fontes, idA, idB, ancora }) {
      const k = `${arq.cargo}|${arq.uf}|${ancora}`;
      let pr = pri.get(k);
      if (!pr) {
        pr = priores(arq, params, alphaDe(arq, params, ancora), arq.cargo === "Presidente");
        pri.set(k, pr);
      }
      const partes = partesDe(fontes, pr, idA, idB);
      const s = sigmas(erros, ancora !== null, partes.length);
      const chave = JSON.stringify([s, idA, idB, partes.map((x) => [x.id, x.a, x.b, Math.round(x.restante)])]);
      if (memo?.chave !== chave)
        memo = { chave, valor: chance(partes, s) };
      return { chance: memo.valor, partes, ancora, erros };
    }
  };
}

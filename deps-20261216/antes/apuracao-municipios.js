import { alvoValido, estimate, raceShare, solveAlpha } from "./municipio-modelo.js";
const norm = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
export function margemDe(votos, e) {
  if (!e)
    return NaN;
  for (const t of e.porTamanho)
    if (votos <= (t.ate ?? 1 / 0))
      return t.rmse;
  return e.cidade;
}
export const toCity = (c) => ({ a: c[3], b: c[4], o: c[5] });
export function alvoDe(c) {
  return c.modo === "neutro" ? null : alvoValido(c.alvo);
}
export function analisar(arq, p, cenario, filtro, erros) {
  const cities = arq.cidades.map(toCity);
  const alvo = alvoDe(cenario);
  const { alpha, limitado } = alvo === null ? { alpha: 0, limitado: false } : solveAlpha(cities, alvo, p);
  const est = estimate(cities, alpha, p);
  let votosA = 0, votosB = 0, aFrente = 0, bFrente = 0, empate = 0;
  const uf = new Map;
  const todas = arq.cidades.map((c, i) => {
    const e = est[i], city = cities[i];
    votosA += e.votesA;
    votosB += e.votesB;
    if (e.shareA > 0.5)
      aFrente++;
    else if (e.shareA < 0.5)
      bFrente++;
    else
      empate++;
    const u = uf.get(c[2]) ?? { votos: 0, a: 0, cidades: 0 };
    u.votos += e.votes;
    u.a += e.votesA;
    u.cidades++;
    uf.set(c[2], u);
    const tot = city.a + city.b + city.o;
    return { cod: c[0], nome: c[1], uf: c[2], votos: e.votes, a: e.votesA, b: e.votesB, shareA: e.shareA, pm: margemDe(e.votes, erros), a1: tot > 0 ? city.a / tot : 0, b1: tot > 0 ? city.b / tot : 0 };
  });
  const q = norm(filtro.busca);
  const sel = todas.filter((c) => (!filtro.uf || c.uf === filtro.uf) && (!q || norm(c.nome).includes(q))).sort((x, y) => y.votos - x.votos || x.nome.localeCompare(y.nome, "pt-BR"));
  const votos = votosA + votosB;
  return {
    alpha,
    limitado,
    shareA: votos > 0 ? votosA / votos : 0.5,
    votosA,
    votosB,
    votos,
    aFrente,
    bFrente,
    empate,
    porUf: [...uf].map(([u, v]) => ({ uf: u, votos: v.votos, shareA: v.votos > 0 ? v.a / v.votos : 0.5, cidades: v.cidades })).sort((x, y) => y.votos - x.votos),
    cidades: sel,
    total: sel.length
  };
}
export function shareNeutro(arq, p) {
  return raceShare(arq.cidades.map(toCity), 0, p);
}
export function pesquisaDoPar(confrontos, a, b) {
  for (const m of confrontos ?? []) {
    if (m.a === a && m.b === b)
      return m.qa;
    if (m.a === b && m.b === a)
      return 1 - m.qa;
  }
  return null;
}

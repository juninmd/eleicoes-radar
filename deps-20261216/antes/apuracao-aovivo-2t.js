import { pesquisaDoPar } from "./apuracao-municipios.js";
import { parteDe, restanteDe } from "./apuracao-projecao.js";
import { avancoDe } from "./apuracao-nacional.js";
const finalista = (c) => ({ id: c.id, nome: c.nome, partido: c.partido });
const fin = (x) => Number.isFinite(x);
export function parDe(d, confrontos) {
  const [x, y] = d?.candidatos ?? [];
  if (!x || !y || !x.id || !y.id || x.id === y.id)
    return null;
  const qa = pesquisaDoPar(confrontos, x.id, y.id);
  const troca = qa !== null ? qa < 0.5 : x.id > y.id;
  return troca ? { a: finalista(y), b: finalista(x) } : { a: finalista(x), b: finalista(y) };
}
export function pesquisas2t(corrida, par, d) {
  const vistos = new Set;
  const linhas = [];
  const ordem = [...corrida?.segundoTurno ?? []].sort((x, y) => (y.fim ?? "").localeCompare(x.fim ?? ""));
  for (const p of ordem) {
    const a = p.votos?.[par.a.id], b = p.votos?.[par.b.id];
    if (typeof a !== "number" || typeof b !== "number" || !fin(a) || !fin(b) || a + b <= 0 || vistos.has(p.instituto))
      continue;
    vistos.add(p.instituto);
    linhas.push({ instituto: p.instituto, fim: p.fim, amostra: p.amostra ?? null, margem: p.margem ?? null, a, b, indecisos: p.indecisos ?? null, qa: a / (a + b) });
  }
  const media = pesquisaDoPar(corrida?.confrontos, par.a.id, par.b.id);
  const conf = corrida?.confrontos?.find((m) => m.a === par.a.id && m.b === par.b.id || m.a === par.b.id && m.b === par.a.id);
  if (!linhas.length && media === null)
    return null;
  const va = d?.candidatos.find((c) => c.id === par.a.id)?.votos ?? 0, vb = d?.candidatos.find((c) => c.id === par.b.id)?.votos ?? 0;
  const atual = va + vb > 0 ? va / (va + vb) : null;
  return { linhas, media, nMedia: conf?.n ?? null, atual, dif: atual !== null && media !== null ? atual - media : null, concluida: d?.fase === "concluida" };
}
export function dominio2t(p) {
  const v = [...p.linhas.map((l) => l.qa), p.media, p.atual].filter((x) => typeof x === "number" && fin(x));
  const meia = Math.min(0.5, Math.max(0.04, Math.ceil((Math.max(0, ...v.map((x) => Math.abs(x - 0.5))) + 0.01) / 0.01) * 0.01));
  return [0.5 - meia, 0.5 + meia];
}
export function caminho(p) {
  if (!p || p.turno !== 2 || !(p.faltam > 0) || !(p.apurados > 0))
    return null;
  const { favorito: f, outro: o } = p;
  if (f.apuracao === null || o.apuracao === null || f.apuracao === o.apuracao)
    return null;
  const [frente, atras] = f.apuracao > o.apuracao ? [f, o] : [o, f];
  const { apurados: V, faltam: F } = p, tem = atras.apuracao;
  const precisa = (0.5 * (V + F) - V * tem) / F;
  const resto = ((V + F) * atras.mc[1] - V * tem) / F;
  return { atras, frente, tem, precisa, alcancavel: precisa <= 1, esperado: fin(resto) ? Math.min(1, Math.max(0, resto)) : null, faltam: F, apurados: V };
}
export function numeros(d) {
  if (!d || d.fase === "aguardando" || !(d.votos.total > 0))
    return null;
  const [x, y] = d.candidatos;
  const ap = d.eleitorado.apurado;
  return {
    diferenca: x && y ? x.votos - y.votos : 0,
    lider: x && x.votos > (y?.votos ?? 0) ? x : null,
    validos: d.votos.validos,
    brancos: d.votos.brancos,
    nulos: d.votos.nulos,
    brancosPct: d.votos.brancos / d.votos.total,
    nulosPct: d.votos.nulos / d.votos.total,
    abstencaoPct: ap > 0 ? d.eleitorado.abstencao / ap : 0,
    comparecimentoPct: ap > 0 ? d.eleitorado.comparecimento / ap : 0,
    secoesFaltam: Math.max(0, d.secoes.total - d.secoes.totalizadas),
    avanco: avancoDe(d.secoes),
    concluida: d.fase === "concluida",
    candidatos: d.candidatos.length
  };
}
const semVotos = (s) => s.dados ? "aguardando" : s.status === "ausente" ? "sem-arquivo" : s.status === "erro" ? "erro" : s.status === "carregando" ? "carregando" : "aguardando";
export function ondeFalta(nac, esperado = {}) {
  const ufs = Object.entries(nac?.ufs ?? {});
  if (!nac || !ufs.length)
    return null;
  const linhas = ufs.map(([uf, u]) => {
    const d = u.dados;
    const contou = !!d && d.fase !== "aguardando" && (d.candidatos[0]?.votos ?? 0) > 0;
    const defasada = u.status === "erro" || u.status === "ausente";
    if (!d || !contou)
      return { uf, faltam: Math.max(0, esperado[uf] ?? 0), avanco: d ? avancoDe(d.secoes) : null, lider: null, segundo: null, margem: null, defasada, estimado: true, situacao: semVotos(u) };
    const [x, y] = d.candidatos;
    return { uf, faltam: restanteDe(parteDe(uf, d)), avanco: avancoDe(d.secoes), lider: x ?? null, segundo: y ?? null, margem: x && y ? x.pct - y.pct : null, defasada, estimado: false, situacao: "contando" };
  }).sort((x, y) => y.faltam - x.faltam || x.uf.localeCompare(y.uf));
  const por = new Map;
  for (const l of linhas)
    if (l.lider)
      por.set(l.lider.id, (por.get(l.lider.id) ?? 0) + 1);
  return {
    linhas,
    total: linhas.reduce((s, l) => s + l.faltam, 0),
    aguardando: linhas.filter((l) => !l.lider).length,
    defasadas: linhas.filter((l) => l.defasada).map((l) => l.uf),
    pronto: nac.ciclo >= 1,
    placar: [...por].map(([id, n]) => ({ id, n })).sort((x, y) => y.n - x.n || x.id.localeCompare(y.id))
  };
}
export const REGIOES = {
  AC: "Norte",
  AM: "Norte",
  AP: "Norte",
  PA: "Norte",
  RO: "Norte",
  RR: "Norte",
  TO: "Norte",
  AL: "Nordeste",
  BA: "Nordeste",
  CE: "Nordeste",
  MA: "Nordeste",
  PB: "Nordeste",
  PE: "Nordeste",
  PI: "Nordeste",
  RN: "Nordeste",
  SE: "Nordeste",
  DF: "Centro-Oeste",
  GO: "Centro-Oeste",
  MS: "Centro-Oeste",
  MT: "Centro-Oeste",
  ES: "Sudeste",
  MG: "Sudeste",
  RJ: "Sudeste",
  SP: "Sudeste",
  PR: "Sul",
  RS: "Sul",
  SC: "Sul",
  ZZ: "Exterior"
};
export function onda(nac, par) {
  if (!nac || !par)
    return null;
  const reg = new Map;
  let semVotos = 0;
  for (const [uf, u] of Object.entries(nac.ufs)) {
    const regiao = REGIOES[uf];
    const d = u.dados;
    const a = d?.candidatos.find((c) => c.id === par.a.id)?.votos ?? 0, b = d?.candidatos.find((c) => c.id === par.b.id)?.votos ?? 0;
    if (!regiao || !d || d.fase === "aguardando" || !(a + b > 0)) {
      if (regiao)
        semVotos++;
      continue;
    }
    const r = reg.get(regiao) ?? { a: 0, b: 0, falta: 0, apto: 0, apurado: 0, ufs: 0 };
    r.a += a;
    r.b += b;
    r.falta += restanteDe(parteDe(uf, d));
    r.apto += d.eleitorado.apto;
    r.apurado += Math.min(d.eleitorado.apto, d.eleitorado.apurado);
    r.ufs++;
    reg.set(regiao, r);
  }
  const A = [...reg.values()].reduce((s, r) => s + r.a, 0), B = [...reg.values()].reduce((s, r) => s + r.b, 0);
  const F = [...reg.values()].reduce((s, r) => s + r.falta, 0);
  if (!(A + B > 0) || !(F > 0))
    return null;
  const agora = A / (A + B);
  const linhas = [...reg].map(([regiao, r]) => {
    const qa = r.a / (r.a + r.b);
    return { regiao, faltam: r.falta, avanco: r.apto > 0 ? r.apurado / r.apto : 0, qa, efeito: r.falta * (qa - agora) / (A + B + F), ufs: r.ufs };
  }).filter((l) => l.faltam > 0).sort((x, y) => Math.abs(y.efeito) - Math.abs(x.efeito) || x.regiao.localeCompare(y.regiao));
  return { linhas, agora, final: agora + linhas.reduce((s, l) => s + l.efeito, 0), faltam: F, semVotos };
}

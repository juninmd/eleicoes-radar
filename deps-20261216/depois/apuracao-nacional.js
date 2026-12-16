import { decididos } from "./apuracao-eleito.js";
const TOP = 5;
export const avancoDe = ({ total, totalizadas }) => total <= 0 ? 0 : totalizadas >= total ? 1 : Math.floor(totalizadas / total * 1000) / 1000;
export function linhasUf(ufs, cargo) {
  return Object.entries(ufs).map(([uf, u]) => {
    const d = u.dados;
    if (!d)
      return { uf, cargo, status: u.status, erro: u.erro ?? null, defasada: false, fase: null, vagas: 1, secoes: null, avanco: null, lider: null, segundo: null, margem: null, top: [], dados: null, dec: new Set };
    const vagas = Math.max(1, d.cargo.vagas);
    const contou = d.fase !== "aguardando" && (d.candidatos[0]?.votos ?? 0) > 0;
    const ranking = contou ? d.candidatos : [];
    const ult = ranking[vagas - 1];
    const prox = ranking[vagas];
    return {
      uf,
      cargo,
      status: u.status,
      erro: u.erro ?? null,
      defasada: u.status === "erro" || u.status === "ausente",
      fase: d.fase,
      vagas,
      secoes: d.secoes,
      avanco: avancoDe(d.secoes),
      lider: ranking[0] ?? null,
      segundo: ranking[1] ?? null,
      margem: ult && prox ? ult.pct - prox.pct : null,
      top: ranking.slice(0, TOP),
      dados: d,
      dec: decididos(d, cargo, uf)
    };
  });
}
export function totalNacional(linhas) {
  const com = linhas.filter((l) => l.dados);
  const soma = new Map;
  const secoes = { total: 0, totalizadas: 0 };
  for (const l of com) {
    secoes.total += l.secoes.total;
    secoes.totalizadas += l.secoes.totalizadas;
    for (const c of l.dados.candidatos) {
      const x = soma.get(c.id) ?? { id: c.id, nome: c.nome, partido: c.partido, num: c.num, votos: 0 };
      x.votos += c.votos;
      soma.set(c.id, x);
    }
  }
  const votos = [...soma.values()].reduce((a, c) => a + c.votos, 0);
  const candidatos = votos > 0 ? [...soma.values()].sort((a, b) => b.votos - a.votos).map((c) => ({ ...c, pct: c.votos / votos })) : [];
  const completo = com.length === linhas.length && com.length > 0 && com.every((l) => l.fase === "concluida");
  const fase = !com.length ? null : secoes.totalizadas === 0 ? "aguardando" : completo ? "concluida" : "parcial";
  return { candidatos, secoes, cobertura: { com: com.length, de: linhas.length }, fase };
}
export function createCores(palette, resto) {
  const usadas = new Map;
  const cor = (key) => {
    if (!usadas.has(key))
      usadas.set(key, resto !== undefined && usadas.size >= palette.length ? resto : palette[usadas.size % palette.length]);
    return usadas.get(key);
  };
  cor.resto = resto;
  return cor;
}
export function fixarCores(cor, candidatos) {
  const n = (c) => {
    const v = parseInt(c.num, 10);
    return Number.isFinite(v) ? v : 1 / 0;
  };
  for (const c of [...candidatos].sort((a, b) => n(a) < n(b) ? -1 : n(a) > n(b) ? 1 : 0))
    cor(c.partido);
}
export function contraPesquisa(linha, corrida) {
  const polls = corrida?.lideres ?? [];
  if (!polls.length)
    return { situacao: "sem-pesquisa", pesquisa: null, n: 1, lista: [] };
  if (!linha.lider)
    return { situacao: "sem-apuracao", pesquisa: polls[0], n: 1, lista: [polls[0]] };
  const n = Math.min(linha.vagas, polls.length);
  const contagem = new Set(linha.top.slice(0, n).map((c) => c.id));
  const lista = polls.slice(0, n);
  const igual = contagem.size === n && lista.every((p) => contagem.has(p.sq));
  return { situacao: igual ? "igual" : "diverge", pesquisa: polls[0], n, lista };
}
export const rotulosComp = (n) => n > 1 ? { igual: "mesmos nomes", dif: "nomes diferentes", onde: ` nos ${n} primeiros lugares` } : { igual: "mesmo líder", dif: "líder diferente", onde: "" };

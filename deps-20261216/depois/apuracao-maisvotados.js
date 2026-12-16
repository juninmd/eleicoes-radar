import { UFS } from "./apuracao-uf.js";
export const LIMITE_INICIAL = 10;
export const LIMITE_MAXIMO = 30;
export function maisVotados(linhas, limite) {
  const todos = [];
  for (const l of linhas) {
    if (!l.dados)
      continue;
    for (const c of l.dados.candidatos) {
      if (c.votos > 0)
        todos.push({ id: c.id, nome: c.nome, partido: c.partido, uf: l.uf, votos: c.votos, pct: c.pct, situacao: c.situacao, destaque: c.destaque });
    }
  }
  todos.sort((a, b) => b.votos - a.votos || a.nome.localeCompare(b.nome, "pt-BR") || a.id.localeCompare(b.id));
  return todos.slice(0, Math.max(0, limite));
}
export function resumoArquivos(linhas, de = UFS.length) {
  const lidos = linhas.filter((l) => l.dados).length;
  const desatualizados = linhas.filter((l) => l.dados && l.defasada).length;
  const concluidos = linhas.filter((l) => l.dados?.fase === "concluida").length;
  return { lidos, desatualizados, de, definitivo: lidos === de && desatualizados === 0 && concluidos === de };
}

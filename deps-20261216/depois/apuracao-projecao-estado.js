import { analise, medir, parteDe } from "./apuracao-projecao.js";
const comNumeros = (d) => d && d.fase !== "aguardando" && d.eleitorado?.apurado > 0 && d.votos?.validos > 0;
export function createProjecao() {
  let mem = null;
  let assinatura = null;
  let ultimo = null;
  return {
    reiniciar() {
      mem = null;
      assinatura = null;
      ultimo = null;
    },
    ler(fontes) {
      const ativas = fontes.filter(([, d]) => comNumeros(d));
      const partes = ativas.map(([id, d]) => parteDe(id, d));
      const defasadas = ativas.filter(([, , velha]) => velha).map(([id]) => id);
      const chave = `${partes.map((p) => `${p.id}:${p.versao}:${p.validos}`).join("|")}#${defasadas.join(",")}`;
      if (ultimo && chave === assinatura)
        return ultimo;
      mem = medir(mem, partes);
      const atuais = partes.map((p) => mem?.ultimo?.[p.id] ?? p);
      const nomes = {};
      for (const [, d] of ativas)
        for (const c of d.candidatos)
          nomes[c.id] ??= { nome: c.nome, partido: c.partido };
      assinatura = chave;
      ultimo = { analise: analise(atuais, mem), partes: atuais, nomes, defasadas };
      return ultimo;
    }
  };
}

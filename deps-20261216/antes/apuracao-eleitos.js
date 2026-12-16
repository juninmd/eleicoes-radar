import { h, int, pct, titleName } from "./format.js";
import { avancoDe } from "./apuracao-nacional.js";
import { epochDe } from "./apuracao-ritmo.js";
import { decididos, eleitoTse } from "./apuracao-eleito.js";
const MOSTRAR = 40;
export const vazio = () => ({ itens: [], chave: "", vistos: new Set, vagas: 0, primeira: true });
export function atualizar(est, d, { cargo, uf }) {
  if (!d || d.fase === "aguardando" || !(d.secoes?.totalizadas > 0))
    return est;
  const chave = `${d.versao.data} ${d.versao.hora}`;
  if (chave.trim() && chave === est.chave)
    return est;
  const dec = decididos(d, cargo, uf);
  const hora = d.versao.hora.slice(0, 5);
  const t = epochDe(d);
  const avanco = avancoDe(d.secoes);
  const vistos = new Set(est.vistos);
  const novos = [];
  for (const c of d.candidatos) {
    const tipo = eleitoTse(c) ? "tse" : dec.has(c.id) && !c.situacao ? "radar" : null;
    if (!tipo)
      continue;
    const k = `${tipo}:${c.id}`;
    if (vistos.has(k))
      continue;
    vistos.add(k);
    novos.push({ id: c.id, nome: c.nome, partido: c.partido, hora, t, avanco, tipo, ja: est.primeira });
  }
  return { itens: [...novos, ...est.itens], chave, vistos, vagas: d.cargo?.vagas ?? est.vagas, primeira: false };
}
const lin = (e) => `<li class="${e.tipo}">
  <time>${h(e.hora)}</time>
  <span><b>${h(titleName(e.nome))}</b> <small>${h(e.partido)}</small>
    <em>${e.tipo === "tse" ? 'O TSE marcou "Eleito"' : "Matematicamente eleito (conta do Radar, não é a marcação do TSE)"}${e.ja ? " · já constava quando você abriu a aba" : ""} · com ${pct(Math.floor(e.avanco * 1000) / 1000, 1)} das seções</em></span></li>`;
export function renderEleitos(est, d, cargo) {
  if (!d || d.fase === "aguardando")
    return `<p class="empty">A linha do tempo aparece quando o TSE começar a totalizar seções.</p>`;
  const tse = est.itens.filter((e) => e.tipo === "tse").length;
  const vagas = d.cargo?.vagas || est.vagas;
  const resumo = vagas > 0 ? `<b>${int(tse)}</b> de ${int(vagas)} ${vagas === 1 ? "vaga" : "vagas"} com situação de eleito no TSE` : `<b>${int(tse)}</b> com situação de eleito no TSE`;
  const lista = est.itens.slice(0, MOSTRAR);
  return `<div class="apu-eleitos"><p class="exp-lead">${resumo}${est.itens.length > tse ? ` · ${int(est.itens.length - tse)} com a conta do Radar` : ""}.</p>
    ${lista.length ? `<ol class="apu-linha" aria-label="Quem foi eleito, do mais recente ao mais antigo">${lista.map(lin).join("")}</ol>
      ${est.itens.length > MOSTRAR ? `<p class="muted small">Mostrando os ${MOSTRAR} mais recentes de ${int(est.itens.length)}.</p>` : ""}` : `<p class="empty">Ninguém tem situação de eleito ainda${/^Deputado/.test(cargo) ? ": nos cargos proporcionais o TSE só marca depois de distribuir as vagas" : ""}. Esta linha preenche sozinha a cada arquivo novo do TSE.</p>`}
    <p class="muted small">Hora do arquivo do TSE, em Brasília. A linha só conhece o que chegou com esta aba aberta: quem já estava eleito ao abrir aparece com a hora do primeiro arquivo. Nada fica guardado ao fechar a aba.</p></div>`;
}

// "Como votou" in the dossier of a candidate who held a Câmara mandate: the nominal roll calls of data/camara/painel.json, with the party's
// orientation beside each vote. Context only, like agenda.json: it never enters the score and carries no good/bad colour or side label.
import { lerJson, type Ler } from "./ler-json.js";
import { preparar } from "./camara-dados.js";
import type { PainelCamara } from "../src/radar/camara/painel-tipos.js";

export interface LinhaVoto { id: string; data: string; texto: string; voto: string | null; orient: string | null; diverge: boolean }

const h = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const dataBr = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const VOTOS = ["Sim", "Não", "Abstenção", "Obstrução", "Outro"];

/** One row per roll call in the panel (newest first); `voto` is null where the deputy is not on the roll. */
export function votosDe(p: PainelCamara, depId: number): LinhaVoto[] {
  return p.votacoes.map((v) => {
    const l = preparar(p, v).linhas.find((x) => x.id === depId);
    const ref = v.prop ? `${v.prop.sigla} ${v.prop.numero}/${v.prop.ano}` : "";
    const resumo = (v.prop?.ementa || v.descricao).trim();
    return { id: v.id, data: v.data, texto: `${ref ? `${ref}: ` : ""}${resumo.length > 180 ? `${resumo.slice(0, 177)}…` : resumo}`, voto: l ? (VOTOS[l.voto] ?? "Outro") : null, orient: l?.orient ?? null, diverge: l?.seg === "diferente" };
  });
}

export const secaoVotos = (depId: number) => `<section id="d-votos" data-dep="${depId}"><h3>Como votou <small>(contexto, fora da nota)</small></h3><p class="muted" role="status">Carregando as votações…</p></section>`;

export function desenharVotos(linhas: LinhaVoto[], soDivergentes: boolean): string {
  const n = linhas.filter((l) => l.diverge).length;
  const lista = linhas.filter((l) => l.voto !== null && (!soDivergentes || l.diverge));
  const votou = linhas.filter((l) => l.voto !== null).length;
  return `<h3>Como votou <small>(contexto, fora da nota)</small></h3>
    <p class="muted">Votações nominais do Plenário coletadas pelo Radar: votou em ${votou} de ${linhas.length}. Voto contra a orientação do partido não é, por si, bom nem ruim. Não entra na nota e não recomenda voto.</p>
    <div class="cm-ctl" role="group" aria-label="Filtrar votações"><button type="button" class="ghost" data-votos-filtro="todas" aria-pressed="${!soDivergentes}">Todas (${votou})</button><button type="button" class="ghost" data-votos-filtro="diverge" aria-pressed="${soDivergentes}">Votou diferente do partido (${n})</button></div>
    ${lista.length ? `<ul class="votos-lista">${lista.map((l) => `<li><span class="muted small">${dataBr(l.data)}</span> ${h(l.texto)}<br><b>${h(l.voto!)}</b>${l.orient ? ` <span class="muted small">· orientação do partido: ${h(l.orient)}${l.diverge ? " (votou diferente)" : ""}</span>` : ""}</li>`).join("")}</ul>` : `<p class="muted">Nenhuma votação nesta seleção.</p>`}`;
}

let painel: Promise<PainelCamara> | null = null;
/** Fills the placeholder of the open dossier. The panel file is read once, only when a dossier with a mandate opens. */
export async function preencherVotos(raiz: HTMLElement, ler: Ler = lerJson): Promise<void> {
  const el = raiz.querySelector<HTMLElement>("#d-votos");
  if (!el) return;
  const dep = Number(el.dataset.dep);
  try {
    painel ??= ler<PainelCamara>("data/camara/painel.json").catch((e) => { painel = null; throw e; });
    const linhas = votosDe(await painel, dep);
    if (raiz.querySelector("#d-votos") !== el) return; // another dossier opened while the file loaded
    const pintar = (so: boolean) => { el.innerHTML = desenharVotos(linhas, so); };
    el.onclick = (e) => {
      const b = (e.target as Element).closest<HTMLElement>("[data-votos-filtro]");
      if (!b) return;
      const so = b.dataset.votosFiltro === "diverge";
      pintar(so);
      el.querySelector<HTMLElement>(`[data-votos-filtro="${so ? "diverge" : "todas"}"]`)?.focus();
    };
    pintar(false);
  } catch {
    el.innerHTML = `<h3>Como votou <small>(contexto, fora da nota)</small></h3><p class="muted">Não foi possível carregar as votações. Elas também estão na aba Câmara.</p>`;
  }
}

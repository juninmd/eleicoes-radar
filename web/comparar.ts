// Side-by-side comparison of candidacies: selection state, shareable #comparar= link and the table HTML.
// Pure (no DOM), so the rules and the neutral wording are tested without a page.
import { INDICATORS, score, type Weights } from "./score.js";
import { chance } from "./prev.js";
import { displayName, ELEICAO, h, int, money, moneyShort, pct, STATUS, titleName } from "./format.js";
import type { Candidatura } from "./types.js";

export const CMP_MAX = 4;

export function normalizeCmp(saved: unknown): string[] {
  if (!Array.isArray(saved)) return [];
  const out: string[] = [];
  for (const raw of saved) {
    if (typeof raw !== "string" && typeof raw !== "number") continue;
    const id = String(raw).trim();
    if (id && !out.includes(id)) out.push(id);
    if (out.length >= CMP_MAX) break;
  }
  return out;
}

export const isCompared = (ids: string[], id: string) => ids.includes(id);

export function toggleCmp(ids: string[], id: string, max = CMP_MAX): { ids: string[]; cheio: boolean } {
  if (!id) return { ids, cheio: false };
  if (ids.includes(id)) return { ids: ids.filter((x) => x !== id), cheio: false };
  if (ids.length >= max) return { ids, cheio: true };
  return { ids: [...ids, id], cheio: false };
}

// Shareable deep link: #comparar=<id>,<id>[,<id>,<id>][&uf=SP]. Malformed hashes read as "no link", never throw.
export interface CmpLink { ids: string[]; uf?: string }
const CMP_LINK = /^#comparar=(\d{1,20}(?:,\d{1,20}){0,3})(?:&uf=([A-Za-z]{2}))?$/;

export function parseCmpLink(hash: string): CmpLink | null {
  const m = CMP_LINK.exec(hash);
  if (!m?.[1]) return null;
  const ids = normalizeCmp(m[1].split(","));
  if (ids.length === 0) return null;
  const uf = m[2]?.toUpperCase();
  return uf && uf !== "BR" ? { ids, uf } : { ids };
}

export const cmpHash = (ids: string[], uf: string) => `#comparar=${ids.map(encodeURIComponent).join(",")}&uf=${encodeURIComponent(uf)}`;
export const isCmpHash = (hash: string) => hash.startsWith("#comparar=");

type Avatar = (c: Candidatura, size: string) => string;

const idade = (nasc: string | null | undefined) => {
  if (!nasc) return null;
  const d = new Date(`${nasc}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  let a = ELEICAO.getFullYear() - d.getFullYear();
  if (ELEICAO < new Date(ELEICAO.getFullYear(), d.getMonth(), d.getDate())) a--;
  return a;
};

const semDado = `<span class="nd">sem dado</span>`;
const traco = `<span class="nd">–</span>`;
const valor = (v: string) => `<span class="cmp-val">${v}</span>`;

function indicadorCell(v: number | undefined) {
  if (typeof v !== "number") return semDado;
  const n = Math.round(v * 100);
  return `<span class="cmp-meter"><span class="meter"><span style="width:${Math.max(2, n)}%"></span></span><b>${n}</b></span>`;
}

function mandateCell(c: Candidatura, fn: (m: NonNullable<Candidatura["mandato"]>) => string | null) {
  if (!c.mandato) return traco;
  const v = fn(c.mandato);
  return v ? valor(v) : traco;
}

function linha(rotulo: string, cells: string[]) {
  return `<tr><th scope="row">${h(rotulo)}</th>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`;
}

function secao(titulo: string, n: number) {
  return `<tr class="cmp-sec"><th colspan="${n + 1}" scope="colgroup">${h(titulo)}</th></tr>`;
}

export function compararHtml(cands: Candidatura[], weights: Weights, avatar: Avatar): string {
  if (cands.length === 0) return `<p class="cmp-note">Selecione ao menos duas candidaturas para comparar.</p>`;
  const n = cands.length;
  const scored = cands.map((c) => ({ c, s: score(c.ind, weights) }));

  const cabecalho = scored.map(({ c, s }) => {
    const nome = displayName(c);
    return `<th scope="col">
      <div class="cmp-cand">
        <div class="cmp-who">
          ${avatar(c, "sm")}
          <span class="cmp-num">${h(c.num)}</span>
          <b>${h(nome)}</b>
          <small>${h(c.partido)} · ${h(c.cargo)} · ${h(c.uf)}</small>
        </div>
        <div class="cmp-nota"><b>${s.nota ?? "–"}</b><span class="muted">nota</span>
          <span class="ev" aria-hidden="true">${[0.01, 0.5, 0.99].map((t) => `<i class="${s.cobertura >= t ? "on" : ""}"></i>`).join("")}</span>
          <small>${pct(s.cobertura)} do peso com evidência</small>
        </div>
        <div class="cmp-acts">
          <button type="button" class="ghost" data-cmp-open="${h(c.id)}" aria-label="Abrir dossiê de ${h(nome)}">Abrir dossiê</button>
          <button type="button" class="ghost" data-cmp-remove="${h(c.id)}" aria-label="Remover ${h(nome)} da comparação">Remover</button>
        </div>
      </div>
    </th>`;
  }).join("");

  const blocos: string[] = [];

  const comIndicador = INDICATORS.filter(({ key }) => cands.some((c) => typeof c.ind[key] === "number"));
  if (comIndicador.length) {
    blocos.push(secao("Indicadores (0 a 100)", n));
    for (const ind of comIndicador) {
      blocos.push(`<tr><th scope="row">${h(ind.nome)}<small>${h(ind.fonte)}</small></th>${cands.map((c) => `<td>${indicadorCell(c.ind[ind.key])}</td>`).join("")}</tr>`);
    }
  }

  blocos.push(secao("Dinheiro da campanha", n));
  blocos.push(linha("Arrecadação total", cands.map((c) => valor(money(c.fin.total)))));
  blocos.push(linha("Fundos públicos", cands.map((c) => c.fin.total ? valor(`${pct(c.fin.publico / c.fin.total)} · ${money(c.fin.publico)}`) : traco)));
  blocos.push(linha("Doadores pessoa física", cands.map((c) => valor(int(c.fin.doadoresPF)))));
  blocos.push(linha("Maior fonte única", cands.map((c) => c.fin.total ? valor(pct(c.fin.maiorDoador)) : traco)));
  blocos.push(linha("Gastos contratados", cands.map((c) => valor(money(c.fin.gastos)))));
  if (cands.some((c) => c.fin.impuls > 0)) blocos.push(linha("Impulsionamento de conteúdo", cands.map((c) => valor(money(c.fin.impuls)))));

  if (cands.some((c) => c.mandato)) {
    blocos.push(secao("Mandato na Câmara (2023–2026)", n));
    blocos.push(linha("Mandato", cands.map((c) => c.mandato ? valor("Deputado federal") : `<span class="nd">sem mandato</span>`)));
    blocos.push(linha("Presença em votações", cands.map((c) => mandateCell(c, (m) => m.votos ? `${pct(m.votos.votou / m.votos.possiveis)} (${int(m.votos.votou)} de ${int(m.votos.possiveis)})` : null))));
    blocos.push(linha("Projetos próprios aprovados", cands.map((c) => mandateCell(c, (m) => m.projetos ? `${int(m.projetos.aprovadasCamara)} de ${int(m.projetos.autorPrincipal)} (${int(m.projetos.leis)} leis)` : null))));
    blocos.push(linha("Cota parlamentar por mês", cands.map((c) => mandateCell(c, (m) => m.cota ? `${moneyShort(m.cota.mediaMensal)} · ${int(m.cota.meses)} meses` : null))));
    blocos.push(linha("Votos alinhados ao partido", cands.map((c) => mandateCell(c, (m) => m.votos && m.votos.comparaveisPartido ? pct(m.votos.alinhadoPartido / m.votos.comparaveisPartido) : null))));
    blocos.push(linha("Emendas pagas", cands.map((c) => mandateCell(c, (m) => m.emendas ? `${moneyShort(m.emendas.pago)} de ${moneyShort(m.emendas.empenhado)} empenhados` : null))));
  }

  const temPrevisao = cands.some((c) => c.prev);
  if (temPrevisao) {
    blocos.push(secao("Expectativa", n));
    blocos.push(linha("Chance estimada", cands.map((c) => c.prev ? valor(chance(c.prev.p)) : traco)));
    blocos.push(linha("Média nas pesquisas", cands.map((c) => c.prev?.fonte === "pesquisas" && typeof c.prev.media === "number" ? valor(pct(c.prev.media, 1)) : traco)));
  }

  blocos.push(secao("Perfil e registro", n));
  blocos.push(linha("Situação", cands.map((c) => valor(h(c.perfil ? (STATUS[c.perfil.status]?.longo ?? c.perfil.status) : "não informada")))));
  blocos.push(linha("Idade no dia da eleição", cands.map((c) => {
    const a = idade(c.ficha?.nascimento ?? c.bio?.nascimento);
    return a === null ? traco : valor(`${a} anos`);
  })));
  blocos.push(linha("Ocupação declarada", cands.map((c) => c.ficha?.ocupacao ? valor(h(titleName(c.ficha.ocupacao))) : traco)));
  blocos.push(linha("Escolaridade", cands.map((c) => {
    const e = c.ficha?.instrucao ?? c.bio?.escolaridade;
    return e ? valor(h(titleName(e))) : traco;
  })));
  blocos.push(linha("Patrimônio declarado", cands.map((c) => c.patrimonio ? valor(moneyShort(c.patrimonio.total)) : traco)));
  blocos.push(linha("Situação do registro no TSE", cands.map((c) => {
    if (!c.motivos?.length) return valor("sem fundamento registrado");
    return `<span class="cmp-flag"><b>Para conferir:</b> ${c.motivos.map(h).join("; ")}. Não é condenação nem decisão final.</span>`;
  })));

  return `<div class="cmp-scroll"><table class="cmp-table">
    <caption class="sr">Comparação lado a lado de ${int(n)} candidaturas, com nota técnica pelos pesos atuais, indicadores, campanha, mandato e perfil</caption>
    <thead><tr><th scope="col"><span class="cmp-dim">Candidatura</span></th>${cabecalho}</tr></thead>
    <tbody>${blocos.join("")}</tbody>
  </table></div>
  <p class="cmp-note">A nota usa os pesos atuais e vale só para os indicadores com dado. “–” e “sem dado” indicam ausência de informação; indicadores sem dado em todas as candidaturas foram omitidos. Sem indicação de voto.</p>`;
}

// Map of the "Cidades" view: one dot per municipality, placed with the points of the Auditoria map (data/auditoria/mapa.json, projected like
// mapa-uf.json). Area = estimated valid votes; colour = who is ahead in the ESTIMATE; strength = size of that lead. It is the estimate of the
// table below drawn on a map, never a result, and it names nobody a winner.
import { h, int, titleName } from "./format.js";
import type { Cidade } from "./apuracao-municipios.js";
import type { Finalista } from "./apuracao-municipios.js";
import type { PontoMunicipio } from "./auditoria-tipos.js";
import type { UfMap } from "../src/radar/geo/uf-map";
import type { Cor } from "./apuracao-projecao-view.js";

export interface MapaCidades { pontos: PontoMunicipio[] | null | undefined; geo: UfMap | null | undefined; sel: string | null }

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const chave = (uf: string, nome: string) => `${uf}|${norm(nome)}`;
const pp = (x: number) => x.toFixed(1).replace(".", ",");
/** 0.35..1: a city at 50% is faint, one 20 p.p. ahead is full strength. */
export const forca = (shareA: number) => Math.round((0.35 + 0.65 * Math.min(1, Math.abs(shareA - 0.5) / 0.2)) * 100) / 100;
const raio = (votos: number, k: number) => (0.9 + Math.min(1, Math.sqrt(votos / 1.5e6)) * 8.1) * k;

/** Cities that have a point on the map, and how many do not (a name the two sources spell differently, or the exterior). */
export function posicionar(cidades: Cidade[], pontos: PontoMunicipio[]): { achadas: { c: Cidade; p: PontoMunicipio }[]; sem: number } {
  const por = new Map<string, PontoMunicipio>();
  for (const p of pontos) por.set(chave(p.uf, p.mun), p);
  const achadas: { c: Cidade; p: PontoMunicipio }[] = [];
  for (const c of cidades) { const p = por.get(chave(c.uf, c.nome)); if (p) achadas.push({ c, p }); }
  return { achadas, sem: cidades.length - achadas.length };
}

/** The viewBox, and how much to shrink the dots: zoomed on a state, dots drawn for the whole country would cover it. */
function enquadrar(geo: UfMap, ufSel: string, pts: PontoMunicipio[]): { vb: string; k: number } {
  const doUf = ufSel ? pts.filter((p) => p.uf === ufSel) : [];
  if (doUf.length < 2) return { vb: geo.viewBox.join(" "), k: 1 };
  const xs = doUf.map((p) => p.x), ys = doUf.map((p) => p.y), m = 12;
  const x0 = Math.min(...xs) - m, y0 = Math.min(...ys) - m, w = Math.max(...xs) + m - x0, hh = Math.max(...ys) + m - y0;
  return { vb: `${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${hh.toFixed(1)}`, k: Math.max(0.3, Math.min(1, Math.sqrt(w / geo.viewBox[2]!))) };
}

export function mapaCidades(cidades: Cidade[], m: MapaCidades, fa: Finalista, fb: Finalista, cor: Cor, ufSel: string): string {
  if (m.pontos === undefined || m.geo === undefined) return `<p class="muted small" role="status">Carregando o mapa…</p>`;
  if (!m.pontos || !m.geo) return `<p class="muted small">O mapa não está disponível agora (os pontos dos municípios vêm da aba Auditoria). A tabela abaixo tem os mesmos números.</p>`;
  const { achadas, sem } = posicionar(cidades, m.pontos);
  if (!achadas.length) return "";
  const q = enquadrar(m.geo, ufSel, m.pontos);
  const ca = cor(fa.partido), cb = cor(fb.partido), na = titleName(fa.nome), nb = titleName(fb.nome);
  const paths = Object.entries(m.geo.ufs).map(([uf, s]) => `<path class="au-uf" d="${h(s.d)}"><title>${h(uf)}</title></path>`).join("");
  const dots = [...achadas].sort((x, y) => y.c.votos - x.c.votos).map(({ c, p }) => {
    const cor1 = c.shareA > 0.5 ? ca : c.shareA < 0.5 ? cb : "var(--muted)";
    const quem = c.shareA > 0.5 ? na : c.shareA < 0.5 ? nb : "empate";
    return `<circle class="mun-pt" data-mun-pt="${h(c.cod)}" cx="${p.x}" cy="${p.y}" r="${raio(c.votos, q.k).toFixed(1)}" fill="${h(cor1)}" fill-opacity="${forca(c.shareA)}"${c.cod === m.sel ? ' stroke="currentColor" stroke-width="1.6"' : ""}><title>${h(titleName(c.nome))} (${h(c.uf)}): ${h(na)} ${pp(c.shareA * 100)}% · ${h(nb)} ${pp((1 - c.shareA) * 100)}% (estimativa; à frente: ${h(quem)})</title></circle>`;
  }).join("");
  const aFrente = achadas.filter(({ c }) => c.shareA > 0.5).length, bFrente = achadas.filter(({ c }) => c.shareA < 0.5).length;
  const s = m.sel ? achadas.find(({ c }) => c.cod === m.sel)?.c : null;
  const card = s
    ? `<p class="mun-sel" role="status"><b>${h(titleName(s.nome))}</b> (${h(s.uf)}) · ${int(Math.round(s.votos))} votos válidos estimados · ${h(na)} ${pp(s.shareA * 100)}% · ${h(nb)} ${pp((1 - s.shareA) * 100)}%${Number.isFinite(s.pm) ? ` (±${pp(s.pm)} p.p.)` : ""}</p>`
    : `<p class="muted small" role="status">Toque em um ponto para ver a estimativa da cidade.</p>`;
  return `<div class="mun-mapa">
    <svg class="au-svg au-mapa" viewBox="${q.vb}" role="img" aria-label="${h(`Mapa das estimativas por município: ${aFrente} municípios com ${na} à frente e ${bFrente} com ${nb} à frente. A tabela abaixo traz os mesmos números.`)}">${paths}${dots}</svg>
    <ul class="mun-tot-leg"><li><i class="key" style="background:${h(ca)}"></i><b>${h(na)}</b> à frente na estimativa</li><li><i class="key" style="background:${h(cb)}"></i><b>${h(nb)}</b> à frente na estimativa</li></ul>
    <p class="muted small">Cada ponto é um município: a área é o eleitorado estimado e a cor mais forte é a vantagem maior. É a estimativa do Radar, não o resultado.${sem ? ` ${int(sem)} município${sem === 1 ? " não tem" : "s não têm"} ponto no mapa e aparece${sem === 1 ? "" : "m"} só na tabela.` : ""}</p>
    ${card}
  </div>`;
}

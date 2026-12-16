export const TSE_BASE = "https://resultados.tse.jus.br/oficial/ele2026";
const CARGOS = { Presidente: 1, Governador: 3, Senador: 5, "Deputado Federal": 6, "Deputado Estadual": 7, "Deputado Distrital": 8 };
const eleicao = (cargo, turno = 1) => turno === 2 ? cargo === 1 ? 6258 : 6260 : cargo === 1 ? 6257 : 6259;
export const TEM_SEGUNDO_TURNO = new Set(["Presidente", "Governador"]);
export const turnoDe = (cargo, turno) => TEM_SEGUNDO_TURNO.has(cargo) ? turno : 1;
const pad = (n, w) => String(n).padStart(w, "0");
export function tseUrl(cargo, uf, base = TSE_BASE, turno = 1) {
  const sigla = String(uf).toLowerCase();
  if (!Object.hasOwn(CARGOS, cargo))
    throw new Error(`cargo desconhecido: ${cargo}`);
  const cd = CARGOS[cargo];
  if (!/^[a-z]{2}$/.test(sigla))
    throw new Error(`UF inválida: ${uf}`);
  return `${base}/${eleicao(cd, turno)}/dados/${sigla}/${sigla}-c${pad(cd, 4)}-e${pad(eleicao(cd, turno), 6)}-u.json`;
}
export function brNumber(v) {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}
const str = (v) => v === null || v === undefined ? "" : String(v);
const list = (v) => Array.isArray(v) ? v : [];
const share = (pvap) => Math.round(brNumber(pvap) * 100) / 1e4;
export function parseApuracao(json) {
  const file = json;
  const c = file?.carg?.[0];
  if (!c || typeof c !== "object" || !Array.isArray(c.agr))
    return null;
  const { s, e, v } = file;
  const candidatos = c.agr.flatMap((a) => list(a.par).flatMap((p) => list(p.cand).map((x) => ({
    id: str(x.sqcand),
    num: str(x.n),
    nome: str(x.nmu || x.nm),
    partido: str(p.sg),
    votos: brNumber(x.vap),
    pct: share(x.pvap),
    destaque: str(x.e).toLowerCase() === "s",
    situacao: str(x.st),
    seq: brNumber(x.seq),
    lista: str(a.com || a.nm)
  })))).sort((a, b) => b.votos - a.votos || a.seq - b.seq).map(({ seq, ...rest }) => rest);
  const secoes = { total: brNumber(s?.ts), totalizadas: brNumber(s?.st) };
  const votos = {
    total: brNumber(v?.tv),
    validos: brNumber(v?.vv != null && v.vv !== "" ? v.vv : v?.vvc),
    brancos: brNumber(v?.vb),
    nulos: brNumber(v?.tvn)
  };
  const fase = secoes.totalizadas === 0 && votos.total === 0 ? "aguardando" : secoes.total > 0 && secoes.totalizadas >= secoes.total ? "concluida" : "parcial";
  return {
    versao: { data: str(file.dg), hora: str(file.hg) },
    cargo: { codigo: str(c.cd), nome: str(c.nmn), vagas: brNumber(c.nv) },
    fase,
    secoes,
    eleitorado: { apto: brNumber(e?.te), apurado: brNumber(e?.est), comparecimento: brNumber(e?.c), abstencao: brNumber(e?.a) },
    votos,
    quociente: brNumber(c.qe) > 0 ? brNumber(c.qe) : null,
    candidatos,
    partidos: c.agr.map((a) => ({ nome: str(a.com || a.nm), vagas: brNumber(a.vag) }))
  };
}

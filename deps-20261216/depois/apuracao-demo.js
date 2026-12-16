import { registrar } from "./apuracao-graficos.js";
import { TILES } from "./apuracao-noite.js";
export const PASSOS = 60;
export const PASSO_INICIAL = 26;
const hora = (i, inicio) => {
  const m = inicio + i * 3;
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const logit = (p) => Math.log(p / (1 - p));
const logistica = (x) => 1 / (1 + Math.exp(-x));
const suave = (t) => {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
};
const hash = (s, sal) => {
  let h = 2166136261 ^ sal;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1e4 / 1e4;
};
const CORRIDA = [
  { nome: "HELENA CARDOSO", partido: "AUR", num: "12", ini: 0.245, fim: 0.382 },
  { nome: "RUI ALMEIDA", partido: "NOR", num: "33", ini: 0.345, fim: 0.369 },
  { nome: "MARTA VIEIRA", partido: "VER", num: "45", ini: 0.29, fim: 0.114 },
  { nome: "TADEU BRANDÃO", partido: "PRA", num: "27", ini: 0.04, fim: 0.079 },
  { nome: "IARA MONTENEGRO", partido: "LIT", num: "18", ini: 0.06, fim: 0.036 },
  { nome: "OTÁVIO PEIXE", partido: "CEN", num: "50", ini: 0.02, fim: 0.02 }
];
const VALIDOS = 6214880, SECOES = 94812;
const PAUSAS = new Set([17, 18, 44]);
const curva = (i) => i >= PASSOS - 1 ? 1 : 1 - Math.pow(1 - i / (PASSOS - 1), 1.8);
const avancoCorrida = (i) => PAUSAS.has(i) && i > 0 ? avancoCorrida(i - 1) : curva(i);
function arquivo(cargo, i, cands, secoes, apto, p, inicio, validos) {
  const fase = secoes.totalizadas === 0 ? "aguardando" : secoes.totalizadas >= secoes.total ? "concluida" : "parcial";
  return {
    versao: { data: "simulação", hora: hora(i, inicio) },
    cargo: { codigo: cargo.codigo, nome: cargo.nome, vagas: 1 },
    fase,
    secoes,
    eleitorado: { apto, apurado: Math.round(apto * p), comparecimento: Math.round(apto * p * 0.78), abstencao: Math.round(apto * p * 0.22) },
    votos: { total: Math.round(validos * 1.08), validos, brancos: Math.round(validos * 0.03), nulos: Math.round(validos * 0.05) },
    quociente: null,
    candidatos: cands,
    partidos: []
  };
}
const memoCorrida = [];
export function quadroCorrida(i) {
  const k = Math.min(PASSOS - 1, Math.max(0, i));
  if (memoCorrida[k])
    return memoCorrida[k];
  const p = avancoCorrida(k);
  const validos = Math.round(VALIDOS * p);
  const brutos = CORRIDA.map((c, n) => ({ c, n, votos: Math.round(validos * (c.fim + (c.ini - c.fim) * (1 - p))) }));
  const total = brutos.reduce((s, x) => s + x.votos, 0) || 1;
  const ordem = [...brutos].sort((a, b) => b.votos - a.votos);
  const cands = ordem.map((x, pos) => {
    const final = k === PASSOS - 1 && pos < 2;
    return { id: `sim-c${x.n}`, num: x.c.num, nome: x.c.nome, partido: x.c.partido, votos: x.votos, pct: x.votos / total, destaque: final, situacao: final ? "2º turno" : "", lista: x.c.partido };
  });
  const quadro = arquivo({ codigo: "3", nome: "Governador" }, k, cands, { total: SECOES, totalizadas: Math.floor(p * SECOES) }, 8100000, p, 17 * 60 + 30, validos);
  memoCorrida[k] = quadro;
  return quadro;
}
export const horaCorrida = (i) => hora(i, 17 * 60 + 30);
export function histCorrida(i) {
  let h = [];
  for (let k = 1;k <= Math.min(i, PASSOS - 1); k++)
    h = registrar(h, quadroCorrida(k));
  return h;
}
const ELEITORADO = { AC: 0.6, RO: 1.2, AM: 2.7, RR: 0.4, PA: 6.2, AP: 0.6, MA: 5, CE: 6.8, RN: 2.6, MT: 2.7, TO: 1.1, PI: 2.5, PE: 7.2, PB: 3.2, MS: 2, GO: 5, BA: 11, AL: 2.3, SE: 1.7, SP: 34.6, DF: 2.2, MG: 16.3, ES: 2.9, PR: 8.5, SC: 5.7, RJ: 12.8, RS: 8.5 };
const FINALISTAS = [
  { id: "sim-a", nome: "HELENA CARDOSO", partido: "AUR", num: "12" },
  { id: "sim-b", nome: "RUI ALMEIDA", partido: "NOR", num: "33" }
];
let ufsSim = null;
function estados() {
  if (ufsSim)
    return ufsSim;
  const base = Object.keys(ELEITORADO).map((uf) => {
    const [col, lin] = TILES[uf];
    const cru = 0.5 + 0.1 * Math.sin(col * 0.9 + 0.9) + 0.09 * Math.cos(lin * 1.1 - 0.3) + 0.05 * Math.sin((col + lin) * 0.7) + (hash(uf, 1) - 0.5) * 0.05;
    return { uf, apto: Math.round(ELEITORADO[uf] * 1e6), secoes: Math.round(ELEITORADO[uf] * 1e6 / 330), cru };
  });
  const total = base.reduce((s, u) => s + u.apto, 0);
  let lo = -2, hi = 2;
  for (let n = 0;n < 40; n++) {
    const m = (lo + hi) / 2;
    if (base.reduce((s, u) => s + u.apto * logistica(logit(u.cru) + m), 0) / total < 0.506)
      lo = m;
    else
      hi = m;
  }
  const m = (lo + hi) / 2;
  ufsSim = base.map((u) => {
    const fim = logistica(logit(u.cru) + m);
    const inicio = fim > 0.5 ? Math.round(10 + hash(u.uf, 2) * 16) : Math.round(hash(u.uf, 2) * 14);
    return { uf: u.uf, apto: u.apto, secoes: u.secoes, fim, vies: Math.abs(fim - 0.5) < 0.09 ? fim > 0.5 ? -0.14 : 0.14 : (hash(u.uf, 4) - 0.5) * 0.1, inicio, duracao: Math.min(62 - inicio, 16 + Math.floor(hash(u.uf, 3) * 22)) };
  });
  return ufsSim;
}
const memoNoite = [];
export function quadroNoite(i) {
  const k = Math.min(PASSOS - 1, Math.max(0, i));
  if (memoNoite[k])
    return memoNoite[k];
  const agora = new Date;
  const ufs = {};
  for (const u of estados()) {
    const q = k >= PASSOS - 1 ? 1 : suave((k - u.inicio) / u.duracao);
    const a = Math.min(0.97, Math.max(0.03, u.fim + u.vies * (1 - q)));
    const validos = Math.round(u.apto * 0.76 * q);
    const votosA = Math.round(validos * a), votosB = validos - votosA;
    const cands = q > 0 ? [
      { id: FINALISTAS[0].id, num: FINALISTAS[0].num, nome: FINALISTAS[0].nome, partido: FINALISTAS[0].partido, votos: votosA, pct: validos ? votosA / validos : 0, destaque: false, situacao: "", lista: "" },
      { id: FINALISTAS[1].id, num: FINALISTAS[1].num, nome: FINALISTAS[1].nome, partido: FINALISTAS[1].partido, votos: votosB, pct: validos ? votosB / validos : 0, destaque: false, situacao: "", lista: "" }
    ].sort((x, y) => y.votos - x.votos) : [];
    const totalizadas = Math.floor(u.secoes * q);
    const dados = arquivo({ codigo: "1", nome: "Presidente" }, k, cands, { total: u.secoes, totalizadas }, u.apto, q, 18 * 60, validos);
    ufs[u.uf] = { status: "ok", dados, erro: null, buscadoEm: agora };
  }
  const quadro = { cargo: "Presidente", ciclo: k + 1, buscadoEm: agora, ufs };
  memoNoite[k] = quadro;
  return quadro;
}
export const horaNoite = (i) => hora(i, 18 * 60);

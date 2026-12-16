import { versaoDe } from "./apuracao-feed.js";
const sum = (xs) => xs.reduce((a, x) => a + x, 0);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const parteDe = (id, d) => ({
  id,
  versao: versaoDe(d),
  apto: d.eleitorado.apto,
  apurado: d.eleitorado.apurado,
  validos: d.votos.validos,
  secoes: d.secoes,
  votos: Object.fromEntries(d.candidatos.map((c) => [c.id, c.votos]))
});
export function restanteDe(p) {
  if (!(p.apurado > 0) || !(p.validos > 0) || p.apurado > p.apto)
    return 0;
  return p.validos * (p.apto - p.apurado) / p.apurado;
}
export function base(partes) {
  const com = partes.filter((p) => p.validos > 0);
  const contados = {};
  const resto = {};
  let validos = 0;
  let restante = 0;
  for (const p of com) {
    const r = restanteDe(p);
    validos += p.validos;
    restante += r;
    for (const [id, v] of Object.entries(p.votos)) {
      contados[id] = (contados[id] ?? 0) + v;
      resto[id] = (resto[id] ?? 0) + r * v / p.validos;
    }
  }
  const total = validos + restante;
  if (!(total > 0))
    return { contados, validos: 0, restante: 0, final: {}, ordem: [], outros: 0 };
  const final = Object.fromEntries(Object.keys(contados).map((id) => [id, (contados[id] + resto[id]) / total]));
  const ordem = Object.keys(final).sort((x, y) => final[y] - final[x]);
  return { contados, validos, restante, final, ordem, outros: Math.max(0, 1 - sum(Object.values(final))) };
}
export function necessario(b, id) {
  if (!(b.restante > 0))
    return null;
  return (0.5 * (b.validos + b.restante) - (b.contados[id] ?? 0)) / b.restante;
}
export function medirDeriva(antes, depois, a, b) {
  const dv = depois.validos - antes.validos;
  if (!(antes.validos > 0) || !(dv > 0))
    return [];
  const ja = (antes.votos[a] ?? 0) - (antes.votos[b] ?? 0);
  const novo = (depois.votos[a] ?? 0) - (antes.votos[a] ?? 0) - ((depois.votos[b] ?? 0) - (antes.votos[b] ?? 0));
  return [{ peso: dv, d: novo / dv - ja / antes.validos }];
}
const JANELA = 400;
export function acumular(mem, partes, a, b) {
  const mesma = mem && mem.a === a && mem.b === b;
  const trocada = mem && mem.a === b && mem.b === a;
  const ultimo = { ...mem?.ultimo ?? {} };
  const novas = [];
  for (const p of partes) {
    const prev = ultimo[p.id];
    if (!prev)
      ultimo[p.id] = p;
    else if (!(p.versao < prev.versao)) {
      if (mesma || trocada)
        novas.push(...medirDeriva(prev, p, a, b));
      ultimo[p.id] = p;
    }
  }
  const antigas = mesma ? mem.amostras : trocada ? mem.amostras.map((s) => ({ ...s, d: -s.d })) : [];
  return { ultimo, a, b, amostras: [...antigas, ...novas].slice(-JANELA) };
}
export function deriva(mem, { minimo = 50000 } = {}) {
  const peso = sum(mem?.amostras?.map((s) => s.peso) ?? []);
  if (!(peso > 0) || peso < minimo)
    return null;
  const mu = sum(mem.amostras.map((s) => s.peso * s.d)) / peso;
  const sigmaUf = Math.sqrt(sum(mem.amostras.map((s) => s.peso * (s.d - mu) ** 2)) / peso);
  return { mu, sigmaUf, peso, n: mem.amostras.length };
}
export function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = s + 1831565813 >>> 0;
    let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const quantil = (xs, p) => xs[Math.floor(p * (xs.length - 1))];
export function simular(partes, { a, b, mu = 0, sigmaComum = 0.04, sigmaUf = 0.04, n = 2000, semente = 1 }) {
  const com = partes.filter((p) => p.validos > 0).map((p) => ({ pa: (p.votos[a] ?? 0) / p.validos, pb: (p.votos[b] ?? 0) / p.validos, r: restanteDe(p) }));
  const contA = sum(partes.map((p) => p.votos[a] ?? 0));
  const contB = sum(partes.map((p) => p.votos[b] ?? 0));
  const contV = sum(partes.map((p) => p.validos));
  const rnd = mulberry32(semente);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const sa = [];
  const sb = [];
  let ganhaA = 0;
  let ganhaB = 0;
  let frenteA = 0;
  for (let i = 0;i < n; i++) {
    const comum = mu + sigmaComum * normal();
    const escala = Math.exp(0.03 * normal());
    let A = contA;
    let B = contB;
    let T = contV;
    for (const p of com) {
      const d = comum + sigmaUf * normal();
      const r = p.r * escala * Math.exp(0.03 * normal());
      A += r * clamp(p.pa + d / 2, 0, 1);
      B += r * clamp(p.pb - d / 2, 0, 1);
      T += r;
    }
    sa.push(A / T);
    sb.push(B / T);
    if (A > B)
      frenteA++;
    if (A / T > 0.5)
      ganhaA++;
    else if (B / T > 0.5)
      ganhaB++;
  }
  const faixa = (xs) => {
    xs.sort((x, y) => x - y);
    return [quantil(xs, 0.05), quantil(xs, 0.5), quantil(xs, 0.95)];
  };
  return { p1turno: { [a]: ganhaA / n, [b]: ganhaB / n }, segundoTurno: (n - ganhaA - ganhaB) / n, frente: { [a]: frenteA / n, [b]: (n - frenteA) / n }, faixa: { [a]: faixa(sa), [b]: faixa(sb) }, n };
}
export function medir(mem, partes) {
  const [a, b] = base(partes).ordem;
  return a && b ? acumular(mem, partes, a, b) : mem;
}
const MEDIDA_MINIMA = 0.002;
const SEM_MEDIDA = { mu: 0, sigmaComum: 0.04, sigmaUf: 0.04 };
const ABSTENCAO = [0.25, 0.5];
export function analise(partes, mem) {
  const b = base(partes);
  const [a, c] = b.ordem;
  if (!a || !c || !(b.validos > 0))
    return null;
  const medida = mem && mem.a === a && mem.b === c ? deriva(mem, { minimo: MEDIDA_MINIMA * b.validos }) : null;
  const params = medida ? { mu: medida.mu, sigmaComum: 0.015, sigmaUf: Math.max(0.02, medida.sigmaUf) } : SEM_MEDIDA;
  const final = { a: b.final[a], b: b.final[c] };
  return {
    base: b,
    a,
    b2: c,
    medida,
    params,
    sim: simular(partes, { a, b: c, ...params }),
    precisa: { [a]: necessario(b, a), [c]: necessario(b, c) },
    segundo: ABSTENCAO.map((ab) => transferencia(final, ab))
  };
}
export function transferencia({ a, b }, abstencao) {
  const outros = (1 - a - b) * (1 - abstencao);
  if (!(outros > 0.000000001))
    return null;
  return 0.5 + (a - b) / (2 * outros);
}

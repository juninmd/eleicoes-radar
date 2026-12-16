export const VOTO_NOME = ["Sim", "Não", "Abstenção", "Obstrução", "Outro"];
export const VOTOS_COM_ORIENTACAO = new Set(["Sim", "Não", "Abstenção", "Obstrução"]);
export const norm = (s) => s.normalize("NFD").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
export const sem = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export function orientacaoDe(partido, orient) {
  const n = norm(partido);
  const p = orient.find((o) => o[0] === "P" && norm(o[1]) === n);
  if (p)
    return { voto: p[2], federacao: false };
  const f = orient.find((o) => o[0] === "B" && /^Fdr /i.test(o[1]) && o[1].replace(/^Fdr /i, "").split("-").map(norm).includes(n));
  return f ? { voto: f[2], federacao: true } : null;
}
export function preparar(p, v) {
  const orientDe = new Map;
  const linhas = v.votos.map(([dep, par, voto]) => {
    const partido = p.partidos[par];
    if (!orientDe.has(par))
      orientDe.set(par, orientacaoDe(partido, v.orient));
    const o = orientDe.get(par) ?? null;
    const tem = !!o && VOTOS_COM_ORIENTACAO.has(o.voto);
    return { dep, id: p.deputados[dep][0], nome: p.deputados[dep][1], uf: p.deputados[dep][2], partido, voto, orient: o ? o.voto : null, seg: tem ? VOTO_NOME[voto] === o.voto ? "seguiu" : "diferente" : "sem" };
  });
  const por = new Map;
  const c = { sim: 0, nao: 0, abs: 0, outros: 0 };
  for (const l of linhas) {
    const q = por.get(l.partido) ?? { partido: l.partido, n: 0, sim: 0, nao: 0, abs: 0, outros: 0, seguiu: 0, diferente: 0, orient: null, federacao: false };
    q.n++;
    const k = l.voto === 0 ? "sim" : l.voto === 1 ? "nao" : l.voto === 2 ? "abs" : "outros";
    q[k]++;
    c[k]++;
    if (l.seg === "seguiu")
      q.seguiu++;
    if (l.seg === "diferente")
      q.diferente++;
    const o = orientDe.get(p.partidos.indexOf(l.partido)) ?? null;
    q.orient = o ? o.voto : null;
    q.federacao = !!o?.federacao;
    por.set(l.partido, q);
  }
  return { v, linhas, partidos: [...por.values()].sort((a, b) => b.n - a.n || a.partido.localeCompare(b.partido, "pt")), contagem: c };
}
export function assentos(n) {
  const cx = 500, cy = 500, R0 = 190, R1 = 470, L = n > 300 ? 8 : 6;
  const rs = Array.from({ length: L }, (_, i) => R0 + (R1 - R0) * i / (L - 1));
  const soma = rs.reduce((a, b) => a + b, 0);
  const q = rs.map((r) => Math.round(n * r / soma));
  q[L - 1] += n - q.reduce((a, b) => a + b, 0);
  const pts = [];
  rs.forEach((r, i) => {
    for (let j = 0;j < q[i]; j++) {
      const t = Math.PI * (1 - (q[i] === 1 ? 0.5 : j / (q[i] - 1)));
      pts.push({ x: cx + r * Math.cos(t), y: cy - r * Math.sin(t), t, r });
    }
  });
  pts.sort((a, b) => b.t - a.t || a.r - b.r);
  const folga = Math.min((R1 - R0) / (L - 1), ...rs.map((r, i) => Math.PI * r / q[i]));
  return { pts, raio: Math.max(3, Math.min(12, folga * 0.42)) };
}
export function lugares(linhas, agrupar, pts) {
  const cmp = {
    partido: (a, b) => a.partido.localeCompare(b.partido, "pt") || a.nome.localeCompare(b.nome, "pt"),
    uf: (a, b) => a.uf.localeCompare(b.uf) || a.partido.localeCompare(b.partido, "pt"),
    voto: (a, b) => a.voto - b.voto || a.partido.localeCompare(b.partido, "pt")
  };
  const ordem = linhas.map((_, i) => i).sort((a, b) => cmp[agrupar](linhas[a], linhas[b]));
  const out = new Array(linhas.length);
  ordem.forEach((li, k) => {
    out[li] = pts[k];
  });
  return out;
}
export const BLOCOS_UF = { RR: [2, 0], AP: [4, 0], AM: [1, 1], PA: [3, 1], MA: [4, 1], CE: [5, 1], RN: [6, 1], AC: [0, 2], RO: [1, 2], MT: [2, 2], TO: [3, 2], PI: [4, 2], PE: [5, 2], PB: [6, 2], MS: [2, 3], GO: [3, 3], BA: [4, 3], AL: [5, 3], SE: [6, 3], DF: [3, 4], MG: [4, 4], ES: [5, 4], PR: [2, 5], SP: [3, 5], RJ: [4, 5], RS: [2, 6], SC: [3, 6] };
export function porUf(linhas, partido) {
  const out = {};
  for (const l of linhas) {
    const u = out[l.uf] ??= { n: 0, sim: 0, nao: 0, outros: 0 };
    if (partido && l.partido !== partido)
      continue;
    u.n++;
    if (l.voto === 0)
      u.sim++;
    else if (l.voto === 1)
      u.nao++;
    else
      u.outros++;
  }
  return out;
}
export const saldo = (u) => u.sim + u.nao ? (u.sim - u.nao) / (u.sim + u.nao) : 0;
export const MIN_VOTOS_PARTIDO = 5;
export const MIN_BANCADA = 8;
export const MIN_EM_COMUM = 3;
export function afinidade(preps) {
  const pos = preps.map((pr) => {
    const m = new Map;
    for (const q of pr.partidos) {
      const d = q.sim + q.nao;
      if (d >= MIN_VOTOS_PARTIDO)
        m.set(q.partido, { s: q.sim / d, n: q.n });
    }
    return m;
  });
  const vis = new Map;
  for (const m of pos)
    for (const [p, x] of m) {
      const c = vis.get(p) ?? { k: 0, n: 0 };
      c.k++;
      c.n = Math.max(c.n, x.n);
      vis.set(p, c);
    }
  const minimo = Math.min(preps.length, Math.max(2, Math.ceil(preps.length / 4)));
  const ps = [...vis].filter(([, c]) => c.k >= minimo && c.n >= MIN_BANCADA).map(([p]) => p).sort((a, b) => a.localeCompare(b, "pt"));
  const N = ps.length;
  const A = Array.from({ length: N }, () => new Array(N).fill(1));
  const comum = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let i = 0;i < N; i++)
    for (let j = i + 1;j < N; j++) {
      let soma = 0, k = 0;
      for (const m of pos) {
        const a = m.get(ps[i]), b = m.get(ps[j]);
        if (a && b) {
          soma += Math.abs(a.s - b.s);
          k++;
        }
      }
      comum[i][j] = comum[j][i] = k;
      A[i][j] = A[j][i] = k >= MIN_EM_COMUM ? 1 - soma / k : NaN;
    }
  const limpo = A.map((r) => r.map((x) => Number.isNaN(x) ? 0.5 : x));
  const tamanho = ps.map((p) => Math.max(...pos.map((m) => m.get(p)?.n ?? 0)));
  const coesao = ps.map((p) => {
    const xs = pos.map((m) => m.get(p)).filter((x) => !!x).map((x) => Math.max(x.s, 1 - x.s));
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  });
  const med = limpo.map((r) => r.reduce((a, b) => a + b, 0) / Math.max(1, N));
  const resta = new Set(ps.map((_, i) => i));
  let atual = med.indexOf(Math.max(...med));
  const proxima = N ? [atual] : [];
  resta.delete(atual);
  while (resta.size) {
    let b = -1, bv = -1 / 0;
    for (const j of resta)
      if (limpo[atual][j] > bv) {
        bv = limpo[atual][j];
        b = j;
      }
    proxima.push(b);
    resta.delete(b);
    atual = b;
  }
  const { X, Y } = mds(limpo.map((r) => r.map((x) => 1 - x)));
  const valores = A.flat().filter((x) => !Number.isNaN(x));
  return { ps, A: limpo, comum, tamanho, coesao, proxima, X, Y, minimo: valores.length ? Math.min(...valores) : 0, votacoes: preps.length };
}
export function mds(D) {
  const N = D.length;
  if (N < 3)
    return { X: D.map((_, i) => 50 + i), Y: D.map(() => 50) };
  const D2 = D.map((r) => r.map((x) => x * x));
  const rm = D2.map((r) => r.reduce((a, b) => a + b, 0) / N), tm = rm.reduce((a, b) => a + b, 0) / N;
  let M = D2.map((r, i) => r.map((x, j) => -0.5 * (x - rm[i] - rm[j] + tm)));
  const eixos = [];
  for (let k = 0;k < 2; k++) {
    let v = Array.from({ length: N }, (_, i) => Math.sin(i * 1.7 + k * 3 + 1));
    for (let it = 0;it < 300; it++) {
      const w = M.map((r) => r.reduce((a, x, j) => a + x * v[j], 0));
      const nr = Math.hypot(...w) || 1;
      v = w.map((x) => x / nr);
    }
    const lam = M.map((r) => r.reduce((a, x, j) => a + x * v[j], 0)).reduce((a, x, i) => a + x * v[i], 0);
    eixos.push(v.map((x) => x * Math.sqrt(Math.max(lam, 0))));
    M = M.map((r, i) => r.map((x, j) => x - lam * v[i] * v[j]));
  }
  const caixa = (a, lo, hi) => {
    const mn = Math.min(...a), mx = Math.max(...a);
    return a.map((x) => lo + (x - mn) / (mx - mn || 1) * (hi - lo));
  };
  return { X: caixa(eixos[0], 7, 93), Y: caixa(eixos[1], 9, 91) };
}
export const horas = (s) => Number(s.slice(11, 13)) + Number(s.slice(14, 16)) / 60;
export const DURACAO_PADRAO = 1.5;
export function empacotarDia(eventos) {
  const ordenados = [...eventos].sort((a, b) => a.inicio.localeCompare(b.inicio));
  const fimDe = [];
  const barras = ordenados.map((e) => {
    const ini = horas(e.inicio), fim = Math.max(e.fim ? horas(e.fim) : ini + DURACAO_PADRAO, ini + 0.75);
    let linha = fimDe.findIndex((f) => f <= ini);
    if (linha < 0) {
      fimDe.push(0);
      linha = fimDe.length - 1;
    }
    fimDe[linha] = fim;
    return { e, ini, fim, linha };
  });
  return { barras, linhas: fimDe.length };
}
export const emUrgencia = (regime) => /urg[eê]ncia/i.test(regime);
export const dias = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
export function passos(p, hoje) {
  const porOrgao = {};
  const out = p.tram.map(([data, orgao, tipo, situacao, regime, despacho], k) => {
    const fim = p.tram[k + 1]?.[0] ?? hoje;
    const d = Math.max(0, dias(data, fim));
    porOrgao[orgao] = (porOrgao[orgao] ?? 0) + d;
    return { data, fim, orgao, tipo, situacao, regime, despacho, dias: d };
  });
  return { passos: out, porOrgao };
}

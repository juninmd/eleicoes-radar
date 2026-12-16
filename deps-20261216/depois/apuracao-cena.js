export const LAT_TOPO = 84;
export const MUNDO_VB = [0, 0, 1080, 426];
export const PROJ_PADRAO = { lon0: -73.9833, lat0: 5.2718, pad: 6, grauX: 13.58414016786395, grauY: 14 };
export const K_MAX = 40;
export function afimUfNoMundo(p, vb = MUNDO_VB) {
  const kw = vb[2] / 360;
  return { sx: kw / p.grauX, sy: kw / p.grauY, tx: (p.lon0 + 180) * kw - p.pad * kw / p.grauX, ty: (LAT_TOPO - p.lat0) * kw - p.pad * kw / p.grauY };
}
export function caixaBrasil(vbUf, a) {
  return { x: a.tx + vbUf[0] * a.sx, y: a.ty + vbUf[1] * a.sy, w: vbUf[2] * a.sx, h: vbUf[3] * a.sy };
}
export function naCena(p, caixa, vb = MUNDO_VB) {
  return {
    l: (caixa.x + p.l / 100 * caixa.w) / vb[2] * 100,
    t: (caixa.y + p.t / 100 * caixa.h) / vb[3] * 100,
    w: p.w / 100 * caixa.w / vb[2] * 100,
    h: p.h / 100 * caixa.h / vb[3] * 100
  };
}
const kMin = (vp, vb = MUNDO_VB) => Math.min(vp.w / vb[2], vp.h / vb[3]);
export function enquadrar(r, vp, folga = 0.06) {
  const k = Math.min(vp.w / (r.w * (1 + 2 * folga)), vp.h / (r.h * (1 + 2 * folga)));
  return { k, x: vp.w / 2 - (r.x + r.w / 2) * k, y: vp.h / 2 - (r.y + r.h / 2) * k };
}
export function limitar(v, vp, vb = MUNDO_VB) {
  const k = Math.min(Math.max(v.k, kMin(vp, vb)), K_MAX);
  const eixo = (pos, tamanhoMundo, tamanhoVp) => {
    const total = tamanhoMundo * k;
    return total <= tamanhoVp ? (tamanhoVp - total) / 2 : Math.min(0, Math.max(tamanhoVp - total, pos));
  };
  return { k, x: eixo(v.x, vb[2], vp.w), y: eixo(v.y, vb[3], vp.h) };
}
export function zoomEm(v, fator, ponto, vp, vb = MUNDO_VB) {
  const k = Math.min(Math.max(v.k * fator, kMin(vp, vb)), K_MAX);
  const f = k / v.k;
  return limitar({ k, x: ponto.x - (ponto.x - v.x) * f, y: ponto.y - (ponto.y - v.y) * f }, vp, vb);
}
export function trazerParaVista(v, r, vp, margem = 12, vb = MUNDO_VB) {
  const ajusta = (pos, ini, tam, total) => {
    const a = ini * v.k + pos, b = (ini + tam) * v.k + pos;
    if (b - a > total - 2 * margem)
      return total / 2 - (ini + tam / 2) * v.k;
    if (a < margem)
      return pos + (margem - a);
    if (b > total - margem)
      return pos - (b - (total - margem));
    return pos;
  };
  const x = ajusta(v.x, r.x, r.w, vp.w), y = ajusta(v.y, r.y, r.h, vp.h);
  return x === v.x && y === v.y ? v : limitar({ k: v.k, x, y }, vp, vb);
}

import { int, titleName } from "./format.js";
export const CHAVE_FX = "radar:fx";
export const CHAVE_SOM = "radar:som";
export const lerPref = (chave) => {
  try {
    return localStorage.getItem(chave) !== "off";
  } catch {
    return true;
  }
};
export const gravarPref = (chave, ligado) => {
  try {
    localStorage.setItem(chave, ligado ? "on" : "off");
  } catch {}
};
export const movimentoReduzido = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const efeitosAtivos = () => lerPref(CHAVE_FX) && !movimentoReduzido();
export const decimos = (parcela) => (parcela * 1000).toFixed(2);
export const pct1 = (parcela) => `${(parcela * 100).toFixed(1).replace(".", ",")}%`;
export const celulas = (n) => [...int(Math.max(0, Math.round(n)))].map((ch) => /\d/.test(ch) ? { d: ch } : { s: ch });
const COLUNA = "0123456789".replace(/./g, "<i>$&</i>");
export const odometroHtml = (n) => celulas(n).map((c) => ("d" in c) ? `<span class="dg" style="--d:${c.d}"><span>${COLUNA}</span></span>` : `<span class="sep">${c.s}</span>`).join("");
export function odometro(el, n) {
  const cs = celulas(n);
  if (el.dataset.len !== String(cs.length)) {
    el.dataset.len = String(cs.length);
    el.innerHTML = odometroHtml(n);
    return;
  }
  cs.forEach((c, i) => {
    if ("d" in c)
      el.children[i].style.setProperty("--d", c.d);
  });
}
export function ultrapassagens(antes, depois) {
  const a = new Map(antes.map((id, i) => [id, i]));
  const b = new Map(depois.map((id, i) => [id, i]));
  const out = [];
  for (const x of depois)
    for (const y of depois) {
      if (x === y || !a.has(x) || !a.has(y))
        continue;
      if (a.get(x) > a.get(y) && b.get(x) < b.get(y))
        out.push({ sobe: x, desce: y });
    }
  return out;
}
export const eixoMax = (lider) => Math.min(1, Math.max(0.3, Math.ceil((lider + 0.12) * 10 - 0.000000001) / 10));
export const MARCOS = [0.25, 0.5, 0.75, 0.9, 0.99, 1];
export const marcosCruzados = (antes, depois) => MARCOS.filter((m) => antes < m && depois >= m);
export const iniciais = (nome) => titleName(nome).split(" ").filter((w) => /^[A-ZÀ-Ú]/.test(w)).map((w) => w[0]).slice(0, 2).join("");
export function caixaDe(d) {
  const nums = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (nums.length < 4)
    return null;
  let x0 = 1 / 0, y0 = 1 / 0, x1 = -1 / 0, y1 = -1 / 0;
  for (let i = 0;i + 1 < nums.length; i += 2) {
    x0 = Math.min(x0, nums[i]);
    x1 = Math.max(x1, nums[i]);
    y0 = Math.min(y0, nums[i + 1]);
    y1 = Math.max(y1, nums[i + 1]);
  }
  return [x0, y0, x1, y1];
}
export const corDoPartido = (cor, partido) => cor(partido || "–");
export const elemento = (tag, classe = "", html = "") => {
  const e = document.createElement(tag);
  if (classe)
    e.className = classe;
  if (html)
    e.innerHTML = html;
  return e;
};
export const depoisDoPrimeiroQuadro = (fn) => {
  requestAnimationFrame(() => requestAnimationFrame(fn));
};
export function reiniciaClasse(el, classe, ms, relogio = setTimeout) {
  el.classList.remove(classe);
  el.offsetWidth;
  el.classList.add(classe);
  relogio(() => el.classList.remove(classe), ms);
}

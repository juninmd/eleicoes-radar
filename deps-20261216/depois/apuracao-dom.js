const vivo = (id) => new RegExp(`(<span id="${id}">)[^<]*(</span>)`);
export const semRelogio = (html) => html.replace(vivo("apu-quando"), "$1$2").replace(vivo("apu-idade"), "$1$2");
const texto = (id) => (html) => html.match(new RegExp(`<span id="${id}">([^<]*)</span>`))?.[1] ?? null;
export const relogio = texto("apu-quando");
export const idade = texto("apu-idade");
const CHAVES = ["data-open", "data-vista", "data-modo-mapa", "data-uf", "data-abrir-uf", "data-live-escopo", "data-live-cargo", "data-live-fx", "data-live-som", "data-turno", "data-abrir-corrida", "data-mun-modo", "data-mun-uf", "data-fx-pref", "data-demo-toggle", "data-demo"];
function focoDe(el) {
  const f = document.activeElement;
  if (!f || !el.contains(f))
    return null;
  if (f.id)
    return { sel: `#${CSS.escape(f.id)}`, i: 0 };
  if (f.localName === "summary") {
    const k = f.parentElement?.dataset?.k;
    if (k)
      return { sel: `details[data-k="${CSS.escape(k)}"] > summary`, i: 0 };
    return { sel: "details > summary", i: Math.max(0, [...el.querySelectorAll("details > summary")].indexOf(f)) };
  }
  const attr = CHAVES.find((a) => f.hasAttribute(a));
  if (!attr)
    return null;
  const sel = `${f.localName}[${attr}="${CSS.escape(f.getAttribute(attr))}"]`;
  return { sel, i: Math.max(0, [...el.querySelectorAll(sel)].indexOf(f)) };
}
const chaveDe = (d, i) => d.dataset?.k ?? d.querySelector?.("summary")?.textContent ?? `#${i}`;
const estados = (el) => new Map([...el.querySelectorAll("details")].map((d, i) => [chaveDe(d, i), d.open]));
export function repaint(el, html) {
  const abertos = estados(el);
  const foco = focoDe(el);
  const scroll = el.querySelector(".scroll")?.scrollLeft ?? 0;
  el.innerHTML = html;
  el.querySelectorAll("details").forEach((d, i) => {
    const k = chaveDe(d, i);
    if (abertos.has(k))
      d.open = abertos.get(k);
  });
  if (foco)
    el.querySelectorAll(foco.sel)[foco.i]?.focus({ preventScroll: true });
  const box = el.querySelector(".scroll");
  if (box)
    box.scrollLeft = scroll;
}

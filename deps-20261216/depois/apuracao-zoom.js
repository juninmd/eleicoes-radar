import { MUNDO_VB, enquadrar, limitar, trazerParaVista, zoomEm } from "./apuracao-cena.js";
const LIMIAR_ARRASTO = 4;
const PASSO_BOTAO = 1.6;
const DURACAO_MS = 700;
const ROLAGEM_PX = 0.0018;
const ROLAGEM_MAX = 160;
export const K_ROTULO = 1.2;
export const longe = (k) => k < K_ROTULO;
export function fatorRolagem(deltaY, deltaMode) {
  const px = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 400 : 1);
  return Math.exp(-Math.max(-ROLAGEM_MAX, Math.min(ROLAGEM_MAX, px)) * ROLAGEM_PX);
}
export function criarZoom({ vp, cena, reduzido }) {
  let v = { k: 1, x: 0, y: 0 };
  let alvo = null;
  let kAlvo = 1;
  let manual = false;
  let fimAnimacao;
  const dedos = new Map;
  let arrastando = false, moveu = false, base = { x: 0, y: 0 }, vistaBase = v, pinca = 0;
  const tamanho = () => ({ w: vp.clientWidth || 1, h: vp.clientHeight || 1 });
  const aplica = () => {
    cena.style.transform = `translate(${v.x.toFixed(2)}px, ${v.y.toFixed(2)}px) scale(${v.k.toFixed(5)})`;
    cena.style.setProperty("--inv", (1 / v.k).toFixed(5));
    vp.classList.toggle("ampliado", v.k > kAlvo * 1.02);
    vp.classList.toggle("longe", longe(v.k));
    cena.dataset.k = v.k.toFixed(3);
  };
  const mudar = (nova, animar = false) => {
    v = limitar(nova, tamanho());
    if (animar && !reduzido()) {
      cena.classList.add("anima");
      clearTimeout(fimAnimacao);
      fimAnimacao = setTimeout(() => cena.classList.remove("anima"), DURACAO_MS + 80);
    } else {
      clearTimeout(fimAnimacao);
      cena.classList.remove("anima");
    }
    aplica();
  };
  const centro = () => {
    const t = tamanho();
    return { x: t.w / 2, y: t.h / 2 };
  };
  const doEvento = (e) => {
    const r = vp.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const irPara = (novo, animar) => {
    alvo = novo;
    manual = false;
    const q = enquadrar(novo, tamanho());
    kAlvo = limitar(q, tamanho()).k;
    mudar(q, animar);
  };
  const aoRolar = (e) => {
    if (!e.deltaY)
      return;
    e.preventDefault();
    manual = true;
    mudar(zoomEm(v, fatorRolagem(e.deltaY, e.deltaMode), doEvento(e), tamanho()));
  };
  const aoApertar = (e) => {
    if (dedos.size === 0)
      moveu = false;
    if (e.button > 0 || e.target.closest(".nt-zoom"))
      return;
    dedos.set(e.pointerId, doEvento(e));
    if (dedos.size === 1) {
      base = doEvento(e);
      vistaBase = v;
      arrastando = false;
    } else if (dedos.size === 2) {
      const [a, b] = [...dedos.values()];
      pinca = Math.hypot(a.x - b.x, a.y - b.y);
      arrastando = true;
      moveu = true;
    }
  };
  const aoMover = (e) => {
    if (!dedos.has(e.pointerId))
      return;
    const p = doEvento(e);
    dedos.set(e.pointerId, p);
    if (dedos.size >= 2) {
      const [a, b] = [...dedos.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinca > 0 && d > 0) {
        manual = true;
        mudar(zoomEm(v, d / pinca, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, tamanho()));
      }
      pinca = d;
      return;
    }
    if (!arrastando) {
      if (Math.hypot(p.x - base.x, p.y - base.y) < LIMIAR_ARRASTO)
        return;
      if (e.pointerType === "touch" && !vp.classList.contains("ampliado")) {
        dedos.clear();
        return;
      }
      arrastando = true;
      moveu = true;
      try {
        vp.setPointerCapture(e.pointerId);
      } catch {}
      vp.classList.add("arrastando");
    }
    manual = true;
    mudar({ k: vistaBase.k, x: vistaBase.x + (p.x - base.x), y: vistaBase.y + (p.y - base.y) });
  };
  const aoSoltar = (e) => {
    dedos.delete(e.pointerId);
    if (dedos.size === 0) {
      arrastando = false;
      vp.classList.remove("arrastando");
    } else {
      const [resto] = [...dedos.values()];
      base = resto;
      vistaBase = v;
      pinca = 0;
    }
  };
  const aoClicar = (e) => {
    if (moveu) {
      e.stopPropagation();
      e.preventDefault();
      moveu = false;
      return;
    }
    const b = e.target.closest("[data-nt-zoom]");
    if (!b)
      return;
    manual = true;
    const acao = b.dataset.ntZoom;
    if (acao === "mais")
      mudar(zoomEm(v, PASSO_BOTAO, centro(), tamanho()), true);
    else if (acao === "menos")
      mudar(zoomEm(v, 1 / PASSO_BOTAO, centro(), tamanho()), true);
    else if (alvo)
      irPara(alvo, true);
  };
  const aoTeclar = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey)
      return;
    if (e.key === "+" || e.key === "=")
      mudar(zoomEm(v, PASSO_BOTAO, centro(), tamanho()), true);
    else if (e.key === "-" || e.key === "_")
      mudar(zoomEm(v, 1 / PASSO_BOTAO, centro(), tamanho()), true);
    else if (e.key === "0" && alvo)
      irPara(alvo, true);
    else
      return;
    manual = true;
    e.preventDefault();
  };
  const aoFocar = (e) => {
    const el = e.target.closest("[data-nt-uf]");
    if (!el || !el.offsetWidth || !el.matches(":focus-visible"))
      return;
    const nova = trazerParaVista(v, { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }, tamanho());
    if (nova !== v)
      mudar(nova, true);
  };
  const observador = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => {
    if (alvo && !manual)
      irPara(alvo, false);
    else
      mudar(v);
  }) : null;
  observador?.observe(vp);
  vp.addEventListener("wheel", aoRolar, { passive: false });
  vp.addEventListener("pointerdown", aoApertar);
  vp.addEventListener("pointermove", aoMover);
  vp.addEventListener("pointerup", aoSoltar);
  vp.addEventListener("pointercancel", aoSoltar);
  vp.addEventListener("click", aoClicar, true);
  vp.addEventListener("keydown", aoTeclar);
  vp.addEventListener("focusin", aoFocar);
  aplica();
  return {
    irPara,
    vista: () => v,
    destruir() {
      observador?.disconnect();
      clearTimeout(fimAnimacao);
      vp.removeEventListener("wheel", aoRolar);
      vp.removeEventListener("pointerdown", aoApertar);
      vp.removeEventListener("pointermove", aoMover);
      vp.removeEventListener("pointerup", aoSoltar);
      vp.removeEventListener("pointercancel", aoSoltar);
      vp.removeEventListener("click", aoClicar, true);
      vp.removeEventListener("keydown", aoTeclar);
      vp.removeEventListener("focusin", aoFocar);
    }
  };
}
export const MUNDO_RETANGULO = { x: 0, y: 0, w: MUNDO_VB[2], h: MUNDO_VB[3] };

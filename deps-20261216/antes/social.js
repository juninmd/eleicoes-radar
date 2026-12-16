import { ler, naoRastrear, ping, votar } from "./social-api.js";
import { ativar, desativar, estadoPush, reinscrever } from "./social-push.js";
import { chip, painel, rotuloChip } from "./social-view.js";
import { carregarMapaUf } from "./mapa-uf-carga.js";
const INTERVALO_MS = 25000;
const TETO_MS = 120000;
const REINSCREVER_MS = 10 * 60000;
export function criarSocial() {
  let raiz = null;
  let botao = null;
  let corpo = null;
  let uf = "";
  let estado = null;
  let aberto = false;
  let mapa = null;
  let pedindoMapa = false;
  let push = "inativo";
  let pushOcupado = false;
  let pushErro = "";
  let timer = null;
  let falhas = 0;
  let inscritoEm = 0;
  let ultimo = "";
  let geracao = 0;
  let pingEm = 0;
  const semRastro = naoRastrear();
  const pintar = () => {
    if (!raiz || !botao || !corpo || !estado)
      return;
    raiz.hidden = false;
    const n = botao.querySelector("#soc-n");
    if (n)
      n.textContent = estado.online.toLocaleString("pt-BR");
    botao.setAttribute("aria-expanded", String(aberto));
    botao.setAttribute("aria-label", `${rotuloChip(estado.online)} na tela Ao vivo. ${aberto ? "Fechar" : "Abrir"} o painel`);
    corpo.hidden = !aberto;
    if (!aberto) {
      ultimo = "";
      return;
    }
    const html = painel({ estado, mapa, push, pushOcupado, pushErro, semRastro });
    if (html === ultimo)
      return;
    ultimo = html;
    const foco = document.activeElement?.closest("[data-foco]")?.dataset.foco ?? "";
    const rolagem = corpo.scrollTop;
    corpo.innerHTML = html;
    corpo.scrollTop = rolagem;
    if (foco)
      corpo.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  };
  const consultar = async (g) => {
    if (document.hidden || !raiz)
      return;
    const novo = await (semRastro ? ler() : ping(uf));
    if (g !== geracao)
      return;
    if (!semRastro)
      pingEm = Date.now();
    const voltou = !!novo && falhas > 0;
    falhas = novo ? 0 : falhas + 1;
    if (novo) {
      estado = novo;
      if (voltou || Date.now() - inscritoEm > REINSCREVER_MS) {
        inscritoEm = Date.now();
        reinscrever();
      }
      pintar();
    }
  };
  const agendar = (g) => {
    if (g !== geracao)
      return;
    timer = setTimeout(async () => {
      await consultar(g);
      agendar(g);
    }, Math.min(TETO_MS, INTERVALO_MS * 2 ** Math.min(falhas, 3)));
  };
  const carregarMapa = () => {
    if (mapa || pedindoMapa)
      return;
    pedindoMapa = true;
    carregarMapaUf().then((m) => {
      mapa = m;
      pintar();
    }).catch(() => {}).finally(() => {
      pedindoMapa = false;
    });
  };
  const alternar = async (abrir) => {
    aberto = abrir;
    if (abrir) {
      carregarMapa();
      push = await estadoPush();
    }
    pintar();
    if (!abrir)
      botao?.focus({ preventScroll: true });
  };
  const clique = async (e) => {
    const t = e.target.closest("[data-soc-abrir], [data-soc-fechar], [data-soc-voto], [data-soc-push]");
    if (!t || !estado)
      return;
    if ("socAbrir" in t.dataset) {
      await alternar(!aberto);
      return;
    }
    if ("socFechar" in t.dataset) {
      await alternar(false);
      return;
    }
    if (t.dataset.socVoto) {
      if (Date.now() - pingEm > 30000) {
        const p = await ping(uf);
        if (p) {
          pingEm = Date.now();
          estado = p;
        }
      }
      const novo = await votar(t.dataset.socVoto);
      if (novo) {
        estado = novo;
        pintar();
      }
      return;
    }
    if ("socPush" in t.dataset) {
      pushOcupado = true;
      pushErro = "";
      pintar();
      try {
        push = push === "ativo" ? await desativar() : await ativar();
      } catch (err) {
        pushErro = err instanceof Error ? err.message : "não foi possível ligar os avisos";
        push = await estadoPush();
      }
      pushOcupado = false;
      pintar();
    }
  };
  const teclado = (e) => {
    if (e.key === "Escape" && aberto)
      alternar(false);
  };
  const fora = (e) => {
    if (aberto && raiz && !raiz.contains(e.target)) {
      aberto = false;
      pintar();
    }
  };
  const visivel = () => {
    if (!document.hidden && raiz)
      consultar(geracao);
  };
  return {
    montar(ufDoLeitor) {
      uf = ufDoLeitor;
      if (raiz)
        return;
      const g = ++geracao;
      raiz = document.createElement("aside");
      raiz.className = "soc";
      raiz.setAttribute("aria-label", "Quem está online e avisos");
      raiz.hidden = true;
      raiz.innerHTML = `<div class="soc-pilha">${chip(0, false)}<section id="soc-painel" class="soc-painel" role="region" aria-labelledby="soc-t" hidden></section></div>`;
      botao = raiz.querySelector("[data-soc-abrir]");
      corpo = raiz.querySelector("#soc-painel");
      document.body.append(raiz);
      document.body.classList.add("soc-on");
      raiz.addEventListener("click", clique);
      document.addEventListener("keydown", teclado);
      document.addEventListener("pointerdown", fora);
      document.addEventListener("visibilitychange", visivel);
      consultar(g).then(() => agendar(g));
    },
    desmontar() {
      if (!raiz)
        return;
      geracao++;
      if (timer)
        clearTimeout(timer);
      timer = null;
      document.removeEventListener("keydown", teclado);
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("visibilitychange", visivel);
      raiz.remove();
      document.body.classList.remove("soc-on");
      raiz = botao = corpo = null;
      estado = null;
      aberto = false;
      ultimo = "";
      falhas = 0;
      inscritoEm = 0;
      pingEm = 0;
    }
  };
}

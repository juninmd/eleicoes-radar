import { criarSom } from "./apuracao-som.js";
import { linhasUf, totalNacional } from "./apuracao-nacional.js";
import { criarCorrida } from "./apuracao-corrida.js";
import { criarNoite } from "./apuracao-noite.js";
import { CHAVE_FX, CHAVE_SOM, efeitosAtivos, gravarPref, lerPref, movimentoReduzido } from "./apuracao-fx.js";
import { histCorrida, horaCorrida, horaNoite, PASSO_INICIAL, PASSOS, quadroCorrida, quadroNoite } from "./apuracao-demo.js";
export const PASSO_MS = { 1: 1300, 3: 450, 8: 170 };
const FX_VISTAS = new Set(["corrida", "noite"]);
export function criarFx({ el, anunciar, estado }) {
  const corrida = criarCorrida();
  const noite = criarNoite();
  const som = criarSom(() => lerPref(CHAVE_SOM));
  const demo = { ativo: false, i: PASSO_INICIAL, tocando: false, vel: 1, timer: 0, vista: "" };
  const FASES = { aguardando: ["Aguardando início", "baixa"], parcial: ["Apuração em andamento", "aberta"], concluida: ["Apuração concluída", "alta"] };
  const parar = () => {
    clearTimeout(demo.timer);
    demo.timer = 0;
  };
  const desligarDemo = () => {
    parar();
    demo.ativo = false;
    demo.tocando = false;
    demo.i = PASSO_INICIAL;
    demo.vel = 1;
  };
  function preferencias(alvo) {
    const raiz = alvo?.closest(".apu") ?? el;
    const fx = raiz.querySelector("[data-fx-pref='fx']"), s = raiz.querySelector("[data-fx-pref='som']"), d = raiz.querySelector("[data-demo-toggle]");
    const reduzido = movimentoReduzido(), ef = lerPref(CHAVE_FX) && !reduzido;
    if (fx) {
      fx.setAttribute("aria-pressed", String(ef));
      fx.disabled = reduzido;
      fx.textContent = reduzido ? "Efeitos: desligados pelo sistema" : `Efeitos: ${ef ? "ligados" : "desligados"}`;
    }
    if (s) {
      const on = lerPref(CHAVE_SOM);
      s.setAttribute("aria-pressed", String(on));
      s.textContent = `Som: ${on ? "ligado" : "desligado"}`;
    }
    if (d) {
      d.setAttribute("aria-pressed", String(demo.ativo));
      d.textContent = demo.ativo ? "Sair da simulação" : "Ver simulação";
    }
  }
  function deck(vista) {
    const caixa = el.querySelector("[data-fx-deck]");
    if (!caixa)
      return;
    if (!demo.ativo) {
      caixa.hidden = true;
      caixa.replaceChildren();
      return;
    }
    caixa.hidden = false;
    if (!caixa.firstElementChild) {
      caixa.innerHTML = `<p class="apu-aviso"><b>Simulação.</b> Candidaturas, partidos, horários e números inventados: nada aqui é dado real. Use os controles para tocar, pausar ou voltar no tempo.</p>
        <div class="fx-deck-linha">
          <button type="button" class="ghost" data-demo="play"></button><button type="button" class="ghost" data-demo="reinicia">Recomeçar</button>
          <span class="muted small">Velocidade</span>${[1, 3, 8].map((v) => `<button type="button" class="ghost" data-demo="vel" data-vel="${v}" aria-label="Velocidade ${v} ${v === 1 ? "vez" : "vezes"}">×${v}</button>`).join("")}
          <label class="demo-cursor"><span class="sr">Momento da noite simulada</span><input type="range" id="demo-scrub" min="0" max="${PASSOS - 1}" step="1" value="${demo.i}"></label>
          <output class="demo-hora" for="demo-scrub"></output>
        </div>`;
    }
    const fim = demo.i >= PASSOS - 1;
    caixa.querySelector("[data-demo='play']").textContent = demo.tocando ? "Pausar" : fim ? "Rever" : "Continuar";
    caixa.querySelectorAll("[data-demo='vel']").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.vel) === demo.vel)));
    const r = caixa.querySelector("#demo-scrub");
    if (document.activeElement !== r)
      r.value = String(demo.i);
    caixa.querySelector(".demo-hora").textContent = `${vista === "corrida" ? horaCorrida(demo.i) : horaNoite(demo.i)} · ${demo.i + 1} de ${PASSOS}`;
  }
  function fase(vista, e) {
    const b = el.querySelector("[data-fx-fase]");
    if (!b)
      return;
    const f = demo.ativo ? vista === "corrida" ? quadroCorrida(demo.i).fase : totalNacional(linhasUf(quadroNoite(demo.i).ufs, "Presidente")).fase : vista === "corrida" ? e.snap?.dados?.fase : totalNacional(linhasUf(e.nac?.ufs ?? {}, e.ctx?.cargo ?? "Presidente")).fase;
    const [txt, cls] = f && FASES[f] || ["Consultando", "baixa"];
    b.textContent = txt;
    b.className = `rot ${cls}`;
  }
  function sync(salto = false) {
    const e = estado();
    const alvo = el.querySelector("[data-fx-host]");
    if (!e.ctx || !alvo || !FX_VISTAS.has(e.vista)) {
      corrida.parar();
      noite.parar();
      if (demo.ativo)
        desligarDemo();
      return;
    }
    if (demo.ativo && demo.vista !== e.vista)
      desligarDemo();
    const efeitos = efeitosAtivos();
    fase(e.vista, e);
    preferencias(alvo);
    deck(e.vista);
    const dur = `${demo.ativo ? Math.min(900, (PASSO_MS[demo.vel] ?? 1300) * 0.85) : 900}ms`;
    if (e.vista === "corrida") {
      noite.parar();
      corrida.montar(alvo);
      corrida.raiz?.style.setProperty("--dur", dur);
      corrida.atualizar({
        dados: demo.ativo ? quadroCorrida(demo.i) : e.snap?.dados ?? null,
        status: demo.ativo ? "ok" : e.snap?.status ?? "carregando",
        cargo: e.ctx.cargo,
        byId: demo.ativo ? new Map : e.ctx.byId,
        avatar: e.ctx.avatar,
        cor: e.cor,
        hist: demo.ativo ? histCorrida(demo.i) : e.hist,
        efeitos,
        salto,
        simulado: demo.ativo || !!e.simulado,
        anunciar,
        som
      });
    } else {
      corrida.parar();
      noite.montar(alvo);
      noite.raiz?.style.setProperty("--dur", dur);
      noite.atualizar({
        nac: demo.ativo ? quadroNoite(demo.i) : e.nac,
        cargo: demo.ativo ? "Presidente" : e.ctx.cargo,
        mapa: e.mapa,
        mundo: e.mundo,
        exterior: e.exterior && demo.ativo ? { ...e.exterior, nac: quadroNoite(demo.i), simulado: true } : e.exterior,
        byId: demo.ativo ? new Map : e.ctx.byId,
        avatar: e.ctx.avatar,
        cor: e.cor,
        efeitos,
        salto,
        simulado: demo.ativo || !!e.simulado,
        anunciar,
        som
      });
    }
  }
  function passo() {
    if (!demo.ativo || !demo.tocando)
      return;
    if (demo.i >= PASSOS - 1) {
      demo.tocando = false;
      sync();
      return;
    }
    demo.i++;
    sync();
    if (demo.i >= PASSOS - 1) {
      demo.tocando = false;
      sync();
      return;
    }
    demo.timer = window.setTimeout(passo, PASSO_MS[demo.vel] ?? 1300);
  }
  const tocar = () => {
    parar();
    demo.tocando = true;
    demo.timer = window.setTimeout(passo, 250);
    sync();
  };
  return {
    sync,
    clique(t) {
      if (t.dataset.fxPref) {
        if (t.dataset.fxPref === "fx")
          gravarPref(CHAVE_FX, !lerPref(CHAVE_FX));
        else {
          gravarPref(CHAVE_SOM, !lerPref(CHAVE_SOM));
          som.desbloquear();
        }
        sync();
        return true;
      }
      if ("demoToggle" in t.dataset) {
        som.desbloquear();
        if (demo.ativo) {
          desligarDemo();
          sync(true);
          return true;
        }
        demo.ativo = true;
        demo.i = PASSO_INICIAL;
        demo.vel = 1;
        demo.vista = estado().vista;
        if (movimentoReduzido()) {
          demo.tocando = false;
          sync(true);
        } else {
          sync(true);
          tocar();
        }
        return true;
      }
      if (t.dataset.demo) {
        som.desbloquear();
        if (t.dataset.demo === "play") {
          if (demo.tocando) {
            demo.tocando = false;
            parar();
            sync();
          } else {
            if (demo.i >= PASSOS - 1) {
              demo.i = 0;
              sync(true);
            }
            tocar();
          }
        } else if (t.dataset.demo === "reinicia") {
          demo.i = 0;
          sync(true);
          tocar();
        } else if (t.dataset.demo === "vel") {
          demo.vel = Number(t.dataset.vel) || 1;
          sync();
        }
        return true;
      }
      return false;
    },
    entrada(e) {
      const t = e.target;
      if (t.id !== "demo-scrub")
        return false;
      demo.tocando = false;
      parar();
      demo.i = Math.min(PASSOS - 1, Math.max(0, Number(t.value) || 0));
      sync(true);
      return true;
    },
    reiniciar() {
      desligarDemo();
      corrida.parar();
      noite.parar();
    },
    parar() {
      desligarDemo();
      corrida.parar();
      noite.parar();
    }
  };
}

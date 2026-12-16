import { createFeed } from "./apuracao-feed.js";
import { createBrasilFeed, ufsDo } from "./apuracao-uf.js";
import { tseUrl, TSE_BASE, turnoDe } from "./apuracao-tse.js";
import { gravarTurno, lerTurno } from "./apuracao-turno.js";
import { registrar } from "./apuracao-graficos.js";
import { createCores } from "./apuracao-nacional.js";
import { PALETA, RESTO } from "./apuracao-mapa.js";
import { idade, relogio, repaint, semRelogio } from "./apuracao-dom.js";
import { createProjecao } from "./apuracao-projecao-estado.js";
import { atualizar, vazio } from "./apuracao-novidades.js";
import { atualizar as atualizarEleitos, vazio as vazioEleitos } from "./apuracao-eleitos.js";
import { renderApuracao, vistasDe } from "./apuracao.js";
import { LIMITE_MAXIMO, LIMITE_INICIAL } from "./apuracao-maisvotados.js";
import { renderPainel } from "./apuracao-painel.js";
import { PAGE_MUN } from "./apuracao-municipios-view.js";
import { criarFx } from "./apuracao-fx-mount.js";
import { criarFonteSim } from "./apuracao-sim-fonte.js";
import { agoraSim } from "./apuracao-sim.js";
import { criarTopo } from "./apuracao-sim-mount.js";
import { createChance } from "./apuracao-chance.js";
import { chanceProps, criarMunicipais, criarPontos, exteriorProps } from "./apuracao-mount-props.js";
import { criarTelaCheia } from "./apuracao-tela-cheia.js";
import { criarAvisos, novosAvisos } from "./apuracao-aviso.js";
import { caminhoCurto } from "./apuracao-link.js";
import { disputasDoGiro, GIRO_MS, proxima } from "./apuracao-giro.js";
const PAGE = 40;
const UMA_VAGA = new Set(["Presidente", "Governador"]);
export function mountApuracao(el) {
  let ctx = null;
  let base = null;
  let giro = 0;
  let pendente = null;
  const avisos = criarAvisos();
  let snap = null;
  let nac = null;
  let hist = [];
  let novidades = vazio();
  let eleitos = vazioEleitos();
  let turno = lerTurno();
  let limit = PAGE;
  let bu;
  let buCarregando = false;
  let buBusca = "";
  let buLimit = PAGE;
  let buChave = "";
  let buUf = null;
  let maisVotadosLimite = LIMITE_INICIAL;
  let vista = "placar";
  let modoMapa = "lider";
  let selUf = null;
  let mapa;
  let buscandoMapa = false;
  let mundo;
  let buscandoMundo = false;
  let painted = null;
  let raf = 0;
  const cor = createCores(PALETA, RESTO);
  const projecao = createProjecao();
  const leitorChance = createChance();
  const tela = criarTelaCheia(el, (c) => {
    if (!c)
      pararGiro();
    painted = null;
    seguir();
    paint();
  });
  const cheia = () => tela.ativa();
  const corCamara = createCores(PALETA, RESTO);
  const topo = document.createElement("div");
  const extras = document.createElement("div");
  extras.className = "apu-topo-linha apu-extras";
  extras.innerHTML = `<button type="button" class="ghost" data-avisos></button><button type="button" class="ghost" data-giro hidden></button><button type="button" class="ghost" data-link>Copiar link</button>`;
  const corpo = document.createElement("div");
  el.replaceChildren(topo, extras, corpo);
  const ROTULO_AVISO = { indisponivel: "Avisos: indisponíveis neste navegador", bloqueado: "Avisos: bloqueados no navegador", ligado: "Avisos: ligados", desligado: "Avisos: desligados" };
  const sincExtras = () => {
    const a = extras.querySelector("[data-avisos]");
    const e = avisos.estado();
    a.textContent = ROTULO_AVISO[e];
    a.disabled = e === "indisponivel" || e === "bloqueado";
    a.setAttribute("aria-pressed", String(e === "ligado"));
    a.title = "Notificação do navegador quando o TSE marca alguém eleito ou o Radar prova um eleito ou o 2º turno, com a aba em segundo plano";
    const g = extras.querySelector("[data-giro]");
    g.hidden = !cheia();
    g.textContent = giro ? "Rodar disputas: ligado" : "Rodar disputas: desligado";
    g.setAttribute("aria-pressed", String(!!giro));
  };
  const anuncio = document.createElement("div");
  anuncio.className = "sr";
  anuncio.setAttribute("aria-live", "polite");
  el.after(anuncio);
  const getJson = (url) => fetch(url).then((r) => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)));
  const munis = criarMunicipais(getJson, () => paint());
  const munPontos = criarPontos(getJson, () => paint());
  let munSel = null;
  let munCenario = { modo: "pesquisa", alvo: 0.5 };
  let munFiltro = { uf: "", busca: "" };
  let munLimit = PAGE_MUN;
  const precisaMun = () => !!ctx && (vista === "municipios" || vista === "chance" || vista === "exterior" || vista === "noite" && ctx.cargo === "Presidente" || cheia() && UMA_VAGA.has(ctx.cargo) && turnoDe(ctx.cargo, turno) === 2);
  const munProps = () => {
    if (vista !== "municipios" || !ctx || simAtivo())
      return null;
    const disputa = munis.disputa(ctx);
    const arquivo = munis.arquivo(ctx);
    const corrida = ctx.exp?.corridas?.find((x) => x.cargo === ctx.cargo && x.uf === ctx.uf);
    const d = snap?.dados;
    const ca = d?.candidatos.find((c) => c.id === arquivo?.a.sq), cb = d?.candidatos.find((c) => c.id === arquivo?.b.sq);
    const oficial = d && d.fase !== "aguardando" && ca && cb && d.secoes.total > 0 ? { a: ca.pct, b: cb.pct, secoes: Math.floor(d.secoes.totalizadas / d.secoes.total * 1000) / 1000 } : null;
    return { indice: munis.indice(), arquivo, disputa, cenario: munCenario, filtro: munFiltro, limit: munLimit, confrontos: corrida?.confrontos, ultimaPesquisa: corrida?.ultima, oficial, mapa: { pontos: munPontos.pontos(), geo: mapa, sel: munSel } };
  };
  const estadoMun = () => ({ ctx, turno, snap, nac, indice: munis.indice(), disputa: munis.disputa(ctx), arquivo: munis.arquivo(ctx), simulado: simAtivo(), idSim: sim.idDe });
  const chanceDe = () => ctx && (vista === "chance" || cheia()) && UMA_VAGA.has(ctx.cargo) ? chanceProps(estadoMun(), leitorChance) : null;
  const exteriorDe = () => ctx && (vista === "exterior" || cheia()) ? exteriorProps(estadoMun()) : null;
  const sim = criarFonteSim({
    params: () => getJson("data/municipal/index.json").then((i) => i.params),
    onPronto: () => {
      if (simAtivo())
        aplicarSim(true);
    }
  });
  const simAtivo = () => ui.fonte() === "sim";
  const ctxVista = () => simAtivo() ? { ...ctx, byId: new Map, exp: undefined } : ctx;
  const fx = criarFx({ el: corpo, anunciar: (txt) => {
    anuncio.textContent = txt;
  }, estado: () => ({ ctx: ctx && ctxVista(), vista, snap, nac, hist, mapa, mundo, exterior: ctx && vista === "noite" ? exteriorProps(estadoMun()) : null, cor, simulado: simAtivo() }) });
  const nacional = () => !!ctx && (vista === "mapa" || vista === "camara" || vista === "maisvotados" || vista === "noite" || ctx.cargo === "Presidente" && (vista === "projecao" || vista === "chance" || vista === "exterior" || cheia()));
  const velha = (s) => s === "erro" || s === "ausente";
  const fontesProj = (s, n) => ctx.cargo === "Presidente" ? Object.entries(n?.ufs ?? {}).map(([id, u]) => [id, u.dados, velha(u.status)]) : [[ctx.uf, s?.dados ?? null, velha(s?.status)]];
  const comProjecao = () => !!ctx && (vista === "projecao" || cheia() && UMA_VAGA.has(ctx.cargo) && turnoDe(ctx.cargo, turno) === 1);
  const projDe = () => {
    if (!comProjecao())
      return null;
    const presidente = ctx.cargo === "Presidente";
    if (presidente && !(nac?.ciclo >= 1))
      return null;
    return { ...projecao.ler(fontesProj(snap, nac)), esperadas: presidente ? ufsDo(ctx.cargo).length : 1 };
  };
  const paint = () => {
    if (!ctx)
      return;
    const simulado = simAtivo();
    const c = vista === "camara" ? corCamara : cor;
    const ch = cheia() ? chanceDe() : null, ex = cheia() ? exteriorDe() : null;
    const html = cheia() ? renderPainel({ cargo: ctx.cargo, uf: ctx.uf, turno, snap, nac, mapa, cor, novidades: novidades.itens, simulado, chance: ch ? { ...ch, cargo: ctx.cargo, cor, simulado } : null, proj: projDe(), exterior: ex ? { ...ex, cor, turno: turnoDe(ctx.cargo, turno) } : null }) : renderApuracao({ ...ctxVista(), turno, snap, nac, proj: projDe(), mun: munProps(), chance: chanceDe(), exterior: exteriorDe(), bu, buCarregando, buBusca, buLimit, buUf: buUfDe(), buUfOpcoes: ctx.cargo === "Presidente" ? ufsDo("Presidente") : [], simulado, hist, novidades: novidades.itens, eleitos, limit, maisVotadosLimite, vista, modoMapa, selUf, mapa, cor: c });
    const key = semRelogio(html);
    const quando = corpo.querySelector("#apu-quando");
    if (key === painted && quando) {
      quando.textContent = relogio(html) ?? quando.textContent;
      const i = corpo.querySelector("#apu-idade");
      if (i)
        i.textContent = idade(html) ?? i.textContent;
      fx.sync();
      ui.sync();
      sincExtras();
      return;
    }
    painted = key;
    repaint(corpo, html);
    fx.sync();
    ui.sync();
    sincExtras();
  };
  const agendar = () => {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        paint();
      });
  };
  const registrarSnap = (s) => {
    if (s.dados && s.status === "ok") {
      hist = registrar(hist, s.dados);
      if (ctx) {
        const antes = novidades.itens;
        novidades = atualizar(novidades, s.dados, ctx);
        eleitos = atualizarEleitos(eleitos, s.dados, ctx);
        if (!simAtivo())
          avisos.avisar(`${ctx.cargo}${ctx.uf === "BR" ? "" : ` · ${ctx.uf}`}`, novosAvisos(antes, novidades.itens));
      }
    }
  };
  const zerarSessao = () => {
    limit = PAGE;
    maisVotadosLimite = LIMITE_INICIAL;
    hist = [];
    novidades = vazio();
    eleitos = vazioEleitos();
    projecao.reiniciar();
    bu = undefined;
    buChave = "";
    buBusca = "";
    buLimit = PAGE;
    buUf = null;
  };
  const feed = createFeed({ visible: () => !document.hidden || avisos.ativo(), onChange: (s) => {
    if (simAtivo())
      return;
    snap = s;
    registrarSnap(s);
    paint();
  } });
  const brasil = createBrasilFeed({ url: (c, uf) => tseUrl(c, uf, TSE_BASE, turnoDe(c, turno)), onChange: (s) => {
    if (simAtivo())
      return;
    nac = s;
    agendar();
  } });
  const aplicarSim = (salto) => {
    if (!ctx)
      return;
    const k = ui.passo();
    const t = turnoDe(ctx.cargo, turno);
    const p = { cargo: ctx.cargo, uf: ctx.uf, turno: t };
    const comNac = nacional();
    sim.preparar(p, comNac);
    const snapEm = (i) => ({ url: null, ...sim.quadro(p, i), buscadoEm: agoraSim(i, t) });
    const nacEm = (i) => ({
      cargo: ctx.cargo,
      ciclo: sim.pronto(p, true) ? i + 1 : 0,
      buscadoEm: agoraSim(i, t),
      ufs: Object.fromEntries(ufsDo(ctx.cargo).map((uf) => [uf, { ...sim.quadro({ ...p, uf }, i), buscadoEm: agoraSim(i, t) }]))
    });
    if (salto) {
      zerarSessao();
      fx.reiniciar();
      if (sim.pronto(p, comNac))
        for (let i = 0;i < k; i++) {
          const s = snapEm(i);
          registrarSnap(s);
          if (comProjecao())
            projecao.ler(fontesProj(s, comNac ? nacEm(i) : null));
        }
    }
    snap = snapEm(k);
    nac = comNac ? nacEm(k) : null;
    registrarSnap(snap);
    paint();
  };
  const ui = criarTopo({
    topo,
    mudarFonte: (f) => {
      painted = null;
      selUf = null;
      snap = null;
      nac = null;
      zerarSessao();
      fx.reiniciar();
      if (f === "sim") {
        feed.stop();
        brasil.stop();
      } else
        sim.parar();
      seguir();
      paint();
    },
    irPara: (_k, salto) => aplicarSim(salto),
    pronto: () => !ctx || sim.pronto({ cargo: ctx.cargo, uf: ctx.uf, turno: turnoDe(ctx.cargo, turno) }, nacional()),
    telaCheia: () => tela.alternar(),
    cheia: () => tela.ativa()
  });
  const carregarMapa = () => {
    if (mapa || buscandoMapa)
      return;
    buscandoMapa = true;
    mapa = undefined;
    fetch("mapa-uf.json").then((r) => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))).then((m) => {
      mapa = m;
    }).catch((e) => {
      console.error("apuração: mapa", e);
      mapa = null;
    }).then(() => {
      buscandoMapa = false;
      paint();
    });
  };
  const carregarMundo = () => {
    if (mundo || buscandoMundo)
      return;
    buscandoMundo = true;
    mundo = undefined;
    getJson("mapa-mundo.json").then((m) => {
      mundo = m;
    }).catch((e) => {
      console.error("apuração: mapa-múndi", e);
      mundo = null;
    }).then(() => {
      buscandoMundo = false;
      paint();
    });
  };
  const buUfDe = () => buUf ?? selUf ?? (ctx?.uf === "BR" ? ctx.ufEleitor ?? "SP" : ctx?.uf ?? "SP");
  const carregarBu = () => {
    if (!ctx || simAtivo())
      return;
    const uf = buUfDe();
    const t = turnoDe(ctx.cargo, turno);
    const chave = `${uf}|${ctx.cargo}|${t}`;
    if (chave === buChave)
      return;
    buChave = chave;
    bu = undefined;
    buCarregando = true;
    const slug = ctx.cargo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z]+/g, "-");
    const base = `data/bu/${uf.toLowerCase()}-${slug}`;
    const um = (url) => getJson(url);
    (t === 2 ? um(`${base}-2t.json`).catch(() => um(`${base}-1t.json`)) : um(`${base}-1t.json`)).then((b) => {
      bu = b;
    }).catch(() => {
      bu = null;
    }).then(() => {
      buCarregando = false;
      paint();
    });
  };
  const seguirMapa = () => {
    if (vista === "noite")
      carregarMundo();
    if (vista === "mapa" || vista === "noite" || vista === "municipios" || cheia() && ctx?.cargo === "Presidente")
      carregarMapa();
    if (vista === "municipios")
      munPontos.carregar();
    if (simAtivo())
      return;
    if (nacional())
      brasil.follow(ctx.cargo);
    else {
      brasil.stop();
      nac = null;
    }
  };
  const seguir = () => {
    if (!ctx)
      return;
    if (precisaMun())
      munis.carregar(ctx);
    if (vista === "boletim")
      carregarBu();
    if (simAtivo()) {
      seguirMapa();
      aplicarSim(true);
      return;
    }
    feed.follow(tseUrl(ctx.cargo, ctx.uf, TSE_BASE, turnoDe(ctx.cargo, turno)));
    seguirMapa();
  };
  const escolher = (uf) => {
    selUf = selUf === uf ? null : uf;
    paint();
    anuncio.textContent = selUf ? corpo.querySelector(".apu-uf")?.textContent.replace(/\s+/g, " ").trim() ?? "" : "";
  };
  const irPara = (c) => {
    ctx = { ...base, cargo: c.cargo, uf: c.uf };
    zerarSessao();
    selUf = null;
    fx.reiniciar();
    brasil.stop();
    nac = null;
    painted = null;
    if (!vistasDe(ctx.cargo, turnoDe(ctx.cargo, turno)).includes(vista))
      vista = "placar";
    seguir();
    paint();
  };
  const pararGiro = () => {
    if (!giro)
      return;
    clearInterval(giro);
    giro = 0;
    if (base && ctx && (ctx.cargo !== base.cargo || ctx.uf !== base.uf))
      irPara(base);
  };
  const ligarGiro = () => {
    if (!base || !ctx)
      return;
    const lista = disputasDoGiro(base.ufEleitor ?? (base.uf === "BR" ? "SP" : base.uf));
    giro = window.setInterval(() => {
      if (ctx)
        irPara(proxima(lista, ctx));
    }, GIRO_MS);
  };
  const copiarLink = async (b) => {
    if (!ctx)
      return;
    const url = `${location.origin}${caminhoCurto({ cargo: ctx.cargo, uf: ctx.uf, vista, turno: turnoDe(ctx.cargo, turno), passo: simAtivo() ? ui.passo() : undefined })}`;
    let ok = true;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      ok = false;
    }
    if (!ok) {
      history.replaceState(null, "", url);
    }
    b.textContent = ok ? "Link copiado" : "Link na barra de endereço";
    anuncio.textContent = b.textContent;
    setTimeout(() => {
      b.textContent = "Copiar link";
    }, 2500);
  };
  extras.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-avisos], [data-giro], [data-link]");
    if (!t)
      return;
    if ("avisos" in t.dataset) {
      await avisos.alternar();
      sincExtras();
    } else if ("giro" in t.dataset) {
      if (giro)
        pararGiro();
      else
        ligarGiro();
      sincExtras();
    } else if ("link" in t.dataset)
      copiarLink(t);
  });
  el.addEventListener("click", (e) => {
    const t = e.target.closest("[data-vista], [data-turno], [data-modo-mapa], [data-uf], [data-abrir-uf], [data-mun-modo], [data-mun-uf], [data-mun-pt], [data-fx-pref], [data-demo-toggle], [data-demo], #apu-mais, #mun-mais, #mv-mais, #bu-mais");
    if (!t)
      return;
    if (fx.clique(t))
      return;
    if (t.id === "apu-mais") {
      limit += PAGE;
      paint();
    } else if (t.id === "bu-mais") {
      buLimit += PAGE;
      paint();
    } else if (t.id === "mv-mais") {
      maisVotadosLimite = LIMITE_MAXIMO;
      paint();
    } else if (t.id === "mun-mais") {
      munLimit += PAGE_MUN;
      paint();
    } else if (t.dataset.munModo) {
      munCenario = { modo: t.dataset.munModo, alvo: t.dataset.alvo ? Number(t.dataset.alvo) : munCenario.alvo };
      munLimit = PAGE_MUN;
      paint();
    } else if (t.dataset.munPt) {
      munSel = munSel === t.dataset.munPt ? null : t.dataset.munPt;
      paint();
    } else if (t.dataset.munUf) {
      munFiltro = { ...munFiltro, uf: munFiltro.uf === t.dataset.munUf ? "" : t.dataset.munUf };
      munLimit = PAGE_MUN;
      paint();
    } else if (t.dataset.turno) {
      const novo = t.dataset.turno === "2" ? 2 : 1;
      if (novo === turno)
        return;
      turno = novo;
      gravarTurno(turno);
      zerarSessao();
      selUf = null;
      fx.reiniciar();
      const ef = turnoDe(ctx.cargo, turno);
      if (!vistasDe(ctx.cargo, ef).includes(vista))
        vista = "placar";
      brasil.stop();
      nac = null;
      seguir();
      paint();
    } else if (t.dataset.vista) {
      vista = t.dataset.vista;
      seguir();
      paint();
    } else if (t.dataset.modoMapa) {
      modoMapa = t.dataset.modoMapa;
      paint();
    } else if (t.dataset.abrirUf) {
      vista = "placar";
      seguirMapa();
      ctx.abrirUf?.(t.dataset.abrirUf);
    } else if (t.dataset.uf)
      escolher(t.dataset.uf);
  });
  let mudando = false;
  el.addEventListener("change", (e) => {
    const t = e.target;
    if (mudando)
      return;
    if (t.id === "mun-uf") {
      munFiltro = { ...munFiltro, uf: t.value };
      munLimit = PAGE_MUN;
    } else if (t.id === "mun-busca") {
      munFiltro = { ...munFiltro, busca: t.value.trim() };
      munLimit = PAGE_MUN;
    } else if (t.id === "mun-alvo") {
      munCenario = { modo: "meu", alvo: Number(t.value) / 100 };
      munLimit = PAGE_MUN;
    } else if (t.id === "bu-busca") {
      buBusca = t.value.trim();
      buLimit = PAGE;
    } else if (t.id === "bu-uf") {
      buUf = t.value;
      buChave = "";
      buBusca = "";
      buLimit = PAGE;
      carregarBu();
    } else
      return;
    mudando = true;
    try {
      paint();
    } finally {
      mudando = false;
    }
  });
  el.addEventListener("input", (e) => {
    if (fx.entrada(e))
      return;
    const t = e.target;
    if (t.id === "mun-alvo") {
      const o = el.querySelector("#mun-alvo-txt");
      if (o)
        o.textContent = `${Number(t.value).toFixed(1).replace(".", ",")}%`;
    }
  });
  el.addEventListener("keydown", (e) => {
    const t = e.target.closest?.("path[data-uf]");
    if (t && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      escolher(t.dataset.uf);
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !simAtivo()) {
      feed.refresh();
      if (nacional())
        brasil.refresh();
    }
  });
  window.addEventListener("online", () => {
    if (!simAtivo()) {
      feed.refresh();
      if (nacional())
        brasil.refresh();
    }
  });
  return {
    restaurar(v) {
      pendente = v;
      if (v.vista)
        vista = v.vista;
      if (v.turno) {
        turno = v.turno;
        gravarTurno(turno);
      }
    },
    show(next) {
      clearInterval(giro);
      giro = 0;
      base = next;
      const lido = lerTurno();
      const mudou = lido !== turno;
      turno = lido;
      if (mudou) {
        brasil.stop();
        nac = null;
      }
      const outra = mudou || !ctx || ctx.cargo !== next.cargo || ctx.uf !== next.uf;
      if (outra) {
        zerarSessao();
        munSel = null;
        munFiltro = { uf: "", busca: "" };
        munLimit = PAGE_MUN;
        fx.reiniciar();
      }
      if (!ctx || ctx.cargo !== next.cargo)
        selUf = null;
      ctx = next;
      const ef = turnoDe(next.cargo, turno);
      if (!vistasDe(next.cargo, ef).includes(vista))
        vista = "placar";
      seguir();
      paint();
      if (pendente) {
        const p = pendente;
        pendente = null;
        if (p.passo !== undefined)
          ui.abrirSim(p.passo);
      }
    },
    hide() {
      clearInterval(giro);
      giro = 0;
      base = null;
      tela.sair(false);
      ui.pausar();
      fx.parar();
      feed.stop();
      brasil.stop();
      sim.parar();
      ctx = null;
      snap = null;
      nac = null;
      painted = null;
      anuncio.textContent = "";
    }
  };
}

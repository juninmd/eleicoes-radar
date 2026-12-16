import { parseApuracao } from "./apuracao-tse.js";
import { intervaloDe, POLL_LENTO_MS } from "./apuracao-ritmo.js";
export const POLL_MS = 60000;

export class HttpError extends Error {
  constructor(status) {
    super(`o TSE respondeu HTTP ${status}`);
    this.status = status;
  }
}
const TIMEOUT_MS = 20000;
export const BACKOFF_MAX_MS = POLL_LENTO_MS;
export const esperaComRecuo = (base, falhas) => falhas <= 1 ? base : Math.min(base * 2 ** (falhas - 1), BACKOFF_MAX_MS);
export const versaoDe = (d) => {
  const dia = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d?.versao?.data ?? "");
  const hora = /^(\d{2}):(\d{2}):(\d{2})$/.exec(d?.versao?.hora ?? "");
  return dia && hora ? Number(`${dia[3]}${dia[2]}${dia[1]}${hora[1]}${hora[2]}${hora[3]}`) : NaN;
};
export const maisRecente = (novo, atual) => atual && versaoDe(novo) < versaoDe(atual) ? atual : novo;
function explain(e, timedOut) {
  if (timedOut)
    return new Error("o TSE não respondeu a tempo");
  if (e instanceof HttpError || e?.name === "AbortError")
    return e;
  if (e instanceof SyntaxError)
    return new Error("arquivo do TSE ilegível");
  if (e instanceof TypeError)
    return new Error("sem conexão com o TSE");
  return e;
}
export async function loadResultado(url, signal, timeoutMs = TIMEOUT_MS) {
  const ctl = new AbortController;
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctl.abort();
  }, timeoutMs);
  const relay = () => ctl.abort();
  signal?.addEventListener("abort", relay);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: "no-cache" });
    if (!r.ok)
      throw new HttpError(r.status);
    const parsed = parseApuracao(await r.json());
    if (!parsed)
      throw new Error("formato do arquivo do TSE não reconhecido");
    return parsed;
  } catch (e) {
    throw explain(e, timedOut);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", relay);
  }
}
export function createFeed({ load = loadResultado, onChange, every, timers = { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t) }, visible = () => !document.hidden, now = () => new Date }) {
  let url = null;
  let token = 0;
  let timer = null;
  let ctl = null;
  let snap = { url: null, status: "carregando", dados: null, buscadoEm: null, erro: null };
  let falhas = 0;
  const espera = () => typeof every === "number" ? every : (every ?? ((s) => intervaloDe(s.dados, now(), POLL_MS)))(snap);
  const proxima = () => esperaComRecuo(espera(), falhas);
  const notify = () => {
    try {
      onChange({ ...snap });
    } catch (e) {
      console.error("apuração: falha ao desenhar", e);
    }
  };
  const emit = (patch) => {
    snap = { ...snap, ...patch };
    notify();
  };
  const cancel = () => {
    token++;
    ctl?.abort();
    timers.clear(timer);
    timer = null;
  };
  async function tick() {
    const mine = token;
    if (!visible()) {
      timer = timers.set(tick, espera());
      return;
    }
    ctl = new AbortController;
    let patch;
    let falhou = false;
    try {
      patch = { status: "ok", dados: maisRecente(await load(url, ctl.signal), snap.dados), buscadoEm: now(), erro: null };
    } catch (e) {
      patch = e instanceof HttpError && e.status === 404 ? { status: "ausente", erro: null } : { status: "erro", erro: e?.message || "falha ao consultar o TSE" };
      falhou = patch.status === "erro";
    }
    if (mine !== token)
      return;
    if (falhou)
      falhas++;
    else
      falhas = 0;
    emit(patch);
    timer = timers.set(tick, proxima());
  }
  return {
    follow(next) {
      if (next === url)
        return;
      cancel();
      falhas = 0;
      url = next;
      snap = { url, status: "carregando", dados: null, buscadoEm: null, erro: null };
      notify();
      tick();
    },
    refresh() {
      if (url === null)
        return;
      cancel();
      tick();
    },
    stop() {
      cancel();
      falhas = 0;
      url = null;
    }
  };
}

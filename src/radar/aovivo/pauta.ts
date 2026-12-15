// Agenda alerts: a subscriber follows bills; when one shows up in the Plenário or committee agenda of the next days, that subscriber (only) gets
// a push. The push has no text, so the notice waits in a per-subscriber mailbox that sw.js empties right after waking. The text states a fact
// ("entrou na pauta de terça"), never a forecast. The mailbox lives in memory: a restart loses at most notices not yet shown.
import { endpointValido } from "./push.js";
import type { Armazem } from "./armazem.js";
import type { Push } from "./push.js";

export interface Aviso { id: string; titulo: string; texto: string; t: number }
export const MAX_SEGUIDOS = 20;
const API = "https://dadosabertos.camara.leg.br/api/v2";
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

interface ItemApi { titulo?: string | null; proposicao_?: { id?: number } | null; proposicaoRelacionada_?: { id?: number } | null }
interface EventoApi { id: number; dataHoraInicio: string }
export type Buscar = (url: string) => Promise<unknown>;

const buscarHttp: Buscar = async (url) => {
  const r = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`${url} -> ${r.status}`);
  return ((await r.json()) as { dados: unknown }).dados;
};
const dia = (d: Date) => d.toISOString().slice(0, 10);
// 2026-12-15T14:00 is Brasília wall time with no zone: read it as a plain date, never through the server's timezone.
const semana = (inicio: string) => DIAS[new Date(`${inicio.slice(0, 10)}T12:00:00Z`).getUTCDay()]!;

export interface PautaOpts { armazem: Armazem; push: Push; buscar?: Buscar; agora?: () => number; dias?: number; maxEventos?: number }

export function criarPauta({ armazem, push, buscar = buscarHttp, agora = Date.now, dias = 7, maxEventos = 80 }: PautaOpts) {
  const caixas = new Map<string, Aviso[]>();
  const valido = (endpoint: unknown) => { const u = endpointValido(endpoint); return u && push.inscrito(u.href) ? u.href : null; };
  const doEndpoint = (href: string) => armazem.seguidos().filter(([e]) => e === href);

  return {
    seguir(endpoint: unknown, prop: unknown): "ok" | "invalido" | "limite" {
      const href = valido(endpoint);
      if (!href || typeof prop !== "number" || !Number.isInteger(prop) || prop < 1 || prop > 1e9) return "invalido";
      const meus = doEndpoint(href);
      if (!meus.some(([, p]) => p === prop) && meus.length >= MAX_SEGUIDOS) return "limite";
      armazem.seguir(href, prop);
      return "ok";
    },
    deixar(endpoint: unknown, prop: unknown): boolean {
      const href = valido(endpoint);
      if (!href || typeof prop !== "number") return false;
      armazem.deixar(href, prop);
      return true;
    },
    meus(endpoint: unknown): number[] | null {
      const href = valido(endpoint);
      return href ? doEndpoint(href).map(([, p]) => p) : null;
    },
    /** Hands over (and forgets) what is waiting for this subscriber. */
    caixa(endpoint: unknown): Aviso[] {
      const u = endpointValido(endpoint);
      const lista = (u && caixas.get(u.href)) || [];
      if (u) caixas.delete(u.href);
      return lista;
    },
    /** One round: look at the agenda of the next days and wake whoever follows a bill that is on it. Returns how many notices were queued. */
    async verificar(): Promise<number> {
      const segue = armazem.seguidos();
      if (!segue.length) return 0; // nobody to tell: do not ask the Câmara
      const hoje = new Date(agora());
      const eventos = (await buscar(`${API}/eventos?dataInicio=${dia(hoje)}&dataFim=${dia(new Date(hoje.getTime() + dias * 864e5))}&itens=100&ordenarPor=dataHoraInicio&ordem=ASC`)) as EventoApi[];
      const naPauta = new Map<number, { evento: number; inicio: string; titulo: string }>(); // bill id -> the latest event that carries it
      for (const e of eventos.slice(0, maxEventos)) {
        const itens = (await buscar(`${API}/eventos/${e.id}/pauta`).catch(() => [])) as ItemApi[];
        for (const i of itens) for (const id of [i.proposicaoRelacionada_?.id, i.proposicao_?.id]) {
          if (id && (naPauta.get(id)?.evento ?? 0) < e.id) naPauta.set(id, { evento: e.id, inicio: e.dataHoraInicio, titulo: i.titulo || "Projeto acompanhado" });
        }
      }
      const acordar = new Set<string>();
      let n = 0;
      for (const [endpoint, prop, ultimo] of segue) {
        const hit = naPauta.get(prop);
        if (!hit || hit.evento <= ultimo) continue;
        const fila = caixas.get(endpoint) ?? [];
        fila.push({ id: `pauta-${prop}-${hit.evento}`, titulo: "Entrou na pauta", texto: `${hit.titulo} está na pauta de ${semana(hit.inicio)}, ${hit.inicio.slice(8, 10)}/${hit.inicio.slice(5, 7)}.`, t: agora() });
        caixas.set(endpoint, fila.slice(-5));
        armazem.avisou(endpoint, prop, hit.evento);
        acordar.add(endpoint);
        n++;
      }
      if (acordar.size) await push.notificar([...acordar]);
      return n;
    },
  };
}
export type Pauta = ReturnType<typeof criarPauta>;

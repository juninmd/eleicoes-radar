// Short share links, /c/..., whose only job is to give chat apps and crawlers a page with its own title, description and image: the
// hash of the app (#cand=…, #apuracao?…) never reaches a server, so every hash link looked the same. A person lands on the same hash.
// No photo, no score and no recommendation in the text (README invariants); everything shown comes from a validated, escaped value.
import { join } from "node:path";
import { codificar, decodificar } from "../../web/apuracao-link.js";
import { FEED_PATH, SITE } from "./site.js";

const NOME = "Radar do Voto 2026";
const AVISO = "Dados oficiais, sem recomendação de voto.";
const ABAS: Record<string, [string, string]> = {
  aovivo: ["Ao vivo: apuração das eleições", "Acompanhe a apuração direto do TSE, com mapa, duelo do 2º turno e acontecimentos."],
  auditoria: ["Auditoria: testes estatísticos das urnas", "Testes estatísticos dos boletins de urna de 2002 a 2026, com os limites de cada teste."],
  historico: ["Histórico das eleições presidenciais", "Resultado das eleições presidenciais de 1989 a 2022."],
  camara: ["Câmara: votações, pauta e tramitação", "Votações, pauta e tramitação de projetos na Câmara dos Deputados."],
};
// A single `Link` is either a fixed tab or something to look up; `hash` is where the person lands.
export interface Previa { hash: string; titulo: string; descricao: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export type Achar = (uf: string, sq: string) => Promise<{ nome: string; cargo: string; partido: string } | null>;

/** Reads the candidate out of web/data/uf/<UF>.json; null when the data is not there. Cached by UF so a crawler burst reads each file once. */
const porRaiz = new Map<string, Achar>();
export const acharEm = (root: string): Achar => porRaiz.get(root) ?? porRaiz.set(root, criarAchar(root)).get(root)!;
function criarAchar(root: string): Achar {
  const cache = new Map<string, Promise<Map<string, { nome: string; cargo: string; partido: string }>>>();
  return async (uf, sq) => {
    let p = cache.get(uf);
    if (!p) {
      p = (async () => {
        const f = Bun.file(join(root, "data", "uf", `${uf}.json`));
        const m = new Map<string, { nome: string; cargo: string; partido: string }>();
        if (!(await f.exists())) return m;
        for (const c of (await f.json()) as { id: string; urna?: string | null; nome: string; cargo: string; partido: string }[]) m.set(String(c.id), { nome: c.urna || c.nome, cargo: c.cargo, partido: c.partido });
        return m;
      })().catch(() => new Map());
      cache.set(uf, p);
    }
    return (await p).get(sq) ?? null;
  };
}

export async function resolver(path: string, search: string, achar: Achar): Promise<Previa | null> {
  const partes = path.replace(/^\/c\//, "").split("/");
  const [tipo, a, b] = partes;
  // hasOwn, not ABAS[tipo]: "/c/constructor" would otherwise find the prototype and crash the page.
  if (partes.length === 1 && tipo && Object.hasOwn(ABAS, tipo)) return { hash: `#${tipo}`, titulo: ABAS[tipo]![0], descricao: ABAS[tipo]![1] };
  if (tipo === "cand" && partes.length === 3 && /^\d{1,20}$/.test(a!) && /^[A-Za-z]{2}$/.test(b!)) {
    const uf = b!.toUpperCase();
    const c = await achar(uf, a!);
    const hash = uf === "BR" ? `#cand=${a}` : `#cand=${a}&uf=${uf}`;
    return c
      ? { hash, titulo: `${c.nome} (${c.partido}), ${c.cargo}${uf === "BR" ? "" : ` em ${uf}`}`, descricao: `Dossiê da candidatura: votos, mandato, campanha e fornecedores. ${AVISO}` }
      : { hash, titulo: "Dossiê de uma candidatura", descricao: `Votos, mandato, campanha e fornecedores. ${AVISO}` };
  }
  if (tipo === "apuracao" && partes.length === 1) {
    const v = decodificar(`#apuracao${search}`, 1000);
    if (!v) return null;
    return { hash: codificar(v), titulo: `Apuração: ${v.cargo}${v.uf === "BR" ? "" : ` em ${v.uf}`}${v.turno === 2 ? ", 2º turno" : ""}`, descricao: "Apuração direto do TSE, atualizada a cada minuto. Sem recomendação de voto." };
  }
  return null;
}

export function paginaPrevia(p: Previa, caminho: string): string {
  const alvo = `/${p.hash}`;
  const feed = p.hash === "#aovivo"
    ? `<link rel="alternate" type="application/atom+xml" title="Radar do Voto 2026 · Apuração ao vivo" href="${SITE}${FEED_PATH}">`
    : "";
  const assinar = p.hash === "#aovivo" ? `<p><a href="${FEED_PATH}">Assinar o feed Atom da apuração</a></p>` : "";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.titulo)} · ${NOME}</title>
<meta name="description" content="${esc(p.descricao)}">
<meta name="robots" content="noindex">
<meta property="og:type" content="website"><meta property="og:site_name" content="${NOME}"><meta property="og:locale" content="pt_BR">
<meta property="og:title" content="${esc(p.titulo)}"><meta property="og:description" content="${esc(p.descricao)}">
<meta property="og:url" content="${esc(SITE + caminho)}"><meta property="og:image" content="${SITE}/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">${feed}
<meta http-equiv="refresh" content="0;url=${esc(alvo)}"></head><body><p><a href="${esc(alvo)}">Abrir: ${esc(p.titulo)}</a></p>${assinar}</body></html>`;
}

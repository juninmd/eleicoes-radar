// Downloads the Chamber bulk files the radar needs (idempotent: skips files already present, which download.ts guarantees whole).
// TSE files cannot be fetched from here (WAF 403) — see README for the manual step.
import { existsSync, mkdirSync, statSync } from "node:fs";
import { baixar, baixarPorId } from "./download";

const DIR = "data/camara";
const BASE = "https://dadosabertos.camara.leg.br/arquivos";
const YEARS = [2023, 2024, 2025, 2026];
const KINDS = ["proposicoes", "proposicoesAutores", "votacoes", "votacoesVotos", "votacoesOrientacoes"];
const FORCE = process.argv.includes("--force");

const targets: [string, string][] = [
  ...YEARS.flatMap((y) => KINDS.map((k): [string, string] => [`${DIR}/${k}-${y}.csv`, `${BASE}/${k}/csv/${k}-${y}.csv`])),
  ...YEARS.map((y): [string, string] => [`${DIR}/Ano-${y}.csv.zip`, `https://www.camara.leg.br/cotas/Ano-${y}.csv.zip`]),
  [`${DIR}/deputados-57.json`, "https://dadosabertos.camara.leg.br/api/v2/deputados?idLegislatura=57&itens=1000"],
  [`${DIR}/deputados.csv`, "https://dadosabertos.camara.leg.br/arquivos/deputados/csv/deputados.csv"],
  ["data/senado/senadores-atual.json", "https://legis.senado.leg.br/dadosabertos/senador/lista/atual.json"],
];

mkdirSync(DIR, { recursive: true });
mkdirSync("data/senado", { recursive: true });
let failed = 0;
for (const [path, url] of targets) {
  // --force re-downloads: the 2026 files grow daily until the term ends.
  if (!FORCE && existsSync(path) && statSync(path).size > 0) continue;
  try {
    await baixar(path, url, { timeoutMs: 600_000 });
    console.log(`[fetch] ${path}`);
  } catch (e) {
    console.error(`[fetch] ${e instanceof Error ? e.message : e}`);
    failed++;
  }
}

// Exercise history per deputy: the only reliable denominator for attendance,
// since titulars take leave (e.g. to become state secretaries) mid-term.
const HIST = `${DIR}/historico-57.json`;
const LISTA = `${DIR}/deputados-57.json`;
if (!existsSync(LISTA)) {
  console.error(`[fetch] sem ${LISTA}: histórico de exercício não baixado`);
} else if (FORCE || !existsSync(HIST)) {
  const ids = (JSON.parse(await Bun.file(LISTA).text()).dados as { id: number }[]).map((d) => d.id);
  const falhas = await baixarPorId(HIST, ids, (id) => `https://dadosabertos.camara.leg.br/api/v2/deputados/${id}/historico`, (json) =>
    (json as { dados: { idLegislatura: number; dataHora: string; situacao: string | null }[] }).dados
      .filter((h) => h.idLegislatura === 57).map(({ dataHora, situacao }) => ({ dataHora, situacao })), { force: FORCE });
  failed += falhas.length;
  console.log(falhas.length
    ? `[fetch] histórico: ${ids.length - falhas.length} de ${ids.length} deputados; faltam ${falhas.length}, rode de novo para completar`
    : `[fetch] ${HIST} (${ids.length} deputados)`);
}

if (failed) process.exit(1);

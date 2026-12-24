// Exports the candidate list as CSV for spreadsheets. Pure, so the format, the escaping and the formula guard are testable without a page.
import { INDICATORS } from "./score.js";
import { displayName, slug, STATUS, titleName } from "./format.js";
import type { Candidatura } from "./types.js";

export interface CsvLinha {
  c: Candidatura;
  s: { nota: number | null; cobertura: number };
}

const BOM = "\uFEFF";
const SEP = ";";

// Text cells: one line, no hidden control characters, and a leading quote when a spreadsheet would read it as a formula.
function texto(v: unknown): string {
  let s = String(v ?? "").replace(/\s+/g, " ").trim();
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Numbers use a decimal comma (pt-BR) and no thousands separator, so they stay numeric when the file is opened with ";" as separator.
function numero(v: number | null | undefined, casas = 0): string {
  if (typeof v !== "number" || !Number.isFinite(v)) return "";
  return v.toFixed(casas).replace(".", ",");
}

const CABECALHO = [
  "posicao", "numero", "nome_urna", "nome_completo", "partido", "cargo", "uf",
  "nota", "evidencia_pct",
  ...INDICATORS.map((i) => `ind_${i.key}`),
  "arrecadacao_total", "fundos_publicos", "doadores_pf", "gastos_contratados", "impulsionamento", "patrimonio_total",
  "situacao", "fundamentos_registro", "id",
];

export function csvLista(linhas: CsvLinha[]): string {
  const cab = CABECALHO.map(texto).join(SEP);
  const corpo = linhas.map(({ c, s }, i) => {
    const f = c.fin;
    const situacao = STATUS[c.perfil?.status as string]?.longo ?? "não informada";
    const cols = [
      String(i + 1),
      texto(c.num),
      texto(titleName(c.urna || c.nome)),
      texto(titleName(c.nome)),
      texto(c.partido),
      texto(c.cargo),
      texto(c.uf),
      numero(s.nota),
      numero(Math.round(s.cobertura * 100)),
      ...INDICATORS.map(({ key }) => numero(typeof c.ind[key] === "number" ? c.ind[key]! * 100 : null)),
      numero(f.total, 2), numero(f.publico, 2), numero(f.doadoresPF), numero(f.gastos, 2), numero(f.impuls, 2),
      numero(c.patrimonio?.total, 2),
      texto(situacao),
      texto((c.motivos ?? []).join(" | ")),
      texto(c.id),
    ];
    return cols.join(SEP);
  });
  return `${BOM}${[cab, ...corpo].join("\r\n")}\r\n`;
}

// File name has only [a-z0-9-] plus the extension, so a cargo with accents or spaces cannot break the download attribute.
export function csvNomeArquivo(uf: string, cargo: string, data = new Date()): string {
  const limpo = (s: string) => slug(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "lista";
  const dia = data.toISOString().slice(0, 10);
  return `radar-${dia}-${limpo(uf)}-${limpo(cargo)}.csv`;
}

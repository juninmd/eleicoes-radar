import { expect, test } from "bun:test";
import { csvLista, csvNomeArquivo, type CsvLinha } from "./csv-lista.js";
import type { Candidatura } from "./types.js";

const cand = (over: Partial<Candidatura> = {}): Candidatura => ({
  id: "1001",
  nome: "MARIA DA SILVA",
  urna: "MARIA SILVA",
  num: "1234",
  cargo: "Deputado Federal",
  uf: "SP",
  partido: "PSD",
  fin: { total: 820000, publico: 450000, proprio: 0, pf: 120000, partido: 250000, candidatos: 0, doadoresPF: 34, maiorDoador: 0.32, gastos: 610000, impuls: 42000, maiorFornecedor: 0.3 },
  mandato: null,
  perfil: { status: "reeleicao", casa: "Câmara", desde: 2023 },
  ind: { impostos: 0.82, presenca: 0.88 },
  motivos: null,
  patrimonio: null,
  ...over,
} as Candidatura);

const linha = (over: Partial<Candidatura> = {}): CsvLinha => ({ c: cand(over), s: { nota: 79, cobertura: 0.8 } });
const linhas = (csv: string) => csv.slice(1).split("\r\n");
function campos(line: string): string[] {
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (q) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ";") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}
const cols = (csv: string) => {
  const [cab, ...rows] = linhas(csv);
  const keys = campos(cab!);
  return rows.filter(Boolean).map((r) => Object.fromEntries(campos(r).map((v, i) => [keys[i], v])));
};

test("exporta cabeçalho e uma linha por candidatura, na ordem recebida", () => {
  const csv = csvLista([linha(), linha({ id: "1002", num: "2500", nome: "JOAO ALMEIDA", urna: null, partido: "MDB", ind: {}, perfil: null })]);
  expect(csv.startsWith("\uFEFF")).toBe(true);
  const [cab, , , fim] = linhas(csv);
  expect(cab).toContain("ind_impostos");
  expect(cab).toContain("fundamentos_registro");
  expect(fim).toBe("");
  const [a, b] = cols(csv);
  expect(a).toMatchObject({
    posicao: "1", numero: "1234", nome_urna: "Maria Silva", nome_completo: "Maria da Silva",
    partido: "PSD", cargo: "Deputado Federal", uf: "SP", nota: "79", evidencia_pct: "80",
    ind_impostos: "82", ind_presenca: "88", ind_apoio: "",
    arrecadacao_total: "820000,00", fundos_publicos: "450000,00", doadores_pf: "34",
    gastos_contratados: "610000,00", impulsionamento: "42000,00",
    patrimonio_total: "", situacao: "Tenta a reeleição", fundamentos_registro: "", id: "1001",
  });
  expect(b).toMatchObject({
    posicao: "2", numero: "2500", nome_urna: "Joao Almeida", nota: "79", evidencia_pct: "80",
    situacao: "não informada", fundamentos_registro: "",
  });
});

test("nota ausente e indicadores desconhecidos ficam vazios, sem inventar zero", () => {
  const csv = csvLista([{ c: cand({ ind: {} }), s: { nota: null, cobertura: 0 } }]);
  expect(cols(csv)[0]).toMatchObject({ nota: "", evidencia_pct: "0", ind_impostos: "", ind_diversificacao: "" });
});

test("escapa separador, aspas e quebras de linha em células de texto", () => {
  const csv = csvLista([linha({
    urna: "ZE; \"O\" CHEFE",
    partido: "PARTIDO\nNOVO",
    motivos: ["Ficha limpa; certidão", "Outro \"fundamento\""],
  })]);
  const csvMentira = linhas(csv)[1]!;
  expect(csvMentira).toContain('"Ze; ""o"" Chefe"');
  expect(csvMentira).toContain("PARTIDO NOVO");
  const row = cols(csv)[0]!;
  expect(row.nome_urna).toBe('Ze; "o" Chefe');
  expect(row.fundamentos_registro).toBe('Ficha limpa; certidão | Outro "fundamento"');
  expect(linhas(csv).length).toBe(3); // cabeçalho, linha, CRLF final
});

test("neutraliza fórmulas de planilha em campos de texto", () => {
  const csv = csvLista([linha({
    urna: "=HYPERLINK(\"http://x\",\"clique\")",
    nome: "+1-800",
    partido: "@SUM(A1)",
    motivos: ["-2+3"],
  }), linha({ id: "1002", urna: "  =1+1", nome: "OK" })]);
  const rows = cols(csv);
  expect(rows[0]!.nome_urna).toBe('\'=hyperlink("http://x","clique")');
  expect(rows[0]!.partido).toBe("'@SUM(A1)");
  expect(rows[0]!.fundamentos_registro).toBe("'-2+3");
  expect(rows[1]!.nome_urna).toBe("'=1+1");
  expect(rows[0]!.nome_completo).toBe("'+1-800");
});

test("nome do arquivo é seguro e inclui a data", () => {
  expect(csvNomeArquivo("SP", "Deputado Federal", new Date("2026-12-24T15:00:00Z"))).toBe("radar-2026-12-24-sp-deputado-federal.csv");
  expect(csvNomeArquivo("../BR", "Presidente / Brasil", new Date("2026-01-02T15:00:00Z"))).toBe("radar-2026-01-02-br-presidente-brasil.csv");
  expect(csvNomeArquivo("", "", new Date("2026-01-02T15:00:00Z"))).toBe("radar-2026-01-02-lista-lista.csv");
});

test("lista vazia ainda devolve o cabeçalho", () => {
  const csv = csvLista([]);
  expect(linhas(csv).length).toBe(2);
  expect(linhas(csv)[0]).toContain("posicao;numero;nome_urna");
});

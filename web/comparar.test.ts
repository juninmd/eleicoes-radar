import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CMP_MAX, cmpHash, compararHtml, isCmpHash, isCompared, normalizeCmp, parseCmpLink, toggleCmp } from "./comparar.js";
import { renderDossier } from "./dossier.js";
import { PRESETS } from "./score.js";
import type { Candidatura } from "./types.js";

const cand = (o: Record<string, unknown> = {}): Candidatura => ({
  id: "250001234567",
  nome: "MARIA DA SILVA",
  urna: "MARIA",
  num: "1234",
  cargo: "Deputado Federal",
  uf: "SP",
  partido: "PARTIDO",
  temContas: true,
  fin: { total: 100000, publico: 50000, partido: 20000, proprio: 10000, pf: 20000, candidatos: 0, doadoresPF: 12, maiorDoador: 0.3, gastos: 90000, impuls: 1000, maiorFornecedor: 0.2 },
  ind: { presenca: 0.8, producao: 0.4, impostos: 0.75 },
  mandato: {
    id: 1, nome: "MARIA DA SILVA", partido: "PARTIDO", uf: "SP",
    votos: { votou: 80, possiveis: 100, alinhadoPartido: 70, comparaveisPartido: 90, alinhadoGoverno: 50, comparaveisGoverno: 80 },
    projetos: { autorPrincipal: 10, aprovadasCamara: 4, leis: 2, destaques: [] },
    cota: { total: 120000, meses: 12, mediaMensal: 10000, maiorFornecedor: "FORNECEDOR", maiorFornecedorShare: 0.2 },
    agenda: { temas: {}, votos: {} },
    emendas: { empenhado: 500000, pago: 400000, areas: [] },
  },
  perfil: { status: "reeleicao", casa: "Câmara", desde: 2023 },
  ficha: { nascimento: "1980-05-15", ufNascimento: "SP", ocupacao: "DEPUTADA", instrucao: "SUPERIOR COMPLETO", federacao: "", estadoCivil: "CASADO(A)", coligacao: null },
  bio: null,
  patrimonio: { total: 500000, total2022: 400000, n: 2, tipos: [] },
  motivos: null,
  prev: { fonte: "pesquisas", p: 0.62, media: 0.31, lo: 0.27, hi: 0.35 },
  ...o,
} as unknown as Candidatura);

const avatar = () => `<span class="av sm ini">M</span>`;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("seleção da comparação", () => {
  test("normaliza a lista salva: só ids únicos, não vazios, até o máximo", () => {
    expect(normalizeCmp(["1", "2", "1", "", null, 3, "4", "5"])).toEqual(["1", "2", "3", "4"]);
    expect(normalizeCmp(null)).toEqual([]);
    expect(normalizeCmp("corrupt")).toEqual([]);
    expect(normalizeCmp(["a", "b"])).toEqual(["a", "b"]);
  });

  test("adiciona, remove e recusa a quinta candidatura sem perder as escolhidas", () => {
    let ids: string[] = [];
    for (const id of ["1", "2", "3", "4"]) {
      const r = toggleCmp(ids, id);
      expect(r.cheio).toBe(false);
      ids = r.ids;
    }
    expect(ids).toHaveLength(CMP_MAX);
    expect(toggleCmp(ids, "5")).toEqual({ ids, cheio: true });
    expect(isCompared(ids, "4")).toBe(true);
    const off = toggleCmp(ids, "2");
    expect(off).toEqual({ ids: ["1", "3", "4"], cheio: false });
    expect(toggleCmp(ids, "")).toEqual({ ids, cheio: false });
  });
});

describe("link compartilhável #comparar=", () => {
  test("lê ids e UF, normaliza a UF e descarta uf=BR", () => {
    expect(parseCmpLink("#comparar=250001234567,250007654321&uf=sp")).toEqual({ ids: ["250001234567", "250007654321"], uf: "SP" });
    expect(parseCmpLink("#comparar=1,2")).toEqual({ ids: ["1", "2"] });
    expect(parseCmpLink("#comparar=1,2&uf=BR")).toEqual({ ids: ["1", "2"] });
  });

  test("hash malformado lido como ausência de link, sem lançar", () => {
    for (const h of ["", "#comparar=", "#comparar=abc,1", "#comparar=1,2,3,4,5", "#comparar=1,2&uf=SP&x=1", "#comparar=%", "#cand=1"]) {
      expect(parseCmpLink(h)).toBeNull();
    }
  });

  test("o hash escrito pelo app volta a ser lido igual", () => {
    const h = cmpHash(["250001234567", "250007654321"], "RJ");
    expect(parseCmpLink(h)).toEqual({ ids: ["250001234567", "250007654321"], uf: "RJ" });
    expect(isCmpHash(h)).toBe(true);
    expect(isCmpHash("#cand=1")).toBe(false);
  });
});

describe("tabela de comparação", () => {
  const weights = PRESETS.equilibrio.w;

  test("mostra as candidaturas lado a lado com nota, indicadores, campanha, mandato, expectativa e registro", () => {
    const a = cand({ id: "1", urna: "MARIA" });
    const b = cand({ id: "2", urna: "JOÃO", nome: "JOAO PEREIRA", mandato: null, ind: { impostos: 0.5 }, prev: null, perfil: { status: "novo" } });
    const html = compararHtml([a, b], weights, avatar);
    const t = text(html);
    expect(t).toContain("Maria");
    expect(t).toContain("João");
    expect(t).toContain("Indicadores (0 a 100)");
    expect(t).toContain("Presença em votações");
    expect(t).toContain("80% (80 de 100)");
    expect(t).toContain("sem mandato");
    expect(t).toContain("Dinheiro da campanha");
    expect(t).toContain("Expectativa");
    expect(t).toContain("62%");
    expect(t).toContain("Perfil e registro");
    expect(t).toContain("sem fundamento registrado");
    expect(html).toContain(`data-cmp-open="1"`);
    expect(html).toContain(`data-cmp-remove="2"`);
  });

  test("dado ausente vira '–' ou 'sem dado', nunca NaN ou undefined", () => {
    const vazio = cand({ fin: { total: 0, publico: 0, partido: 0, proprio: 0, pf: 0, candidatos: 0, doadoresPF: 0, maiorDoador: 0, gastos: 0, impuls: 0, maiorFornecedor: 0 }, ind: {}, mandato: null, prev: null, perfil: null, ficha: null, patrimonio: null, motivos: null });
    const html = compararHtml([vazio, cand()], weights, avatar);
    expect(html).not.toContain("NaN");
    expect(html).not.toContain("undefined");
    expect(text(html)).toContain("sem dado");
    expect(compararHtml([], weights, avatar)).toContain("Selecione ao menos duas");
  });

  test("escapa texto vindo dos dados e não emite HTML cru", () => {
    const mau = cand({ urna: `<img src=x onerror=alert(1)>`, partido: `<b>P</b>`, motivos: [`<script>x</script>`] });
    const html = compararHtml([mau, cand({ id: "2" })], weights, avatar);
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;img src=x");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("Para conferir");
  });

  test("linguagem neutra: não escolhe vencedor nem recomenda voto", () => {
    const html = compararHtml([cand({ id: "1" }), cand({ id: "2", urna: "JOÃO", mandato: null, prev: null })], weights, avatar);
    expect(html).not.toMatch(/\b(melhor|pior|vencedor|venceu|vai ganhar|vai vencer|será eleit[oa]|recomendad[oa])\b/i);
    expect(text(html)).toContain("Sem indicação de voto");
  });

  test("o dossiê ganha o botão Comparar com estado pressionado", () => {
    const c = cand();
    const s = { nota: 60, cobertura: 0.5 };
    const off = renderDossier(c, s as never, false, null, avatar(), null, "pronto", false);
    const on = renderDossier(c, s as never, false, null, avatar(), null, "pronto", true);
    expect(off).toContain(`data-cmp="${c.id}" aria-pressed="false"`);
    expect(off).toContain("Comparar");
    expect(on).toContain(`data-cmp="${c.id}" aria-pressed="true"`);
    expect(on).toContain("Na comparação");
  });
});

describe("ligação com a página", () => {
  test("index.html tem bandeja, diálogo acessível e área de aviso", () => {
    const html = readFileSync("web/index.html", "utf8");
    for (const id of ["comparar-tray", "cmp-chips", "cmp-abrir", "cmp-limpar", "cmp-status", "comparar", "cmp-titulo", "cmp-corpo", "cmp-fechar"]) expect(html).toContain(`id="${id}"`);
    expect(html).toContain('role="dialog" aria-modal="true" aria-labelledby="cmp-titulo"');
    expect(html).toContain('role="status" aria-live="polite"');
  });

  test("app.ts usa o módulo puro e integra clique, teclado e link", () => {
    const code = readFileSync("web/app.ts", "utf8");
    for (const token of ["toggleCmp(", "renderComparar(", "abrirComparar(", "fecharComparar(", "parseCmpLink(", "data-cmp-remove", "data-cmp-open"]) expect(code).toContain(token);
    expect(code).toContain("if (cmpAberto) { e.preventDefault(); fecharComparar(); return; }");
    expect(code).toContain('location.hash.startsWith("#comparar=")');
  });

  test("boot e estilos reconhecem o comparador", () => {
    expect(readFileSync("web/boot.ts", "utf8")).toContain('location.hash.startsWith("#comparar=")');
    const css = readFileSync("web/styles.css", "utf8");
    for (const token of [".cmp-tray", ".cmp-overlay", ".cmp-table", ".cmp-chip", "body.has-cmp", "#cmp-abrir[disabled]", ":focus-visible"]) expect(css).toContain(token);
  });
});

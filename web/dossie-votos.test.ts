import { describe, expect, test } from "bun:test";
import { desenharVotos, preencherVotos, secaoVotos, votosDe } from "./dossie-votos.js";
import { INJETADO, painel } from "./camara-fixtures.js";
import type { PainelCamara } from "../src/radar/camara/painel-tipos.js";

function raiz() {
  const el = { dataset: { dep: "2" }, innerHTML: "", onclick: null as null | ((e: unknown) => void), querySelector: () => ({ focus: () => {} }) };
  const r = { querySelector: () => el } as unknown as HTMLElement;
  return { r, el };
}

describe("como votou no dossiê", () => {
  test("cruza o deputado pelo id da Câmara e marca só o voto contra a orientação do próprio partido", () => {
    const l = votosDe(painel(), 2); // Bruno, AAA
    expect(l.map((x) => [x.id, x.voto, x.orient, x.diverge])).toEqual([["1-1", "Não", "Sim", true], ["2-1", "Sim", "Sim", false], ["3-1", "Não", null, false]]);
  });
  test("quem não consta na votação aparece como ausente da lista, não como voto", () => {
    expect(votosDe(painel(), 99).every((x) => x.voto === null)).toBe(true);
    expect(desenharVotos(votosDe(painel(), 99), false)).toContain("votou em 0 de 3");
  });
  test("o texto avisa que é contexto, fora da nota, sem recomendação nem julgamento", () => {
    const html = desenharVotos(votosDe(painel(), 2), false);
    expect(html).toContain("fora da nota");
    expect(html).toContain("não recomenda voto");
    expect(html).toContain("não é, por si, bom nem ruim");
    expect(html).not.toMatch(/traiu|rebelde|fiel/i);
  });
  test("o filtro mostra só as votações em que votou diferente do partido", () => {
    const l = votosDe(painel(), 2);
    const so = desenharVotos(l, true);
    expect(so).toContain("14/10/2026");
    expect(so).not.toContain("03/09/2026");
    expect(so).toContain('aria-pressed="true"');
  });
  test("texto vindo dos dados é escapado", () => {
    const p: PainelCamara = { ...painel(), votacoes: [{ ...painel().votacoes[0]!, prop: null, descricao: INJETADO }] };
    expect(desenharVotos(votosDe(p, 2), false)).not.toContain("<img");
  });
  test("secaoVotos é só o espaço reservado, com o id do deputado", () => {
    expect(secaoVotos(204)).toContain('data-dep="204"');
  });
  test("falha ao carregar: mensagem com saída pela aba Câmara, e uma nova tentativa lê o arquivo de novo", async () => {
    const a = raiz();
    await preencherVotos(a.r, async () => { throw new Error("404"); });
    expect(a.el.innerHTML).toContain("aba Câmara");
    const b = raiz();
    await preencherVotos(b.r, async <T,>() => painel() as unknown as T);
    expect(b.el.innerHTML).toContain("votou em 3 de 3");
    b.el.onclick?.({ target: { closest: () => ({ dataset: { votosFiltro: "diverge" } }) } });
    expect(b.el.innerHTML).toContain("14/10/2026");
    expect(b.el.innerHTML).not.toContain("03/09/2026");
  });
});

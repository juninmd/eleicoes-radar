import { describe, expect, test } from "bun:test";
import { paginaPrevia, resolver, type Achar } from "./previa";
import { handleAt } from "./serve";

const achar: Achar = async (uf, sq) => (uf === "SP" && sq === "1" ? { nome: "Nome <b>Exemplo</b>", cargo: "Deputado Federal", partido: "XX" } : null);

describe("links com prévia", () => {
  test("candidatura conhecida leva nome, cargo e o hash do app", async () => {
    const p = (await resolver("/c/cand/1/sp", "", achar))!;
    expect(p.hash).toBe("#cand=1&uf=SP");
    expect(p.titulo).toContain("Deputado Federal em SP");
  });
  test("sem dados o link ainda funciona, com título genérico", async () => {
    expect((await resolver("/c/cand/99/SP", "", achar))!.titulo).toBe("Dossiê de uma candidatura");
  });
  test("o texto do candidato é escapado na página", async () => {
    const html = paginaPrevia((await resolver("/c/cand/1/SP", "", achar))!, "/c/cand/1/SP");
    expect(html).not.toContain("<b>Exemplo");
    expect(html).toContain("&lt;b&gt;Exemplo");
    expect(html).toContain('http-equiv="refresh" content="0;url=/#cand=1&amp;uf=SP"');
  });
  test("apuração só aceita o que a vista conhece", async () => {
    expect((await resolver("/c/apuracao", "?c=Presidente&uf=BR&t=2", achar))!.titulo).toBe("Apuração: Presidente, 2º turno");
    expect(await resolver("/c/apuracao", "?c=<script>&uf=BR", achar)).toBeNull();
  });
  test("entrada estranha vira 404, nunca erro", async () => {
    for (const p of ["/c/", "/c/cand/abc/SP", "/c/cand/1/SPX", "/c/cand/1", "/c/aovivo/x", "/c/..%2f", "/c/constructor", "/c/toString", "/c/__proto__"]) expect(await resolver(p, "", achar)).toBeNull();
  });
  test("o servidor responde com og:title e sem cache", async () => {
    const r = await handleAt("web")(new Request("http://x/c/camara"));
    expect(r.status).toBe(200);
    const camara = await r.text();
    expect(camara).toContain('property="og:title" content="Câmara: votações, pauta e tramitação"');
    expect(camara).not.toContain("application/atom+xml");
    expect((await handleAt("web")(new Request("http://x/c/nada"))).status).toBe(404);
  });
  test("a prévia do Ao vivo aponta para o feed Atom da apuração", async () => {
    const r = await handleAt("web")(new Request("http://x/c/aovivo"));
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('rel="alternate" type="application/atom+xml"');
    expect(html).toContain("/api/aovivo/feed.xml");
    expect(html).toContain("Assinar o feed Atom da apuração");
  });
});

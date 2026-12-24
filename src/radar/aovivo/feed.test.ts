import { describe, expect, test } from "bun:test";
import type { Evento } from "./eventos";
import { FEED_URL, feedAtom } from "./feed";

const AGORA = Date.UTC(2026, 9, 25, 18, 0, 0);
const ev = (over: Partial<Evento> = {}): Evento => ({
  id: "Presidente-BR:inicio",
  t: Date.UTC(2026, 9, 25, 17, 5, 0),
  tipo: "inicio",
  titulo: "Presidente: a apuração começou",
  texto: "As primeiras seções chegaram do TSE.",
  rotulo: "Presidente",
  ...over,
});

describe("feed Atom da apuração", () => {
  test("feed vazio ainda é um Atom válido, com updated do relógio e sem entry", () => {
    const xml = feedAtom([], AGORA);
    expect(xml).toStartWith('<?xml version="1.0" encoding="utf-8"?>');
    expect(xml).toContain('<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="pt-BR">');
    expect(xml).toContain(`<id>${FEED_URL}</id>`);
    expect(xml).toContain(`<link rel="self" type="application/atom+xml" href="${FEED_URL}"/>`);
    expect(xml).toContain('<link rel="alternate" type="text/html" href="https://eleicoes-radar.antonio-code.duckdns.org/#aovivo"/>');
    expect(xml).toContain(`<updated>${new Date(AGORA).toISOString()}</updated>`);
    expect(xml).not.toContain("<entry>");
    expect(xml).toContain("</feed>");
  });

  test("mantém a ordem mais novo primeiro e usa o evento mais novo como updated do feed", () => {
    const t1 = Date.UTC(2026, 9, 25, 17, 5, 0);
    const t2 = Date.UTC(2026, 9, 25, 19, 0, 0);
    const xml = feedAtom([ev({ id: "Presidente-BR:m50", t: t2, tipo: "marco", titulo: "50%" }), ev({ id: "Presidente-BR:inicio", t: t1 })], AGORA);
    expect(xml.match(/<entry>/g)).toHaveLength(2);
    expect(xml.indexOf("Presidente-BR:m50")).toBeLessThan(xml.indexOf("Presidente-BR:inicio"));
    expect(xml).toContain(`<updated>${new Date(t2).toISOString()}</updated>`);
    expect(xml).toContain('<category term="marco"/>');
    expect(xml).toContain("<title>50%</title>");
  });

  test("escapa XML e remove caracteres de controle do título, do texto e do id", () => {
    const xml = feedAtom([ev({ id: "x<y>", titulo: `A & B <script>alert("x")</script> 'ok'\u0001`, texto: "5 < 6 & 7 > 6\u0007" })], AGORA);
    expect(xml).not.toContain("<script>");
    expect(xml).not.toContain("\u0001");
    expect(xml).not.toContain("\u0007");
    expect(xml).toContain("A &amp; B &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &apos;ok&apos;");
    expect(xml).toContain("5 &lt; 6 &amp; 7 &gt; 6");
    expect(xml).toContain("<id>urn:radar-do-voto:evento:x&lt;y&gt;</id>");
  });

  test("timestamp inválido não quebra o feed e cai no relógio", () => {
    const xml = feedAtom([ev({ id: "Presidente-BR:inicio", t: Number.NaN })], AGORA);
    expect(xml).toContain(`<updated>${new Date(AGORA).toISOString()}</updated>`);
    expect(xml.match(new RegExp(`<updated>${new Date(AGORA).toISOString()}</updated>`, "g"))).toHaveLength(2);
  });
});

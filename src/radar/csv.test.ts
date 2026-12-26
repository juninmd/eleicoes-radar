import { describe, expect, test } from "bun:test";
import { createCsvParser, parseCsv, parseNumber } from "./csv";

describe("csv parser", () => {
  test("quote inside unquoted field is literal", () => {
    expect([...parseCsv('nome;votos\nMARIA "LIA;3\nJOAO;4')]).toEqual([
      { nome: 'MARIA "LIA', votos: "3" },
      { nome: "JOAO", votos: "4" },
    ]);
  });

  test("quoted fields keep delimiters/newlines/escaped quotes", () => {
    expect([...parseCsv('a;b\n"x;y\nz ""q""";2')]).toEqual([{ a: 'x;y\nz "q"', b: "2" }]);
  });

  test("BOM after empty first chunk", () => {
    const parser = createCsvParser(";");
    expect([...parser.feed("")]).toEqual([]);
    expect([...parser.feed("\uFEFFa;b\n1;2"), ...parser.end()]).toEqual([{ a: "1", b: "2" }]);
  });
});

describe("parseNumber", () => {
  test("negative thousands keep magnitude", () => {
    expect(parseNumber("-1.234")).toBe(-1234);
    expect(parseNumber("-1.234.567")).toBe(-1234567);
    expect(parseNumber("-1.234,56")).toBe(-1234.56);
    expect(parseNumber("-216.3")).toBe(-216.3);
  });
});

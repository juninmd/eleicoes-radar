import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { gravarDespesas, lerDespesas } from "./ceap-carga";

const novoDb = () => {
  const db = new Database(":memory:");
  db.exec(`CREATE TABLE despesas (deputadoId INTEGER, ano INTEGER, mes INTEGER, fornecedor TEXT, cnpjCpf TEXT, subCota TEXT, dataEmissao TEXT, valorLiquido REAL, numDocumento TEXT, urlDocumento TEXT)`);
  return db;
};
const csv = (linhas: string[]) => `﻿"ideCadastro";"numMes";"numAno";"txtFornecedor";"txtCNPJCPF";"txtDescricao";"datEmissao";"vlrLiquido";"numDocumento";"urlDocumento"\r\n${linhas.join("\r\n")}\r\n`;

describe("CEAP", () => {
  test("lê CSV com BOM e CRLF e filtra os deputados pedidos", () => {
    const { rows, linhas } = lerDespesas(csv(['"7";"3";"2026";"Forn A";"1";"Aluguel";"2026-03-01";"10.5";"9";"http://x"', '"8";"3";"2026";"Forn B";"2";"Aluguel";"";"1";"1";"http://y"']), 2026, new Set([7]));
    expect(linhas).toBe(2);
    expect(rows).toHaveLength(1);
    expect(rows[0][9]).toBe("http://x"); // sem \r no último campo
  });
  test("recusa CSV sem ideCadastro em vez de gravar lixo", () => {
    expect(() => lerDespesas('"a";"b"\n"1";"2"', 2026, new Set([1]))).toThrow(/ideCadastro/);
  });
  test("coleta vazia não apaga as despesas anteriores", () => {
    const db = novoDb();
    db.exec(`INSERT INTO despesas (deputadoId, valorLiquido) VALUES (7, 5)`);
    expect(() => gravarDespesas(db, [])).toThrow();
    expect(db.query("SELECT count(*) n FROM despesas").get()).toEqual({ n: 1 });
  });
  test("um ano que falhou no download mantém as notas da coleta anterior; os outros são trocados", () => {
    const db = novoDb();
    db.exec(`INSERT INTO despesas (deputadoId, ano, valorLiquido) VALUES (7, 2024, 5), (7, 2025, 6), (7, 2023, 1), (7, NULL, 9)`);
    gravarDespesas(db, [[7, 2025, 1, "F", "1", "S", "", 60, "d", "u"]], [2024]);
    expect(db.query("SELECT ano, valorLiquido v FROM despesas ORDER BY ano").all()).toEqual([{ ano: 2024, v: 5 }, { ano: 2025, v: 60 }]);
  });
  test("coleta nova troca tudo de uma vez", () => {
    const db = novoDb();
    db.exec(`INSERT INTO despesas (deputadoId, valorLiquido) VALUES (7, 5)`);
    gravarDespesas(db, [[8, 2026, 1, "F", "1", "S", "", 2, "d", "u"]]);
    expect(db.query("SELECT deputadoId d FROM despesas").all()).toEqual([{ d: 8 }]);
  });
});

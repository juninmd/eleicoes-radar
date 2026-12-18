import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strToU8, zipSync } from "fflate";
import { forEachZipRow } from "./zip-csv";

const dir = mkdtempSync(join(tmpdir(), "zip-csv-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const write = (name: string, bytes: Uint8Array) => {
  const p = join(dir, name);
  writeFileSync(p, bytes);
  return p;
};

describe("forEachZipRow", () => {
  test("streams only the requested CSV and keeps quoted fields intact", async () => {
    const csv = 'SQ;NM\r\n1;"FULANA; DE TAL"\r\n2;"BELTRANA\nDA SILVA"\r\n';
    const zip = write("ok.zip", zipSync({ "outro.csv": strToU8("x"), "alvo.csv": strToU8(csv), "fim.csv": strToU8("y") }));
    const rows: Record<string, string>[] = [];
    expect(await forEachZipRow(zip, "alvo.csv", (r) => rows.push(r))).toBe(2);
    expect(rows).toEqual([{ SQ: "1", NM: "FULANA; DE TAL" }, { SQ: "2", NM: "BELTRANA\nDA SILVA" }]);
  });

  test("an HTML page renamed to .zip gets a clear WAF hint, not 'file not found'", async () => {
    const fake = write("waf.zip", strToU8("  <html><body>403 Forbidden</body></html>"));
    await expect(forEachZipRow(fake, "alvo.csv", () => {})).rejects.toThrow(/não é um zip.*User-Agent/);
  });

  test("a file that is not a zip reports its first bytes", async () => {
    const fake = write("lixo.zip", strToU8("GET / HTTP/1.1"));
    await expect(forEachZipRow(fake, "alvo.csv", () => {})).rejects.toThrow(/não é um zip.*47 45 54/);
  });

  test("a missing entry lists the names that are in the archive", async () => {
    const zip = write("nomes.zip", zipSync({ "a.csv": strToU8("x"), "b.csv": strToU8("y") }));
    await expect(forEachZipRow(zip, "alvo.csv", () => {})).rejects.toThrow(/não está em .*a\.csv.*b\.csv/);
  });

  test("match lets the caller accept names in another case", async () => {
    const zip = write("caixa.zip", zipSync({ "ALVO.CSV": strToU8("h1;h2\n1;2\n") }));
    const rows: Record<string, string>[] = [];
    await forEachZipRow(zip, "alvo.csv", (r) => rows.push(r), { match: (n) => n.toLowerCase() === "alvo.csv" });
    expect(rows).toEqual([{ h1: "1", h2: "2" }]);
  });
});

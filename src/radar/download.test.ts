import { afterAll, afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { baixar, baixarPorId } from "./download";

// A real local server: each test says what it answers to the nth request of a path.
let responder: (path: string, n: number) => Response = () => new Response("x");
const pedidos: Record<string, number> = {};
const servidor = Bun.serve({ port: 0, fetch: (req) => { const p = new URL(req.url).pathname; return responder(p, (pedidos[p] = (pedidos[p] ?? 0) + 1)); } });
const U = `http://localhost:${servidor.port}`;
let dir = "";
let esperas: number[] = [];
const pausa = async (ms: number) => { esperas.push(ms); };
const calado = [spyOn(console, "warn").mockImplementation(() => {}), spyOn(console, "error").mockImplementation(() => {})];

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "baixar-")); esperas = []; for (const k in pedidos) delete pedidos[k]; });
afterEach(() => rmSync(dir, { recursive: true }));
afterAll(() => { servidor.stop(true); calado.forEach((s) => s.mockRestore()); });

describe("baixar", () => {
  test("a transient error is retried, waiting what Retry-After asks", async () => {
    responder = (_, n) => (n === 1 ? new Response("", { status: 503 }) : n === 2 ? new Response("", { status: 429, headers: { "Retry-After": "7" } }) : new Response("a;b\n1;2"));
    await baixar(join(dir, "v.csv"), `${U}/v`, { pausa });
    expect(readFileSync(join(dir, "v.csv"), "utf8")).toBe("a;b\n1;2");
    expect(esperas).toEqual([1000, 7000]);
  });
  test("a 404 fails at once", async () => {
    responder = () => new Response("", { status: 404 });
    await expect(baixar(join(dir, "v.csv"), `${U}/v`, { pausa })).rejects.toThrow("HTTP 404");
    expect(pedidos["/v"]).toBe(1);
  });
  test("a download cut half way leaves no file, and keeps the one from the last run", async () => {
    // Announces 100 bytes, sends 6 and hangs up
    const cai = Bun.listen({ hostname: "localhost", port: 0, socket: { data(c) { c.end("HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\na;b\n1;"); } } });
    const url = `http://localhost:${cai.port}/v`;
    await expect(baixar(join(dir, "novo.csv"), url, { pausa, tentativas: 2 })).rejects.toThrow();
    writeFileSync(join(dir, "antigo.csv"), "inteiro");
    await expect(baixar(join(dir, "antigo.csv"), url, { pausa, tentativas: 2 })).rejects.toThrow();
    cai.stop(true);
    expect(readdirSync(dir)).toEqual(["antigo.csv"]);
    expect(readFileSync(join(dir, "antigo.csv"), "utf8")).toBe("inteiro");
  });
});

describe("baixarPorId", () => {
  const rodar = () => baixarPorId(join(dir, "h.json"), [1, 2, 3], (id) => `${U}/${id}`, (j) => (j as { v: number }).v, { pausa, tentativas: 1 });

  test("one failure does not lose the others: the next run asks only for what is missing", async () => {
    responder = (p) => (p === "/2" ? new Response("", { status: 500 }) : Response.json({ v: Number(p.slice(1)) * 10 }));
    expect(await rodar()).toEqual([2]);
    expect(existsSync(join(dir, "h.json"))).toBe(false); // an incomplete history would change the attendance of who is missing
    responder = (p) => Response.json({ v: Number(p.slice(1)) * 10 });
    expect(await rodar()).toEqual([]);
    expect(JSON.parse(readFileSync(join(dir, "h.json"), "utf8"))).toEqual({ 1: 10, 2: 20, 3: 30 });
    expect(pedidos).toEqual({ "/1": 1, "/2": 2, "/3": 1 });
    expect(readdirSync(dir)).toEqual(["h.json"]);
  });
});

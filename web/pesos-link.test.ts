import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { INDICATORS, PRESETS } from "./score.js";
import { codificarPesos, decodificarPesos, linkPesos, PARAM_PESOS, pesosDaUrl, semPesosNaUrl, VERSAO_PESOS } from "./pesos-link.js";

const esperado = (code: string) => {
  const w: Record<string, number> = {};
  INDICATORS.forEach(({ key }, i) => { w[key] = Number(code[i + 1]); });
  return w;
};

test("ida e volta preserva os níveis de todos os indicadores, inclusive os presets e zero", () => {
  const casos = [
    ...Object.values(PRESETS).map((p) => p.w),
    Object.fromEntries(INDICATORS.map(({ key }) => [key, 0])),
    Object.fromEntries(INDICATORS.map(({ key }, i) => [key, i % 4])),
    Object.fromEntries(INDICATORS.map(({ key }) => [key, 3])),
  ];
  for (const w of casos) {
    const code = codificarPesos(w);
    expect(code.length).toBe(1 + INDICATORS.length);
    expect(code[0]).toBe(String(VERSAO_PESOS));
    expect(decodificarPesos(code)).toEqual(esperado(code));
    expect(decodificarPesos(code)).toEqual(Object.fromEntries(INDICATORS.map(({ key }) => [key, w[key] ?? 0])));
  }
});

test("codificação limita níveis fora de 0–3 e arredonda frações, sem gerar código inválido", () => {
  const w = Object.fromEntries(INDICATORS.map(({ key }, i) => [key, [-2, 9, 1.6, 2.4, NaN, Infinity, "2", null, undefined, 0.4, 3][i]]));
  const code = codificarPesos(w as never);
  const n = decodificarPesos(code);
  expect(n).not.toBeNull();
  expect(INDICATORS.map(({ key }) => (n as Record<string, number>)[key])).toEqual([0, 3, 2, 2, 0, 0, 2, 0, 0, 0, 3]);
});

test("rejeita versão, tamanho e dígitos inválidos em vez de chutar pesos", () => {
  const valido = codificarPesos(PRESETS.agenda.w);
  expect(decodificarPesos(valido)).not.toBeNull();
  expect(decodificarPesos("2" + valido.slice(1))).toBeNull();
  expect(decodificarPesos(valido.slice(0, -1))).toBeNull();
  expect(decodificarPesos(valido + "0")).toBeNull();
  expect(decodificarPesos("")).toBeNull();
  expect(decodificarPesos(valido.replace(/1/, "4"))).toBeNull();
  expect(decodificarPesos(valido.replace(/1/, "a"))).toBeNull();
  expect(decodificarPesos(valido.replace(/1/, "-"))).toBeNull();
  expect(decodificarPesos(null)).toBeNull();
  expect(decodificarPesos(undefined)).toBeNull();
  expect(decodificarPesos(123)).toBeNull();
});

test("linkPesos monta o endereço no mesmo caminho, troca o parâmetro e não leva hash", () => {
  const w = PRESETS.campanha.w;
  const link = linkPesos("https://radar.example/app/?uf=SP&pesos=velho#cand=90001&uf=SP", w);
  const u = new URL(link);
  expect(u.origin).toBe("https://radar.example");
  expect(u.pathname).toBe("/app/");
  expect(u.hash).toBe("");
  expect(u.searchParams.get("uf")).toBe("SP");
  expect(u.searchParams.get(PARAM_PESOS)).toBe(codificarPesos(w));
  expect(pesosDaUrl(link)).toEqual(w);
});

test("pesosDaUrl ignora ausência, link inválido e URL quebrada sem lançar", () => {
  expect(pesosDaUrl("https://radar.example/")).toBeNull();
  expect(pesosDaUrl("https://radar.example/?pesos=2" + "0".repeat(INDICATORS.length))).toBeNull();
  expect(pesosDaUrl("https://radar.example/?pesos=")).toBeNull();
  expect(pesosDaUrl("isto não é uma url")).toBeNull();
  expect(pesosDaUrl("https://radar.example/?%70esos=1" + "0".repeat(INDICATORS.length))).not.toBeNull();
});

test("semPesosNaUrl retira só o parâmetro dos pesos e preserva query e hash", () => {
  expect(semPesosNaUrl("https://radar.example/?pesos=123&uf=SP#cand=1&uf=SP")).toBe("/?uf=SP#cand=1&uf=SP");
  expect(semPesosNaUrl("https://radar.example/p?pesos=123")).toBe("/p");
  expect(semPesosNaUrl("https://radar.example/p?a=1&b=2#x")).toBe("/p?a=1&b=2#x");
});

test("a página tem o botão e o status acessível, e o app usa o módulo", () => {
  const html = readFileSync("web/index.html", "utf8");
  expect(html).toContain('id="copiar-pesos"');
  expect(html).toMatch(/id="pesos-link-status"[^>]*role="status"/);
  expect(html).toContain("Copiar link dos pesos");
  const app = readFileSync("web/app.ts", "utf8");
  expect(app).toContain("pesosDaUrl(location.href)");
  expect(app).toContain("linkPesos(location.href, state.weights)");
  expect(app).toContain("semPesosNaUrl(");
  expect(app).toContain('"copiar-pesos"');
});

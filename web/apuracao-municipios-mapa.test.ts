import { describe, expect, test } from "bun:test";
import { forca, mapaCidades, posicionar } from "./apuracao-municipios-mapa.js";
import { renderMunicipios } from "./apuracao-municipios-view.js";
import { analisar } from "./apuracao-municipios.js";
import type { Cidade, MunArquivo } from "./apuracao-municipios.js";
import type { PontoMunicipio } from "./auditoria-tipos.js";
import type { UfMap } from "../src/radar/geo/uf-map.js";
import { createCores } from "./apuracao-nacional.js";
import { PALETA } from "./apuracao-mapa.js";

const geo = { fonte: "x", viewBox: [0, 0, 100, 100], proj: { lon0: 0, lat0: 0, pad: 0, grauX: 1, grauY: 1 }, ufs: { SP: { d: "M0 0L10 0L10 10Z", c: [5, 5], a: 50 } } } as unknown as UfMap;
const pt = (uf: string, mun: string, x: number, y: number): PontoMunicipio => ({ uf, mun, x, y, aptos: 1000, pop16: 900, r22: null, r10: null });
const pontos = [pt("SP", "São Paulo", 10, 10), pt("SP", "Santos", 20, 20), pt("BA", "Salvador", 80, 50)];
const fa = { n: "22", nome: "ALFA <b>X</b>", partido: "AAA", sq: "A" }, fb = { n: "13", nome: "BETA", partido: "BBB", sq: "B" };
const cid = (cod: string, nome: string, uf: string, shareA: number): Cidade => ({ cod, nome, uf, votos: 5000, a: 0, b: 0, shareA, pm: 3.1, a1: 0.4, b1: 0.4 });
const cor = createCores(PALETA);

describe("mapa das cidades", () => {
  test("casa a cidade com o ponto pelo estado e pelo nome sem acento e sem caixa; conta as que ficaram sem ponto", () => {
    const r = posicionar([cid("1", "SAO PAULO", "SP", 0.6), cid("2", "Cidade Nova", "SP", 0.4), cid("3", "SALVADOR", "SP", 0.5)], pontos);
    expect(r.achadas.map((x) => x.c.cod)).toEqual(["1"]); // Salvador existe, mas na BA: o estado tem de bater
    expect(r.sem).toBe(2);
  });
  test("a força da cor cresce com a vantagem e nunca some: empate fraco, 20 p.p. forte", () => {
    expect(forca(0.5)).toBe(0.35);
    expect(forca(0.7)).toBe(1);
    expect(forca(0.9)).toBe(1);
    expect(forca(0.6)).toBeGreaterThan(forca(0.55));
    expect(forca(0.3)).toBe(forca(0.7)); // simétrico
  });
  test("carregando, falha e sucesso têm texto próprio; falha não esconde a tabela", () => {
    expect(mapaCidades([], { pontos: undefined, geo, sel: null }, fa, fb, cor, "")).toContain("Carregando o mapa");
    expect(mapaCidades([], { pontos: null, geo, sel: null }, fa, fb, cor, "")).toContain("não está disponível");
  });
  test("um ponto por cidade, cor do candidato à frente, nome escapado, e só diz 'à frente na estimativa'", () => {
    const html = mapaCidades([cid("1", "São Paulo", "SP", 0.62), cid("2", "Santos", "SP", 0.41)], { pontos, geo, sel: "1" }, fa, fb, cor, "SP");
    expect(html.match(/<circle/g)).toHaveLength(2);
    expect(html).toContain('data-mun-pt="1"');
    expect(html).toContain('fill="' + cor("AAA") + '"');
    expect(html).toContain('fill="' + cor("BBB") + '"');
    expect(html).not.toContain("<b>X</b>");
    expect(html).toContain("não o resultado");
    expect(html).not.toMatch(/\b(vencer[áa]?|vai ganhar|ser[áa] eleit[oa]s?|vencedor|venceu)\b/i);
    expect(html).toContain("São Paulo</b> (SP)"); // the selected city's card
  });
  test("o enquadramento aproxima do estado escolhido", () => {
    const todos = mapaCidades([cid("1", "São Paulo", "SP", 0.6)], { pontos, geo, sel: null }, fa, fb, cor, "");
    const sp = mapaCidades([cid("1", "São Paulo", "SP", 0.6), cid("2", "Santos", "SP", 0.4)], { pontos, geo, sel: null }, fa, fb, cor, "SP");
    expect(todos).toContain('viewBox="0 0 100 100"');
    expect(sp).toContain('viewBox="-2.0 -2.0 34.0 34.0"');
  });
  test("a vista Cidades só desenha o mapa quando o mount o pede, e o ponto sem par vai para o aviso", () => {
    const arq: MunArquivo = { cargo: "Governador", uf: "SP", ano: 2026, a: fa, b: fb, cidades: [["1", "SAO PAULO", "SP", 6000, 3000, 1000], ["2", "SANTOS", "SP", 2000, 5000, 500], ["9", "Inventada", "SP", 100, 100, 10]] };
    const props = { cargo: "Governador" as const, uf: "SP", indice: { geradoEm: "x", modeloEm: "x", params: { Presidente: { kappa: 0.9, eta: -0.5, ratio: 1 }, Governador: { kappa: 0.9, eta: -0.5, ratio: 1 } }, erros: {} as never, disputas: [] }, arquivo: arq, disputa: { cargo: "Governador", uf: "SP", arquivo: "x", a: fa, b: fb }, cenario: { modo: "neutro" as const, alvo: 0.5 }, filtro: { uf: "", busca: "" }, limit: 40, cor };
    expect(analisar(arq, props.indice.params.Governador, props.cenario, props.filtro).cidades).toHaveLength(3);
    expect(renderMunicipios(props)).not.toContain("mun-mapa");
    const html = renderMunicipios({ ...props, mapa: { pontos, geo, sel: null } });
    expect(html).toContain("mun-mapa");
    expect(html).toContain("1 município não tem ponto no mapa");
  });
});

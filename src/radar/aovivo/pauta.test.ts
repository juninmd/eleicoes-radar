import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { armazemMemoria, abrirArmazem } from "./armazem";
import { criarPauta, MAX_SEGUIDOS, type Buscar } from "./pauta";
import type { Push } from "./push";

const EP = "https://fcm.googleapis.com/fcm/send/abc";
const EP2 = "https://fcm.googleapis.com/fcm/send/def";
const montar = (eventos: unknown[], pautas: Record<number, unknown[]>, inscritos = [EP, EP2]) => {
  const acordados: string[][] = [];
  const pedidos: string[] = [];
  const push = { inscrito: (e: string) => inscritos.includes(e), notificar: async (so?: string[]) => { acordados.push(so ?? []); return { enviados: so?.length ?? 0, removidos: 0, falhas: 0 }; } } as unknown as Push;
  const buscar: Buscar = async (url) => { pedidos.push(url); const m = /eventos\/(\d+)\/pauta/.exec(url); return m ? (pautas[+m[1]!] ?? []) : eventos; };
  const armazem = armazemMemoria();
  return { pauta: criarPauta({ armazem, push, buscar, agora: () => Date.parse("2026-12-14T12:00:00Z") }), acordados, pedidos, armazem };
};
const ev = { id: 90, dataHoraInicio: "2026-12-15T14:00" }; // a Tuesday

describe("avisos de pauta", () => {
  test("o projeto entra na pauta: só quem o segue recebe, com o texto do fato e sem previsão", async () => {
    const { pauta, acordados } = montar([ev], { 90: [{ titulo: "PL 202/2026", proposicaoRelacionada_: { id: 555 } }] });
    expect(pauta.seguir(EP, 555)).toBe("ok");
    pauta.seguir(EP2, 777);
    expect(await pauta.verificar()).toBe(1);
    expect(acordados).toEqual([[EP]]);
    const [a] = pauta.caixa(EP);
    expect(a!.texto).toBe("PL 202/2026 está na pauta de terça, 15/12.");
    expect(a!.texto).not.toMatch(/aprov|vai passar/i);
    expect(pauta.caixa(EP2)).toEqual([]);
    expect(pauta.caixa(EP)).toEqual([]); // delivered once
  });
  test("casa também pelo id do parecer (proposicao_), que é outro id que o do projeto", async () => {
    const { pauta } = montar([ev], { 90: [{ titulo: "PL 1/2026", proposicao_: { id: 42 }, proposicaoRelacionada_: { id: 7 } }] });
    pauta.seguir(EP, 42);
    expect(await pauta.verificar()).toBe(1);
  });
  test("o mesmo evento não avisa duas vezes; um evento novo do mesmo projeto avisa de novo", async () => {
    const m = montar([ev], { 90: [{ titulo: "PL 1/2026", proposicaoRelacionada_: { id: 7 } }] });
    m.pauta.seguir(EP, 7);
    expect(await m.pauta.verificar()).toBe(1);
    expect(await m.pauta.verificar()).toBe(0);
    const m2 = montar([ev, { id: 95, dataHoraInicio: "2026-12-17T10:00" }], { 90: [{ titulo: "PL 1/2026", proposicaoRelacionada_: { id: 7 } }], 95: [{ titulo: "PL 1/2026", proposicaoRelacionada_: { id: 7 } }] });
    m2.pauta.seguir(EP, 7); m2.armazem.avisou(EP, 7, 90);
    expect(await m2.pauta.verificar()).toBe(1);
    expect(m2.pauta.caixa(EP)[0]!.texto).toContain("quinta, 17/12");
  });
  test("sem ninguém seguindo, a Câmara nem é consultada", async () => {
    const m = montar([ev], {});
    expect(await m.pauta.verificar()).toBe(0);
    expect(m.pedidos).toEqual([]);
  });
  test("falha da Câmara propaga e não marca nada como avisado", async () => {
    const armazem = armazemMemoria();
    const push = { inscrito: () => true, notificar: async () => ({ enviados: 0, removidos: 0, falhas: 0 }) } as unknown as Push;
    const pauta = criarPauta({ armazem, push, buscar: async () => { throw new Error("504"); } });
    pauta.seguir(EP, 7);
    await expect(pauta.verificar()).rejects.toThrow("504");
    expect(armazem.seguidos()).toEqual([[EP, 7, 0]]);
  });
  test("recusa quem não está inscrito no push, endpoint estranho, id inválido e excesso de projetos", () => {
    const { pauta } = montar([], {}, [EP]);
    expect(pauta.seguir(EP2, 1)).toBe("invalido");
    expect(pauta.seguir("http://127.0.0.1/x", 1)).toBe("invalido");
    expect(pauta.seguir(EP, "1")).toBe("invalido");
    expect(pauta.seguir(EP, -3)).toBe("invalido");
    for (let i = 1; i <= MAX_SEGUIDOS; i++) expect(pauta.seguir(EP, i)).toBe("ok");
    expect(pauta.seguir(EP, 999)).toBe("limite");
    expect(pauta.seguir(EP, 1)).toBe("ok"); // already followed: not a new one
    expect(pauta.meus(EP)).toHaveLength(MAX_SEGUIDOS);
    pauta.deixar(EP, 1);
    expect(pauta.meus(EP)).not.toContain(1);
  });
});

describe("armazém: projetos seguidos", () => {
  test("no SQLite sobrevivem ao reinício e somem junto com a inscrição", () => {
    const dir = mkdtempSync(join(tmpdir(), "segue-"));
    const f = join(dir, "segue.sqlite");
    const a = abrirArmazem(f);
    a.gravarEndpoint(EP); a.seguir(EP, 5); a.seguir(EP, 6); a.avisou(EP, 5, 90);
    a.fechar();
    const b = abrirArmazem(f);
    expect(b.seguidos().sort()).toEqual([[EP, 5, 90], [EP, 6, 0]]);
    b.apagarEndpoint(EP);
    expect(b.seguidos()).toEqual([]);
    b.fechar();
    rmSync(dir, { recursive: true, force: true });
  });
});

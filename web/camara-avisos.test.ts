import { describe, expect, test } from "bun:test";
import { montarAvisos, type AvisosApi } from "./camara-avisos.js";
import type { EstadoPush } from "./social-push.js";

// A slot, a button inside it and the delegated click listener: just what the module touches.
function cena(api: Partial<AvisosApi> & { estado: () => Promise<EstadoPush> }) {
  let click: (e: unknown) => Promise<void> = async () => {};
  const botao = { disabled: false, pressed: "false", focado: 0, getAttribute: () => botao.pressed, focus: () => { botao.focado++; } };
  const slot = { hidden: true, innerHTML: "", dataset: { cmAvisos: "555" }, querySelector: () => botao };
  const raiz = { addEventListener: (_: string, f: typeof click) => { click = f; }, querySelector: () => slot } as unknown as HTMLElement;
  const posts: { url: string; corpo: unknown }[] = [];
  const base: AvisosApi = { suportado: () => true, ativar: async () => "ativo", endereco: async () => "https://fcm.googleapis.com/x", post: async (url, corpo) => { posts.push({ url, corpo }); return new Response(JSON.stringify({ seguidos: [] })); }, ...api };
  const av = montarAvisos(raiz, base);
  const clicar = () => click({ target: { closest: () => botao } });
  return { av, slot, botao, posts, clicar };
}

describe("avisos de pauta na Câmara", () => {
  test("navegador sem push: nada é oferecido", async () => {
    const c = cena({ suportado: () => false, estado: async () => "indisponivel" });
    await c.av.pintar();
    expect(c.slot.hidden).toBe(true);
  });
  test("bloqueado: explica como liberar, sem botão", async () => {
    const c = cena({ estado: async () => "bloqueado" });
    await c.av.pintar();
    expect(c.slot.innerHTML).toContain("bloqueadas");
    expect(c.slot.innerHTML).not.toContain("data-cm-seguir");
  });
  test("sem permissão ainda: o botão pede para ativar, e o aviso diz que não prevê aprovação", async () => {
    const c = cena({ estado: async () => "inativo" });
    await c.av.pintar();
    expect(c.slot.innerHTML).toContain("Ativar avisos e acompanhar");
    expect(c.slot.innerHTML).toContain("não prevê aprovação");
  });
  test("ativo e já seguindo: mostra Acompanhando", async () => {
    const c = cena({ estado: async () => "ativo", post: async () => new Response(JSON.stringify({ seguidos: [555] })) });
    await c.av.pintar();
    expect(c.slot.innerHTML).toContain("Acompanhando");
    expect(c.slot.innerHTML).toContain('aria-pressed="true"');
  });
  test("clicar ativa o push, segue o projeto e devolve o foco ao botão", async () => {
    let estado: EstadoPush = "inativo";
    const c = cena({ estado: async () => estado, ativar: async () => (estado = "ativo") });
    await c.av.pintar();
    await c.clicar();
    expect(c.posts.find((p) => p.url.endsWith("/seguir"))).toEqual({ url: "/api/pauta/seguir", corpo: { endpoint: "https://fcm.googleapis.com/x", prop: 555 } });
    expect(c.slot.innerHTML).toContain("Pronto.");
    expect(c.botao.focado).toBe(1);
  });
  test("permissão negada: mensagem clara e nada é enviado ao servidor para seguir", async () => {
    const c = cena({ estado: async () => "inativo", ativar: async () => "bloqueado" });
    await c.av.pintar();
    await c.clicar();
    expect(c.posts.some((p) => p.url.endsWith("/seguir"))).toBe(false);
    expect(c.slot.innerHTML).toContain("Não foi possível ativar");
  });
  test("limite de 20 projetos (409) é explicado", async () => {
    const c = cena({ estado: async () => "ativo", post: async (u) => (u.endsWith("/seguir") ? new Response("{}", { status: 409 }) : new Response(JSON.stringify({ seguidos: [] }))) });
    await c.av.pintar();
    await c.clicar();
    expect(c.slot.innerHTML).toContain("20 projetos");
  });
});

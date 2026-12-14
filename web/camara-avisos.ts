// "Avise-me quando entrar na pauta" on the bill shown in the Tramitação section. Following needs the browser push (the server wakes only
// the subscribers who follow the bill), so the button first asks for permission, on the click, when the person has not said yes yet.
import { ativar, enderecoAtual, estadoPush, suportado, type EstadoPush } from "./social-push.js";

export interface AvisosApi {
  suportado(): boolean;
  estado(): Promise<EstadoPush>;
  ativar(): Promise<EstadoPush>;
  endereco(): Promise<string | null>;
  post(url: string, corpo: unknown): Promise<Response>;
}
const real: AvisosApi = {
  suportado, estado: estadoPush, ativar, endereco: enderecoAtual,
  post: (url, corpo) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(8000) }),
};
const h = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function montarAvisos(raiz: HTMLElement, api: AvisosApi = real) {
  const slot = () => raiz.querySelector<HTMLElement>("[data-cm-avisos]");
  const desenhar = (el: HTMLElement, html: string) => { el.innerHTML = html; el.hidden = false; };
  const texto = "Receba um aviso neste aparelho quando o projeto entrar na pauta. O aviso só diz o fato; não prevê aprovação.";

  async function pintar(msg = "") {
    const el = slot();
    if (!el) return;
    const prop = Number(el.dataset.cmAvisos);
    if (!api.suportado()) { el.hidden = true; return; } // an old browser or iOS outside the home screen: nothing to offer
    const est = await api.estado().catch(() => "indisponivel" as EstadoPush);
    if (slot() !== el) return; // repainted while waiting
    if (est === "bloqueado") return desenhar(el, `<h3>Avisos de pauta</h3><p class="muted small">As notificações estão bloqueadas neste navegador. Libere nas configurações do site para acompanhar projetos.</p>`);
    if (est === "indisponivel") { el.hidden = true; return; }
    let segue = false;
    if (est === "ativo") {
      const ep = await api.endereco().catch(() => null);
      const r = ep ? await api.post("/api/pauta/meus", { endpoint: ep }).catch(() => null) : null;
      if (slot() !== el) return;
      if (r?.ok) segue = ((await r.json()) as { seguidos: number[] }).seguidos.includes(prop);
    }
    const rotulo = est !== "ativo" ? "Ativar avisos e acompanhar" : segue ? "Acompanhando" : "Acompanhar este projeto";
    desenhar(el, `<h3>Avisos de pauta</h3><p class="muted small">${h(texto)}</p><div class="cm-ctl"><button type="button" class="cm-pk" data-cm-seguir aria-pressed="${segue}">${rotulo}</button></div><p class="muted small" role="status">${h(msg)}</p>`);
  }

  raiz.addEventListener("click", async (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("[data-cm-seguir]");
    const el = slot();
    if (!b || !el) return;
    const prop = Number(el.dataset.cmAvisos);
    const quer = b.getAttribute("aria-pressed") !== "true";
    b.disabled = true;
    let msg = "";
    try {
      if (quer && (await api.estado()) !== "ativo" && (await api.ativar()) !== "ativo") throw new Error("sem permissão");
      const ep = await api.endereco();
      if (!ep) throw new Error("sem inscrição");
      const r = await api.post(quer ? "/api/pauta/seguir" : "/api/pauta/deixar", { endpoint: ep, prop });
      if (!r.ok) throw new Error(String(r.status));
      msg = quer ? "Pronto. Você será avisado quando o projeto entrar na pauta." : "Aviso desligado para este projeto.";
    } catch (err) {
      msg = (err as Error).message === "409" ? "Você já acompanha 20 projetos; deixe de acompanhar algum antes." : "Não foi possível ativar. Verifique se as notificações estão permitidas e tente de novo.";
    }
    await pintar(msg);
    slot()?.querySelector<HTMLElement>("[data-cm-seguir]")?.focus();
  });
  return { pintar };
}

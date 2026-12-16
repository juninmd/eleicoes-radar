import { ativar, enderecoAtual, estadoPush, suportado } from "./social-push.js";
const real = {
  suportado,
  estado: estadoPush,
  ativar,
  endereco: enderecoAtual,
  post: (url, corpo) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(8000) })
};
const h = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export function montarAvisos(raiz, api = real) {
  const slot = () => raiz.querySelector("[data-cm-avisos]");
  const desenhar = (el, html) => {
    el.innerHTML = html;
    el.hidden = false;
  };
  const texto = "Receba um aviso neste aparelho quando o projeto entrar na pauta. O aviso só diz o fato; não prevê aprovação.";
  async function pintar(msg = "") {
    const el = slot();
    if (!el)
      return;
    const prop = Number(el.dataset.cmAvisos);
    if (!api.suportado()) {
      el.hidden = true;
      return;
    }
    const est = await api.estado().catch(() => "indisponivel");
    if (slot() !== el)
      return;
    if (est === "bloqueado")
      return desenhar(el, `<h3>Avisos de pauta</h3><p class="muted small">As notificações estão bloqueadas neste navegador. Libere nas configurações do site para acompanhar projetos.</p>`);
    if (est === "indisponivel") {
      el.hidden = true;
      return;
    }
    let segue = false;
    if (est === "ativo") {
      const ep = await api.endereco().catch(() => null);
      const r = ep ? await api.post("/api/pauta/meus", { endpoint: ep }).catch(() => null) : null;
      if (slot() !== el)
        return;
      if (r?.ok)
        segue = (await r.json()).seguidos.includes(prop);
    }
    const rotulo = est !== "ativo" ? "Ativar avisos e acompanhar" : segue ? "Acompanhando" : "Acompanhar este projeto";
    desenhar(el, `<h3>Avisos de pauta</h3><p class="muted small">${h(texto)}</p><div class="cm-ctl"><button type="button" class="cm-pk" data-cm-seguir aria-pressed="${segue}">${rotulo}</button></div><p class="muted small" role="status">${h(msg)}</p>`);
  }
  raiz.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-cm-seguir]");
    const el = slot();
    if (!b || !el)
      return;
    const prop = Number(el.dataset.cmAvisos);
    const quer = b.getAttribute("aria-pressed") !== "true";
    b.disabled = true;
    let msg = "";
    try {
      if (quer && await api.estado() !== "ativo" && await api.ativar() !== "ativo")
        throw new Error("sem permissão");
      const ep = await api.endereco();
      if (!ep)
        throw new Error("sem inscrição");
      const r = await api.post(quer ? "/api/pauta/seguir" : "/api/pauta/deixar", { endpoint: ep, prop });
      if (!r.ok)
        throw new Error(String(r.status));
      msg = quer ? "Pronto. Você será avisado quando o projeto entrar na pauta." : "Aviso desligado para este projeto.";
    } catch (err) {
      msg = err.message === "409" ? "Você já acompanha 20 projetos; deixe de acompanhar algum antes." : "Não foi possível ativar. Verifique se as notificações estão permitidas e tente de novo.";
    }
    await pintar(msg);
    slot()?.querySelector("[data-cm-seguir]")?.focus();
  });
  return { pintar };
}

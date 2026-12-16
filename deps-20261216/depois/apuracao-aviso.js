const CHAVE = "radar:avisos";
const MAX_POR_VEZ = 3;
export function novosAvisos(antes, depois) {
  const ate = antes.length ? depois.indexOf(antes[0]) : depois.length;
  return (ate < 0 ? depois : depois.slice(0, ate)).filter((i) => i.tipo !== "marco");
}
export const textoPlano = (html) => html.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const armazemPadrao = () => ({
  get: () => {
    try {
      return localStorage.getItem(CHAVE);
    } catch {
      return null;
    }
  },
  set: (v) => {
    try {
      localStorage.setItem(CHAVE, v);
    } catch {}
  }
});
export function criarAvisos({ api = typeof Notification === "undefined" ? undefined : Notification, guardar = armazemPadrao(), escondida = () => document.hidden } = {}) {
  let quer = guardar.get() === "on";
  const estado = () => !api ? "indisponivel" : api.permission === "denied" ? "bloqueado" : quer && api.permission === "granted" ? "ligado" : "desligado";
  return {
    estado,
    ativo: () => estado() === "ligado",
    async alternar() {
      if (!api)
        return "indisponivel";
      if (estado() === "ligado")
        quer = false;
      else {
        if (api.permission === "default")
          await api.requestPermission().catch(() => "denied");
        quer = api.permission === "granted";
      }
      guardar.set(quer ? "on" : "off");
      return estado();
    },
    avisar(titulo, itens) {
      if (!api || estado() !== "ligado" || !escondida() || !itens.length)
        return;
      for (const i of itens.slice(0, MAX_POR_VEZ))
        new api(titulo, { body: textoPlano(i.texto), tag: `${titulo}|${i.hora}|${i.texto}` });
      if (itens.length > MAX_POR_VEZ)
        new api(titulo, { body: `E mais ${itens.length - MAX_POR_VEZ} atualizações. Abra a aba para ver.`, tag: `${titulo}|mais` });
    }
  };
}

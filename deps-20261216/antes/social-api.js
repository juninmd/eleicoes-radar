const CHAVE = "radar:vid";
const FORMATO = /^[A-Za-z0-9_-]{16,48}$/;
let memoria = "";
export function idAnonimo() {
  try {
    const v = localStorage.getItem(CHAVE);
    if (v && FORMATO.test(v))
      return v;
  } catch {}
  if (memoria)
    return memoria;
  const b = crypto.getRandomValues(new Uint8Array(16));
  memoria = btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  try {
    localStorage.setItem(CHAVE, memoria);
  } catch {}
  return memoria;
}
export const naoRastrear = () => navigator.doNotTrack === "1" || navigator.globalPrivacyControl === true;
async function chamar(url, corpo) {
  try {
    const r = await fetch(url, { method: corpo === undefined ? "GET" : "POST", cache: "no-store", signal: AbortSignal.timeout(8000), ...corpo === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}
export const ping = (uf) => chamar("/api/aovivo/ping", { id: idAnonimo(), uf });
export const ler = () => chamar("/api/aovivo/estado");
export const votar = (opcao) => chamar("/api/aovivo/torcida", { id: idAnonimo(), opcao });

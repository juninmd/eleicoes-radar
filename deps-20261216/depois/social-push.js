export const suportado = () => ("serviceWorker" in navigator) && ("PushManager" in window) && ("Notification" in window);
const post = (url, corpo) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(8000) });
const bytes = (b64u) => Uint8Array.from(atob(b64u.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function inscricao() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return await reg?.pushManager.getSubscription() ?? null;
}
export const enderecoAtual = async () => suportado() ? (await inscricao())?.endpoint ?? null : null;
export async function estadoPush() {
  if (!suportado())
    return "indisponivel";
  if (Notification.permission === "denied")
    return "bloqueado";
  return Notification.permission === "granted" && await inscricao() ? "ativo" : "inativo";
}
export async function reinscrever() {
  try {
    const s = Notification.permission === "granted" ? await inscricao() : null;
    if (s)
      await post("/api/push/inscrever", { endpoint: s.endpoint });
  } catch {}
}
export async function ativar() {
  if (!suportado())
    return "indisponivel";
  const perm = await Notification.requestPermission();
  if (perm !== "granted")
    return perm === "denied" ? "bloqueado" : "inativo";
  const r = await fetch("/api/push/chave", { cache: "no-store" });
  if (!r.ok)
    throw new Error("avisos desligados no servidor");
  const { chave } = await r.json();
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription() ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(chave) });
  const ok = await post("/api/push/inscrever", { endpoint: sub.endpoint });
  if (!ok.ok)
    throw new Error("o servidor recusou a inscrição");
  return "ativo";
}
export async function desativar() {
  const s = await inscricao();
  if (s) {
    await post("/api/push/cancelar", { endpoint: s.endpoint }).catch(() => {});
    await s.unsubscribe();
  }
  return estadoPush();
}

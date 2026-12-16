export const CHAVE_TEMA = "radar:tema";
export const COR_TEMA = { light: "#f4f2f9", dark: "#0f0b19" };
export function resolverTema(salvo, prefereClaro) {
  if (salvo === "light" || salvo === "dark")
    return salvo;
  return prefereClaro ? "light" : "dark";
}
export function lerTemaSalvo() {
  try {
    return localStorage.getItem(CHAVE_TEMA);
  } catch {
    return null;
  }
}
export function gravarTema(tema) {
  try {
    localStorage.setItem(CHAVE_TEMA, tema);
  } catch {}
}
export function aplicarTema(tema, doc = document) {
  const root = doc.documentElement;
  root.dataset.theme = tema;
  root.style.colorScheme = tema;
  doc.querySelector('meta[name="theme-color"]')?.setAttribute("content", COR_TEMA[tema]);
}
function prefereClaroAgora() {
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: light)").matches;
}
export function ligarTema(botao) {
  const mq = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: light)") : null;
  const pintar = (tema) => {
    aplicarTema(tema);
    botao.setAttribute("aria-pressed", tema === "light" ? "true" : "false");
  };
  pintar(resolverTema(lerTemaSalvo(), mq?.matches === true));
  botao.addEventListener("click", () => {
    const atual = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    const next = atual === "light" ? "dark" : "light";
    gravarTema(next);
    pintar(next);
  });
  mq?.addEventListener("change", () => {
    const salvo = lerTemaSalvo();
    if (salvo === "light" || salvo === "dark")
      return;
    pintar(resolverTema(null, prefereClaroAgora()));
  });
}

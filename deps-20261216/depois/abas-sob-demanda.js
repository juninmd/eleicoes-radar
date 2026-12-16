export function abaSobDemanda(importar, montar) {
  let pronta = null;
  let emCurso = null;
  return {
    get: () => pronta,
    carregar: () => emCurso ??= importar().then((m) => pronta = montar(m)).catch((e) => {
      emCurso = null;
      throw e;
    }),
    baixar: () => {
      importar().catch(() => {});
    }
  };
}
export function quandoPronta(a, el, visivel, usar) {
  if (!visivel())
    return;
  const pronta = a.get();
  if (pronta !== null) {
    usar(pronta);
    return;
  }
  a.carregar().then((x) => {
    if (visivel())
      usar(x);
  }, () => {
    if (!visivel())
      return;
    el.innerHTML = `<p class="empty" role="status">Não foi possível abrir esta aba. <button type="button">Recarregar a página</button></p>`;
    const botao = el.querySelector("button");
    botao?.addEventListener("click", () => location.reload());
    botao?.focus();
  });
}

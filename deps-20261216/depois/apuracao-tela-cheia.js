export function criarTelaCheia(el, aoMudar) {
  let cheia = false;
  const entrar = () => {
    cheia = true;
    el.classList.add("apu-cheia");
    Promise.resolve(el.requestFullscreen?.()).catch((e) => console.warn("apuração: tela cheia do navegador indisponível; usando a janela", e));
    aoMudar(true);
  };
  const sair = (avisar = true) => {
    if (!cheia)
      return;
    cheia = false;
    el.classList.remove("apu-cheia");
    if (document.fullscreenElement === el)
      document.exitFullscreen().catch((e) => console.warn("apuração: sair da tela cheia", e));
    if (avisar)
      aoMudar(false);
  };
  document.addEventListener("fullscreenchange", () => {
    if (cheia && document.fullscreenElement !== el)
      sair();
  });
  document.addEventListener("keydown", (e) => {
    if (cheia && e.key === "Escape")
      sair();
  });
  return { ativa: () => cheia, alternar: () => cheia ? sair() : entrar(), sair };
}

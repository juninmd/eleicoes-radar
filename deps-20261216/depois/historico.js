import { keepFocus } from "./focus.js";
import { lerJson } from "./ler-json.js";
import { historicoView, semDados } from "./historico-view.js";
export function mountHistorico(root, ler = lerJson) {
  const st = { ano: 2022, turno: 2 };
  let dados = null, falhou = false, aberto = false, pedido = false;
  function desenhar() {
    keepFocus(root, () => {
      root.innerHTML = dados ? historicoView(dados.anos, st) : falhou ? semDados() : `<p class="empty" role="status">Carregando o histórico…</p>`;
    });
  }
  const carregar = () => {
    if (dados || pedido)
      return;
    pedido = true;
    ler("data/historico/presidente.json").then((d) => {
      dados = d;
      falhou = false;
    }).catch(() => {
      falhou = true;
    }).then(() => {
      pedido = false;
      if (aberto)
        desenhar();
    });
  };
  root.addEventListener("click", (e) => {
    const alvo = e.target.closest("[data-his-ano],[data-his-turno]");
    if (!alvo)
      return;
    if (alvo.dataset.hisAno) {
      st.ano = Number(alvo.dataset.hisAno);
      st.turno = 2;
    } else if (alvo.dataset.hisTurno)
      st.turno = Number(alvo.dataset.hisTurno);
    desenhar();
  });
  return {
    show() {
      aberto = true;
      carregar();
      desenhar();
    },
    hide() {
      aberto = false;
    },
    get estado() {
      return st;
    }
  };
}

import { loadResultado, HttpError } from "./apuracao-feed.js";
import { ufsDo } from "./apuracao-uf.js";
import { tseUrl, TSE_BASE, turnoDe } from "./apuracao-tse.js";
import { alphaSim, anonimizar, chaveCand, criarNomeador, marcarEleito, parcial, segundoTurno, somar, versionar } from "./apuracao-sim.js";
const PRESIDENTE = "Presidente";
const CONCORRENCIA = 6;
export function criarFonteSim({ load = loadResultado, url = (c, uf) => tseUrl(c, uf, TSE_BASE, 1), params, onPronto = () => {} }) {
  const nomes = criarNomeador();
  const t1 = new Map;
  const t2 = new Map;
  let pars = null;
  let ctl = new AbortController;
  const fila = [];
  let ativos = 0;
  const rodar = () => {
    while (ativos < CONCORRENCIA && fila.length) {
      ativos++;
      fila.shift()().finally(() => {
        ativos--;
        rodar();
      });
    }
  };
  const ler = (cargo, uf) => {
    const k = `${cargo}|${uf}`;
    if (t1.has(k))
      return;
    const marca = { st: "carregando" };
    t1.set(k, marca);
    const sinal = ctl.signal;
    fila.push(() => load(url(cargo, uf), sinal).then((d) => ({ st: "ok", dados: anonimizar(d, cargo, uf, nomes) }), (e) => e instanceof HttpError && e.status === 404 ? { st: "ausente" } : { st: "erro", erro: e instanceof Error ? e.message : String(e) }).then((b) => {
      if (sinal.aborted || t1.get(k) !== marca)
        return;
      t1.set(k, b);
      derivar();
      onPronto();
    }));
    rodar();
  };
  const derivar = () => {
    if (!pars)
      return;
    pars.then((p) => {
      let mudou = false;
      for (const [k, b] of t1) {
        if (t2.has(k))
          continue;
        const [cargo] = k.split("|");
        if (cargo !== PRESIDENTE && cargo !== "Governador")
          continue;
        const r = runoff(k, b, p);
        if (r) {
          t2.set(k, r);
          mudou = true;
        }
      }
      if (mudou)
        onPronto();
    });
  };
  const finalistasPres = () => {
    const ufs = ufsDo(PRESIDENTE).map((uf) => t1.get(`${PRESIDENTE}|${uf}`));
    if (ufs.some((b) => !b || b.st === "carregando"))
      return null;
    const br = somar(ufs.flatMap((b) => b?.st === "ok" ? [b.dados] : []), 1);
    return br && br.candidatos.length >= 2 ? [br.candidatos[0].id, br.candidatos[1].id] : null;
  };
  const runoff = (k, b, p) => {
    if (b.st === "carregando")
      return null;
    if (b.st !== "ok")
      return b;
    const [cargo] = k.split("|");
    if (!p?.[cargo])
      return { st: "erro", erro: "parâmetros do modelo de 2º turno indisponíveis" };
    if (cargo === PRESIDENTE) {
      const f = finalistasPres();
      return f ? { st: "ok", dados: segundoTurno(b.dados, f, p[cargo], alphaSim(cargo, "BR")) } : null;
    }
    const dupla = b.dados.candidatos.filter((c) => /2º turno/i.test(c.situacao));
    return dupla.length === 2 ? { st: "ok", dados: marcarEleito(segundoTurno(b.dados, [dupla[0].id, dupla[1].id], p[cargo], alphaSim(cargo, k.split("|")[1]))) } : { st: "ausente" };
  };
  const base = ({ cargo, uf, turno }) => {
    const k = `${cargo}|${uf}`;
    if (turnoDe(cargo, turno) === 1)
      return t1.get(k);
    return t2.get(k) ?? (t1.has(k) ? { st: "carregando" } : undefined);
  };
  const ufsPara = (cargo, uf, nacional) => cargo === PRESIDENTE || nacional ? ufsDo(cargo) : [uf];
  const quadroDe = (p, k) => {
    const t = turnoDe(p.cargo, p.turno);
    if (p.cargo === PRESIDENTE && p.uf === "BR") {
      const partes = ufsDo(PRESIDENTE).map((uf) => quadroDe({ ...p, uf }, k));
      if (partes.some((q) => q.status === "carregando"))
        return { status: "carregando", dados: null, erro: null };
      const falha = partes.find((q) => q.status === "erro");
      if (falha)
        return falha;
      const br = somar(partes.flatMap((q) => q.dados ? [q.dados] : []), t);
      return br ? { status: "ok", dados: versionar(br, k, t), erro: null } : { status: "ausente", dados: null, erro: null };
    }
    const b = base(p) ?? { st: "carregando" };
    if (b.st === "carregando")
      return { status: "carregando", dados: null, erro: null };
    if (b.st === "ausente")
      return { status: "ausente", dados: null, erro: null };
    if (b.st === "erro")
      return { status: "erro", dados: null, erro: b.erro };
    const d = parcial(b.dados, `${p.cargo}|${p.uf}|${t}`, k, { situacao: p.cargo !== PRESIDENTE });
    return { status: "ok", dados: versionar(d, k, t), erro: null };
  };
  return {
    preparar(p, nacional = false) {
      if (turnoDe(p.cargo, p.turno) === 2 && !pars) {
        pars = params().catch(() => null);
      }
      for (const uf of ufsPara(p.cargo, p.uf, nacional))
        ler(p.cargo, uf);
      derivar();
    },
    pronto(p, nacional = false) {
      return ufsPara(p.cargo, p.uf, nacional).every((uf) => {
        const b = base({ ...p, uf });
        return !!b && b.st !== "carregando";
      });
    },
    quadro: quadroDe,
    idDe: (cargo, uf, num) => nomes.buscar(chaveCand(cargo, uf, num)),
    parar() {
      ctl.abort();
      ctl = new AbortController;
      fila.length = 0;
      for (const [k, b] of t1)
        if (b.st === "carregando")
          t1.delete(k);
      for (const [k, b] of t2)
        if (b.st === "erro")
          t2.delete(k);
      pars = null;
    }
  };
}

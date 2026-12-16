import { pesquisaDoPar } from "./apuracao-municipios.js";
import { turnoDe } from "./apuracao-tse.js";
export function chanceProps(e, leitor) {
  const { ctx, snap, nac, indice, disputa, arquivo: arq } = e;
  if (turnoDe(ctx.cargo, e.turno) !== 2)
    return null;
  if (indice && !disputa)
    return { estado: "sem-disputa" };
  if (!indice || !arq)
    return { estado: "carregando" };
  const cargo = ctx.cargo;
  const presidente = cargo === "Presidente";
  const [idA, idB] = e.simulado ? [e.idSim(cargo, ctx.uf, arq.a.n), e.idSim(cargo, ctx.uf, arq.b.n)] : [arq.a.sq, arq.b.sq];
  if (!idA || !idB || presidente && !(nac && nac.ciclo >= 1))
    return { estado: "carregando" };
  const fontes = presidente ? Object.entries(nac.ufs).map(([uf, u]) => [uf, u.dados]) : [[ctx.uf, snap?.dados ?? null]];
  const corrida = e.simulado ? undefined : ctx.exp?.corridas?.find((x) => x.cargo === cargo && x.uf === ctx.uf);
  const ancora = corrida?.confrontos ? pesquisaDoPar(corrida.confrontos, arq.a.sq, arq.b.sq) : null;
  const leitura = leitor.ler({ params: indice.params[cargo], erros: indice.erros[cargo] ?? null, arq, fontes, idA, idB, ancora });
  const d = snap?.dados;
  const quem = (id, f) => {
    const c = d?.candidatos.find((x) => x.id === id);
    return c ? { id, nome: c.nome, partido: c.partido } : e.simulado ? null : { id, nome: f.nome, partido: f.partido };
  };
  const a = quem(idA, arq.a), b = quem(idB, arq.b);
  if (!a || !b)
    return { estado: "carregando" };
  return { estado: "ok", leitura, a, b, concluida: d?.fase === "concluida" };
}
export function exteriorProps(e) {
  if (e.ctx.cargo !== "Presidente")
    return null;
  const mun = e.indice === null ? null : e.indice === undefined ? undefined : e.disputa ? e.arquivo : null;
  return { nac: e.nac, br: e.snap?.dados ?? null, mun, simulado: e.simulado };
}
export function criarMunicipais(getJson, aoCarregar) {
  let indice;
  let buscando = false;
  const arqs = new Map;
  const disputa = (ctx) => indice ? indice.disputas.find((d) => d.cargo === ctx.cargo && d.uf === (ctx.cargo === "Presidente" ? "BR" : ctx.uf)) ?? null : null;
  const carregar = (ctx) => {
    if (!indice && !buscando) {
      buscando = true;
      getJson("data/municipal/index.json").then((i) => {
        indice = i;
      }).catch((e) => {
        console.error("apuração: municípios", e);
        indice = null;
      }).then(() => {
        buscando = false;
        if (indice)
          carregar(ctx);
        aoCarregar();
      });
      return;
    }
    const d = disputa(ctx);
    if (d && (!arqs.has(d.arquivo) || arqs.get(d.arquivo) === null)) {
      arqs.set(d.arquivo, undefined);
      getJson(`data/municipal/${d.arquivo}`).then((a) => {
        arqs.set(d.arquivo, a);
      }).catch((e) => {
        console.error("apuração: municípios", e);
        arqs.set(d.arquivo, null);
      }).then(aoCarregar);
    }
  };
  return { indice: () => indice, disputa, arquivo: (ctx) => {
    const d = disputa(ctx);
    return d ? arqs.get(d.arquivo) : undefined;
  }, carregar };
}
export function criarPontos(getJson, aoCarregar) {
  let pontos;
  let buscando = false;
  return {
    pontos: () => pontos,
    carregar() {
      if (buscando || pontos)
        return;
      buscando = true;
      getJson("data/auditoria/mapa.json").then((p) => {
        pontos = p;
      }).catch((e) => {
        console.error("apuração: pontos dos municípios", e);
        pontos = null;
      }).then(() => {
        buscando = false;
        aoCarregar();
      });
    }
  };
}

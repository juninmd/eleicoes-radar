export function createFornecedores(get = (url) => fetch(url)) {
  const prontos = new Map;
  const falhas = new Set;
  const pendentes = new Map;
  function carregar(uf) {
    const pronto = prontos.get(uf);
    if (pronto)
      return Promise.resolve(pronto);
    const pend = pendentes.get(uf);
    if (pend)
      return pend;
    if (falhas.has(uf))
      return Promise.reject(new Error(`fornecedores de ${uf} indisponíveis`));
    const p = get(`data/uf/${uf}-forn.json`).then(async (r) => {
      if (!r.ok)
        throw new Error(`${r.status} fornecedores de ${uf}`);
      return await r.json();
    }).then((m) => {
      prontos.set(uf, m);
      return m;
    }, (e) => {
      falhas.add(uf);
      throw e;
    }).finally(() => pendentes.delete(uf));
    pendentes.set(uf, p);
    return p;
  }
  function tentar(uf) {
    falhas.delete(uf);
    return carregar(uf);
  }
  function estado(uf) {
    if (prontos.has(uf))
      return "pronto";
    return falhas.has(uf) ? "erro" : "carregando";
  }
  function aplicar(cands, uf) {
    const mapa = prontos.get(uf);
    if (!mapa)
      return;
    for (const c of cands)
      if (c.uf === uf && c.fornecedores === undefined)
        c.fornecedores = Object.hasOwn(mapa, c.id) ? mapa[c.id] : null;
  }
  function estadoDe(c) {
    if (c.fornecedores !== undefined)
      return "pronto";
    if (prontos.has(c.uf)) {
      aplicar([c], c.uf);
      return "pronto";
    }
    return estado(c.uf);
  }
  return { carregar, tentar, estado, estadoDe, aplicar };
}
export const ufsPendentes = (cands, ufs) => ufs.filter((uf) => cands.some((c) => c.uf === uf && c.fornecedores === undefined));

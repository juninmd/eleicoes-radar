let uma = null;
export function carregarMapaUf(buscar = fetch) {
  uma ??= buscar("mapa-uf.json").then((r) => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))).then((m) => m ?? Promise.reject(new Error("mapa-uf.json vazio"))).catch((e) => {
    uma = null;
    throw e;
  });
  return uma;
}

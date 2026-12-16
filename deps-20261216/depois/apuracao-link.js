const CARGOS = new Set(["Presidente", "Governador", "Senador", "Deputado Federal", "Deputado Estadual", "Deputado Distrital"]);
export function codificar(v) {
  const q = new URLSearchParams({ c: v.cargo, uf: v.uf });
  if (v.vista)
    q.set("v", v.vista);
  if (v.turno === 2)
    q.set("t", "2");
  if (v.passo !== undefined)
    q.set("s", String(v.passo));
  return `#apuracao?${q}`;
}
export const caminhoCurto = (v) => `/c/apuracao${codificar(v).slice("#apuracao".length)}`;
export function decodificar(hash, passos) {
  const m = /^#apuracao\?(.*)$/.exec(hash);
  if (!m)
    return null;
  const q = new URLSearchParams(m[1]);
  const cargo = q.get("c") ?? "";
  const uf = q.get("uf") ?? "";
  if (!CARGOS.has(cargo) || !/^[A-Z]{2}$/.test(uf))
    return null;
  const v = { cargo, uf };
  const vista = q.get("v");
  if (vista && /^[a-z]{3,12}$/.test(vista))
    v.vista = vista;
  if (q.get("t") === "2")
    v.turno = 2;
  const s = q.get("s");
  if (s !== null && /^\d{1,3}$/.test(s) && Number(s) < passos)
    v.passo = Number(s);
  return v;
}

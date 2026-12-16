export const fold = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const squash = (s) => fold(s).replace(/\s+/g, "");
export function matches(c, query) {
  const q = fold(query).trim();
  if (!q)
    return true;
  return fold(c.nome).includes(q) || fold(c.urna).includes(q) || c.num.startsWith(q) || squash(c.partido) === squash(q);
}
const byMoney = (a, b) => b.c.fin.total - a.c.fin.total;
export const SORTS = {
  nota: (a, b) => (b.s.nota ?? -1) - (a.s.nota ?? -1) || b.s.cobertura - a.s.cobertura || byMoney(a, b),
  evidencia: (a, b) => b.s.cobertura - a.s.cobertura || (b.s.nota ?? -1) - (a.s.nota ?? -1) || byMoney(a, b),
  dinheiro: byMoney,
  numero: (a, b) => a.c.num.localeCompare(b.c.num)
};
export const semEvidencia = (list) => list.length > 0 && list.every(({ s }) => s.cobertura === 0);

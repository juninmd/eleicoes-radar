export const GIRO_MS = 20000;
export const disputasDoGiro = (ufEleitor) => [
  { cargo: "Presidente", uf: "BR" },
  { cargo: "Governador", uf: ufEleitor },
  { cargo: "Senador", uf: ufEleitor }
];
export function proxima(lista, atual) {
  const i = lista.findIndex((d) => d.cargo === atual.cargo && d.uf === atual.uf);
  return lista[(i + 1) % lista.length];
}

// Baixa o CSV bulk oficial da Cota para Exercício da Atividade Parlamentar (CEAP)
// nota a nota, todos os deputados, e filtra para os IDs que interessam (UF alvo).
// Fonte: camara.leg.br/cotas/Ano-{ANO}.csv.zip — mesmo dado usado no site de transparência
// da Câmara, mas em lote (evita paginar milhares de notas via API).
import { existsSync, mkdirSync } from "node:fs";
import { unzipSync } from "fflate";
import { db } from "./db";
import { gravarDespesas, lerDespesas, type Despesa } from "./ceap-carga";

const ANOS = (process.env.CEAP_ANOS ?? "2024,2025,2026").split(",").map(Number);

async function baixarEExtrair(ano: number): Promise<string> {
  const csvPath = `data/Ano-${ano}.csv`;
  // anos fechados ficam em cache; o ano corrente muda todo mês e é baixado de novo
  if (existsSync(csvPath) && ano < new Date().getFullYear()) return csvPath;

  console.log(`[ceap] baixando Ano-${ano}.csv.zip...`);
  const res = await fetch(`https://www.camara.leg.br/cotas/Ano-${ano}.csv.zip`);
  if (!res.ok) throw new Error(`falha ao baixar CEAP ${ano}: ${res.status}`);
  // fflate em vez do tar do sistema: o GNU tar (Linux) não abre zip, e o ano era pulado sempre
  console.log(`[ceap] extraindo...`);
  const nome = `Ano-${ano}.csv`;
  const csv = unzipSync(new Uint8Array(await res.arrayBuffer()), { filter: (f) => f.name === nome })[nome];
  if (!csv) throw new Error(`o zip de ${ano} não tem ${nome}`);
  mkdirSync("data", { recursive: true });
  await Bun.write(csvPath, csv);
  return csvPath;
}

export async function coletarCeap(deputadoIds: Set<number>) {
  // lê todos os anos antes de tocar no banco: falha de rede não pode apagar as despesas já coletadas
  const todas: Despesa[] = [];
  const falhas: number[] = [];
  for (const ano of ANOS) {
    try {
      const csvPath = await baixarEExtrair(ano);
      const { rows, linhas } = lerDespesas(await Bun.file(csvPath).text(), ano, deputadoIds);
      todas.push(...rows);
      console.log(`[ceap] ${ano}: ${rows.length} notas lidas (de ${linhas} linhas no arquivo)`);
    } catch (e) {
      falhas.push(ano);
      console.warn(`[ceap] ${ano} falhou, mantendo as notas da coleta anterior: ${(e as Error).message}`);
    }
  }
  gravarDespesas(db, todas, falhas);
  console.log(`[ceap] ${todas.length} notas gravadas${falhas.length ? ` (sem atualizar: ${falhas.join(", ")})` : ""}`);
}

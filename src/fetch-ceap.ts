// Baixa o CSV bulk oficial da Cota para Exercício da Atividade Parlamentar (CEAP)
// nota a nota, todos os deputados, e filtra para os IDs que interessam (UF alvo).
// Fonte: camara.leg.br/cotas/Ano-{ANO}.csv.zip — mesmo dado usado no site de transparência
// da Câmara, mas em lote (evita paginar milhares de notas via API).
import { existsSync, mkdirSync } from "node:fs";
import { db } from "./db";
import { gravarDespesas, lerDespesas, type Despesa } from "./ceap-carga";

const ANOS = (process.env.CEAP_ANOS ?? "2024,2025,2026").split(",").map(Number);

async function baixarEExtrair(ano: number): Promise<string> {
  const zipPath = `data/Ano-${ano}.zip`;
  const csvPath = `data/Ano-${ano}.csv`;
  // anos fechados ficam em cache; o ano corrente muda todo mês e é baixado de novo
  if (existsSync(csvPath) && ano < new Date().getFullYear()) return csvPath;

  console.log(`[ceap] baixando Ano-${ano}.csv.zip...`);
  const res = await fetch(`https://www.camara.leg.br/cotas/Ano-${ano}.csv.zip`);
  if (!res.ok) throw new Error(`falha ao baixar CEAP ${ano}: ${res.status}`);
  await Bun.write(zipPath, await res.arrayBuffer());

  console.log(`[ceap] extraindo...`);
  mkdirSync("data", { recursive: true });
  // git-bash empurra um tar (libarchive sem suporte a zip) na frente do PATH;
  // força o tar nativo do Windows (bsdtar com suporte a zip).
  const tarBin =
    process.platform === "win32" ? "C:\\Windows\\System32\\tar.exe" : "tar";
  const proc = Bun.spawn([tarBin, "-xf", zipPath, "-C", "data"]);
  if ((await proc.exited) !== 0) throw new Error(`tar saiu com código ${proc.exitCode} ao extrair ${zipPath}`);
  if (!existsSync(csvPath)) throw new Error(`extração não gerou ${csvPath}`);
  return csvPath;
}

export async function coletarCeap(deputadoIds: Set<number>) {
  // lê todos os anos antes de tocar no banco: falha de rede não pode apagar as despesas já coletadas
  const todas: Despesa[] = [];
  for (const ano of ANOS) {
    try {
      const csvPath = await baixarEExtrair(ano);
      const { rows, linhas } = lerDespesas(await Bun.file(csvPath).text(), ano, deputadoIds);
      todas.push(...rows);
      console.log(`[ceap] ${ano}: ${rows.length} notas lidas (de ${linhas} linhas no arquivo)`);
    } catch (e) {
      console.warn(`[ceap] pulando ano ${ano}: ${(e as Error).message}`);
    }
  }
  gravarDespesas(db, todas);
  console.log(`[ceap] ${todas.length} notas gravadas`);
}

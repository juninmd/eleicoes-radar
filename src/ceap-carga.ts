import type { Database } from "bun:sqlite";

export type Despesa = [number, number, number, string, string, string, string, number, string, string];

export function parseCsvLine(line: string): string[] {
  // formato: campos entre aspas, separados por ";"
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') inQuotes = !inQuotes;
    else if (c === ";" && !inQuotes) { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out;
}

/** Lê o CSV de um ano e devolve só as linhas dos deputados pedidos. Não toca no banco. */
export function lerDespesas(text: string, ano: number, deputadoIds: Set<number>): { rows: Despesa[]; linhas: number } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const header = parseCsvLine(lines[0] ?? "");
  const idx = (col: string) => header.indexOf(col);
  const iDep = idx("ideCadastro"); // chave = id da API v2 de deputados; nuDeputadoId é outro campo interno
  if (iDep < 0) throw new Error(`CSV de ${ano} sem a coluna ideCadastro`);
  const iMes = idx("numMes"), iAno = idx("numAno"), iFornecedor = idx("txtFornecedor"), iCnpj = idx("txtCNPJCPF");
  const iSubCota = idx("txtDescricao"), iData = idx("datEmissao"), iValor = idx("vlrLiquido"), iUrl = idx("urlDocumento");
  const iNumDoc = idx("numDocumento") >= 0 ? idx("numDocumento") : idx("ideDocumento");
  const rows: Despesa[] = [];
  let linhas = 0;
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i]?.trim()) continue;
    linhas++;
    const cols = parseCsvLine(lines[i]);
    const depId = Number(cols[iDep]);
    if (!deputadoIds.has(depId)) continue;
    rows.push([depId, Number(cols[iAno]) || ano, Number(cols[iMes]) || 0, cols[iFornecedor] ?? "", (cols[iCnpj] ?? "").trim(),
      cols[iSubCota] ?? "", cols[iData] ?? "", Number(cols[iValor]) || 0, cols[iNumDoc] ?? "", cols[iUrl] ?? ""]);
  }
  return { rows, linhas };
}

/**
 * Troca as despesas numa transação: se algo falhar, as anteriores continuam. Um ano que não pôde ser lido nesta coleta
 * (`anosComFalha`) mantém as linhas da coleta passada: sem isso, a nota sairia de um ano a menos, sem ninguém perceber.
 */
export function gravarDespesas(db: Database, rows: Despesa[], anosComFalha: number[] = []): void {
  if (rows.length === 0) throw new Error("nenhuma despesa lida; mantendo as despesas anteriores");
  const insert = db.prepare(
    `INSERT INTO despesas (deputadoId, ano, mes, fornecedor, cnpjCpf, subCota, dataEmissao, valorLiquido, numDocumento, urlDocumento)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  db.transaction(() => {
    db.prepare(`DELETE FROM despesas WHERE ano IS NULL OR ano NOT IN (${anosComFalha.map(() => "?").join(", ")})`).run(...anosComFalha);
    for (const r of rows) insert.run(...r);
  })();
}

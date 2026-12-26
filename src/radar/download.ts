// Downloads that survive a bad network: transient errors are retried, and a file only gets its final name when it is whole,
// because every script of the pipeline takes a file that exists for a complete one.
import { existsSync, renameSync, rmSync } from "node:fs";

export interface Opcoes {
  tentativas?: number;
  baseMs?: number;
  timeoutMs?: number;
  force?: boolean;
  pausa?: (ms: number) => Promise<unknown>;
}
const ESPERA_MAX_MS = 60_000;

// 429 and 5xx pass with time; any other error answer would be the same again.
const transitorio = (status: number): boolean => status === 429 || status >= 500;

/** GET with retries (exponential wait, or what Retry-After asks). `ler` runs inside the attempt: a body cut half way is retried too. */
export async function buscar<T>(url: string, ler: (r: Response) => Promise<T>, { tentativas = 4, baseMs = 1000, timeoutMs = 60_000, pausa = Bun.sleep }: Opcoes = {}): Promise<T> {
  for (let n = 1; ; n++) {
    let espera = baseMs * 2 ** (n - 1);
    let erro: Error;
    try {
      const res = await fetch(url, { headers: { Accept: "application/json, text/csv" }, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return await ler(res);
      erro = new Error(`HTTP ${res.status} ${url}`);
      if (!transitorio(res.status)) n = tentativas;
      espera = Math.max(espera, Number(res.headers.get("retry-after")) * 1000 || 0);
    } catch (e) {
      erro = new Error(`${e instanceof Error ? e.message : e} ${url}`);
    }
    if (n >= tentativas) throw erro;
    console.warn(`[fetch] ${erro.message}: tentativa ${n + 1} de ${tentativas}`);
    await pausa(Math.min(espera, ESPERA_MAX_MS));
  }
}

/** Writes `path` in one step: the bytes go to `path.part`, which is renamed when the body ended. */
export async function baixar(path: string, url: string, opcoes: Opcoes = {}): Promise<void> {
  const parcial = `${path}.part`;
  try {
    await buscar(url, async (res) => {
      const gravados = await Bun.write(parcial, res);
      // The header counts compressed bytes when the body is encoded, so only a plain body can be compared
      const esperado = res.headers.get("content-encoding") ? NaN : Number(res.headers.get("content-length") ?? NaN);
      if (gravados === 0 || (esperado > 0 && gravados !== esperado)) throw new Error(`arquivo incompleto (${gravados} de ${esperado || "?"} bytes)`);
    }, opcoes);
    renameSync(parcial, path);
  } finally {
    rmSync(parcial, { force: true });
  }
}

/**
 * One JSON per id, gathered in a single file. What was read is saved in `*.partial.json` along the way, so a run that fails or is
 * interrupted goes on from there. Returns the ids that could not be read; `path` is only written when there are none.
 */
export async function baixarPorId<T>(path: string, ids: number[], url: (id: number) => string, extrair: (json: unknown) => T, { force, ...opcoes }: Opcoes = {}): Promise<number[]> {
  const parcial = path.replace(/(\.json)?$/, ".partial.json");
  if (force) rmSync(parcial, { force: true });
  const lidos: Record<number, T> = existsSync(parcial) ? await Bun.file(parcial).json().catch(() => ({})) : {};
  const falhas: number[] = [];
  const fila = ids.filter((id) => !(id in lidos));
  const salvar = async (destino: string) => {
    await Bun.write(`${destino}.part`, JSON.stringify(lidos));
    renameSync(`${destino}.part`, destino);
  };
  let novos = 0;
  let salvando = Promise.resolve();
  const trabalhar = async () => {
    for (let id = fila.shift(); id !== undefined; id = fila.shift()) {
      try {
        lidos[id] = extrair(await buscar(url(id), (r) => r.json(), opcoes));
        if (++novos % 50 === 0) await (salvando = salvando.then(() => salvar(parcial)));
      } catch (e) {
        console.error(`[fetch] ${e instanceof Error ? e.message : e}`);
        falhas.push(id);
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, trabalhar));
  await salvar(falhas.length ? parcial : path);
  if (!falhas.length) rmSync(parcial, { force: true });
  return falhas;
}

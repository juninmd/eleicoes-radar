// Streams one latin1 CSV out of a (possibly multi-GB) TSE zip without materialising it.
import { Unzip, UnzipInflate } from "fflate";
import { createCsvParser, type Row } from "./csv";

// Local file header, empty archive or spanned marker: what a real zip starts with.
const ZIP_SIGS = [[0x50, 0x4b, 0x03, 0x04], [0x50, 0x4b, 0x05, 0x06], [0x50, 0x4b, 0x07, 0x08]];
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(" ");

async function assertZip(zipPath: string): Promise<void> {
  const head = new Uint8Array(await Bun.file(zipPath).slice(0, 4).arrayBuffer());
  if (ZIP_SIGS.some((sig) => head.length === sig.length && sig.every((b, i) => head[i] === b))) return;
  const txt = new TextDecoder("latin1").decode(head).trimStart();
  const hint = txt.startsWith("<") ? " — parece uma página HTML (bloqueio do WAF do TSE?); baixe de novo com User-Agent de navegador" : "";
  throw new Error(`${zipPath} não é um zip (primeiros bytes: ${hex(head) || "vazio"})${hint}`);
}

export async function forEachZipRow(
  zipPath: string,
  fileName: string,
  onRow: (r: Row) => void,
  opts: { match?: (name: string) => boolean } = {},
): Promise<number> {
  await assertZip(zipPath);
  const match = opts.match ?? ((name: string) => name === fileName);
  const parser = createCsvParser(";");
  const decoder = new TextDecoder("latin1");
  let found = false;
  let finished = false;
  let failure: Error | null = null;
  let rows = 0;
  const seen: string[] = [];
  const drain = (it: Iterable<Row>) => {
    for (const r of it) {
      rows++;
      onRow(r);
    }
  };
  const unzip = new Unzip((file) => {
    if (seen.length < 20) seen.push(file.name);
    if (!match(file.name)) return;
    found = true;
    file.ondata = (err, chunk, final) => {
      if (err) failure = err;
      else {
        drain(parser.feed(decoder.decode(chunk, { stream: !final })));
        if (final) {
          drain(parser.end());
          finished = true;
        }
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  for await (const chunk of Bun.file(zipPath).stream()) {
    unzip.push(chunk);
    if (failure) throw failure;
    if (finished) break;
  }
  if (!finished) unzip.push(new Uint8Array(0), true);
  if (failure) throw failure;
  if (!found) {
    const nomes = seen.length ? ` (nomes no zip: ${seen.join(", ")})` : " (zip sem entradas)";
    throw new Error(`${fileName} não está em ${zipPath}${nomes}`);
  }
  return rows;
}

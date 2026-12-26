// Quote-aware CSV parser: TSE/Câmara files embed newlines
// and delimiters inside quoted fields, so a naive split("\n") corrupts rows.
export type Row = Record<string, string>;

// Incremental parser: feed() may be called with arbitrary chunks (quotes and CRLF can
// straddle chunk boundaries), end() flushes the last record.
export function createCsvParser(delimiter = ";") {
  let header: string[] | null = null;
  let field = "";
  let record: string[] = [];
  let inQuotes = false;
  let quotePending = false; // '"' inside quotes at a chunk end: escaped quote or closing?
  let crPending = false;
  let first = true;
  let quoted = false; // current field opened with a quote: a later '"' is literal text, not a new quoted span

  const emit = (): Row | null => {
    record.push(field);
    field = "";
    const cols = record;
    record = [];
    if (!header) {
      header = cols.map((h) => h.trim());
      return null;
    }
    if (cols.length === 1 && cols[0] === "") return null;
    const row: Row = {};
    for (let i = 0; i < header.length; i++) row[header[i]!] = cols[i] ?? "";
    return row;
  };

  function* feed(text: string): Generator<Row> {
    let i = 0;
    if (first && text.length > 0) {
      first = false;
      if (text.charCodeAt(0) === 0xfeff) i = 1;
    }
    for (; i < text.length; i++) {
      const c = text[i];
      if (crPending) {
        crPending = false;
        if (c === "\n") continue;
      }
      if (quotePending) {
        quotePending = false;
        if (c === '"') {
          field += '"';
          continue;
        }
        inQuotes = false;
      }
      if (inQuotes) {
        if (c === '"') {
          if (i + 1 === text.length) quotePending = true;
          else if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else inQuotes = false;
        } else field += c;
      } else if (c === '"' && field === "" && !quoted) {
        inQuotes = true;
        quoted = true;
      }
      else if (c === delimiter) {
        record.push(field);
        field = "";
        quoted = false;
      } else if (c === "\n" || c === "\r") {
        quoted = false;
        if (c === "\r") {
          if (i + 1 === text.length) crPending = true;
          else if (text[i + 1] === "\n") i++;
        }
        const row = emit();
        if (row) yield row;
      } else field += c;
    }
  }

  function* end(): Generator<Row> {
    if (field !== "" || record.length > 0) {
      const row = emit();
      if (row) yield row;
    }
  }
  return { feed, end };
}

export function* parseCsv(text: string, delimiter = ";"): Generator<Row> {
  const p = createCsvParser(delimiter);
  yield* p.feed(text);
  yield* p.end();
}

export const decodeLatin1 = (buf: Uint8Array | ArrayBuffer) => new TextDecoder("latin1").decode(buf);

// "1.234,56" (pt-BR) and "1234.56" both appear across sources.
// Dot-only grouping (1-3 leading digits, groups of 3) is read as thousands: "1.234" = 1234.
// Up to two decimals ("216.3", "1234.56") stay decimal; values like "12.3456" are not grouping either.
export function parseNumber(s: string | undefined): number {
  if (!s) return 0;
  const t = s.trim();
  if (t === "" || t === "#NULO" || t === "#NE") return 0;
  let normalized = t;
  if (t.includes(",")) normalized = t.replace(/\./g, "").replace(",", ".");
  else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(t)) normalized = t.replace(/\./g, "");
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

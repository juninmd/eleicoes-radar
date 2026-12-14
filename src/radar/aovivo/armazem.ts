// What survives a restart: the cheering poll and the push subscriptions. Presence stays in memory only.
// A vote is stored as an HMAC of the browser's random code (with a salt kept in the same file), never the code itself, next to the pick;
// a push subscription is the browser's own push address (needed to send). No IP, name or place is ever written.
// A disk problem degrades to memory-only for that call (logged once): the live tab must keep working without its extras.
import { Database } from "bun:sqlite";
import { randomBytes } from "node:crypto";

export interface Armazem {
  persistente: boolean;
  hash(id: string): string;
  votosDe(corrida: string): [string, string][];
  gravarVoto(corrida: string, hash: string, opcao: string): void;
  endpoints(): string[];
  gravarEndpoint(endpoint: string): void;
  apagarEndpoint(endpoint: string): void;
  /** Projects a subscriber follows, with the last agenda event already announced (events only grow, so an older id is not news). */
  seguidos(): [endpoint: string, prop: number, evento: number][];
  seguir(endpoint: string, prop: number): void;
  deixar(endpoint: string, prop: number): void;
  avisou(endpoint: string, prop: number, evento: number): void;
  fechar(): void;
}

const hasher = (sal: string) => (id: string) => new Bun.CryptoHasher("sha256", sal).update(id).digest("hex");

// Used in tests and when no database path is configured: everything lives and dies with the process, as before.
export function armazemMemoria(): Armazem {
  const hash = hasher(randomBytes(16).toString("hex"));
  const votos = new Map<string, Map<string, string>>();
  const pushes = new Set<string>();
  const segue = new Map<string, number>(); // `${endpoint} ${prop}` -> last event announced
  return {
    persistente: false,
    hash,
    votosDe: (c) => [...(votos.get(c) ?? [])],
    gravarVoto: (c, h, o) => { if (!votos.has(c)) votos.set(c, new Map()); votos.get(c)!.set(h, o); },
    endpoints: () => [...pushes],
    gravarEndpoint: (e) => { pushes.add(e); },
    apagarEndpoint: (e) => { pushes.delete(e); for (const k of segue.keys()) if (k.startsWith(`${e} `)) segue.delete(k); },
    seguidos: () => [...segue].map(([k, v]) => { const i = k.lastIndexOf(" "); return [k.slice(0, i), Number(k.slice(i + 1)), v] as [string, number, number]; }),
    seguir: (e, p) => { if (!segue.has(`${e} ${p}`)) segue.set(`${e} ${p}`, 0); },
    deixar: (e, p) => { segue.delete(`${e} ${p}`); },
    avisou: (e, p, ev) => { segue.set(`${e} ${p}`, ev); },
    fechar: () => {},
  };
}

export interface AbrirOpts { agora?: () => number; retencaoMs?: number }

export function abrirArmazem(caminho: string, { agora = Date.now, retencaoMs = 90 * 86_400_000 }: AbrirOpts = {}): Armazem {
  const db = new Database(caminho, { create: true });
  db.run("PRAGMA journal_mode = WAL");
  db.run("PRAGMA synchronous = NORMAL");
  db.run("PRAGMA busy_timeout = 3000"); // a rolling restart briefly has two pods on the same file
  db.run("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
  db.run("CREATE TABLE IF NOT EXISTS votos (corrida TEXT NOT NULL, h TEXT NOT NULL, opcao TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (corrida, h))");
  db.run("CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, t INTEGER NOT NULL)");
  db.run("CREATE TABLE IF NOT EXISTS segue (endpoint TEXT NOT NULL, prop INTEGER NOT NULL, evento INTEGER NOT NULL DEFAULT 0, t INTEGER NOT NULL, PRIMARY KEY (endpoint, prop))");
  db.run("INSERT OR IGNORE INTO meta (k, v) VALUES ('sal', ?)", [randomBytes(32).toString("hex")]);
  const sal = (db.query("SELECT v FROM meta WHERE k = 'sal'").get() as { v: string }).v;
  // Old rows go: a vote or a subscription nobody renewed in `retencaoMs` is not kept after the election.
  const corte = agora() - retencaoMs;
  db.run("DELETE FROM votos WHERE t < ?", [corte]);
  db.run("DELETE FROM push WHERE t < ?", [corte]);
  db.run("DELETE FROM segue WHERE t < ?", [corte]);

  let avisou = false;
  let fechado = false;
  const seguro = <T,>(fallback: T, f: () => T): T => {
    try { return f(); } catch (e) { if (!avisou) { avisou = true; console.error(`armazém: ${e}`); } return fallback; }
  };
  const lerVotos = db.query("SELECT h, opcao FROM votos WHERE corrida = ?");
  const gravaVoto = db.query("INSERT INTO votos (corrida, h, opcao, t) VALUES (?, ?, ?, ?) ON CONFLICT (corrida, h) DO UPDATE SET opcao = excluded.opcao, t = excluded.t");
  const lerPush = db.query("SELECT endpoint FROM push");
  const gravaPush = db.query("INSERT INTO push (endpoint, t) VALUES (?, ?) ON CONFLICT (endpoint) DO UPDATE SET t = excluded.t");
  const apagaPush = db.query("DELETE FROM push WHERE endpoint = ?");
  const apagaSegue = db.query("DELETE FROM segue WHERE endpoint = ?");
  const lerSegue = db.query("SELECT endpoint, prop, evento FROM segue");
  const gravaSegue = db.query("INSERT INTO segue (endpoint, prop, t) VALUES (?, ?, ?) ON CONFLICT (endpoint, prop) DO UPDATE SET t = excluded.t");
  const tiraSegue = db.query("DELETE FROM segue WHERE endpoint = ? AND prop = ?");
  const avisaSegue = db.query("UPDATE segue SET evento = ? WHERE endpoint = ? AND prop = ?");

  return {
    persistente: true,
    hash: hasher(sal),
    votosDe: (c) => seguro([], () => (lerVotos.all(c) as { h: string; opcao: string }[]).map((r) => [r.h, r.opcao] as [string, string])),
    gravarVoto: (c, h, o) => seguro(undefined, () => { gravaVoto.run(c, h, o, agora()); }),
    endpoints: () => seguro([], () => (lerPush.all() as { endpoint: string }[]).map((r) => r.endpoint)),
    gravarEndpoint: (e) => seguro(undefined, () => { gravaPush.run(e, agora()); }),
    apagarEndpoint: (e) => seguro(undefined, () => { apagaPush.run(e); apagaSegue.run(e); }),
    seguidos: () => seguro([], () => (lerSegue.all() as { endpoint: string; prop: number; evento: number }[]).map((r) => [r.endpoint, r.prop, r.evento] as [string, number, number])),
    seguir: (e, p) => seguro(undefined, () => { gravaSegue.run(e, p, agora()); }),
    deixar: (e, p) => seguro(undefined, () => { tiraSegue.run(e, p); }),
    avisou: (e, p, ev) => seguro(undefined, () => { avisaSegue.run(ev, e, p); }),
    fechar: () => { if (fechado) return; fechado = true; seguro(undefined, () => { db.run("PRAGMA wal_checkpoint(TRUNCATE)"); db.close(); }); },
  };
}

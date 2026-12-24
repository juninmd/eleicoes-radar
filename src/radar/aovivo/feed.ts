// Atom 1.0 feed of the live count events (the same ones that go to push). Feed readers and bots can follow the count
// without a browser subscription and without an account; nothing user-specific is stored or returned.
import type { Evento } from "./eventos.js";
import { FEED_PATH, SITE } from "../site.js";

export const FEED_URL = `${SITE}${FEED_PATH}`;
const TITULO = "Radar do Voto 2026 · Apuração ao vivo";
const AVISO = "Eventos da apuração lidos do TSE. O Radar não indica voto.";

// XML 1.0 forbids most control characters; the five markup characters are escaped so TSE names and our own text stay data.
const xml = (s: string) =>
  s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);

const iso = (t: number, fallback: number) => new Date(Number.isFinite(t) ? t : fallback).toISOString();

/** Builds the feed from the monitor's events (newest first). `agora` is the fallback timestamp when nothing happened yet. */
export function feedAtom(eventos: Evento[], agora: number): string {
  const maisNovo = eventos.reduce((m, e) => (Number.isFinite(e.t) && e.t > m ? e.t : m), -Infinity);
  const updated = iso(Number.isFinite(maisNovo) ? maisNovo : agora, agora);
  const entries = eventos.map((e) => [
    "  <entry>",
    `    <id>urn:radar-do-voto:evento:${xml(e.id)}</id>`,
    `    <title>${xml(e.titulo)}</title>`,
    `    <summary>${xml(e.texto)}</summary>`,
    `    <updated>${iso(e.t, agora)}</updated>`,
    `    <category term="${xml(e.tipo)}"/>`,
    `    <link rel="alternate" type="text/html" href="${SITE}/#aovivo"/>`,
    "  </entry>",
  ].join("\n")).join("\n");
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="pt-BR">',
    `  <id>${FEED_URL}</id>`,
    `  <title>${xml(TITULO)}</title>`,
    `  <subtitle>${xml(AVISO)}</subtitle>`,
    `  <link rel="self" type="application/atom+xml" href="${FEED_URL}"/>`,
    `  <link rel="alternate" type="text/html" href="${SITE}/#aovivo"/>`,
    `  <updated>${updated}</updated>`,
    "  <author><name>Radar do Voto</name></author>",
    ...(entries ? [entries] : []),
    "</feed>",
    "",
  ].join("\n");
}

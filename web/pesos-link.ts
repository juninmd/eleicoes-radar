// Shareable weights link: the 11 indicator levels travel in ?pesos=<version><levels>.
// Pure, so the codec, validation and URL helpers are testable without a page.
import { INDICATORS } from "./score.js";
import type { Weights } from "./score.js";

export const PARAM_PESOS = "pesos";
export const VERSAO_PESOS = 1;
const MAX_NIVEL = 3;

export function codificarPesos(weights: Weights): string {
  const niveis = INDICATORS.map(({ key }) => {
    const n = Number(weights[key] ?? 0);
    return String(Number.isFinite(n) ? Math.min(MAX_NIVEL, Math.max(0, Math.round(n))) : 0);
  }).join("");
  return `${VERSAO_PESOS}${niveis}`;
}

export function decodificarPesos(code: unknown): Weights | null {
  if (typeof code !== "string" || code.length !== 1 + INDICATORS.length) return null;
  if (code[0] !== String(VERSAO_PESOS)) return null;
  const out: Weights = {};
  for (let i = 0; i < INDICATORS.length; i++) {
    const ch = code[i + 1]!;
    if (ch < "0" || ch > String(MAX_NIVEL)) return null;
    out[INDICATORS[i]!.key] = Number(ch);
  }
  return out;
}

// Absolute link to the same path, with the weights in the query; the hash (open tab or candidate) is dropped.
export function linkPesos(href: string, weights: Weights): string {
  const url = new URL(href);
  url.hash = "";
  url.searchParams.set(PARAM_PESOS, codificarPesos(weights));
  return url.href;
}

// Reads the weights from a URL; null when the parameter is absent or malformed.
export function pesosDaUrl(href: string): Weights | null {
  try {
    return decodificarPesos(new URL(href).searchParams.get(PARAM_PESOS));
  } catch {
    return null;
  }
}

// Removes only the weights parameter, keeping the other query parameters and the hash.
export function semPesosNaUrl(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(PARAM_PESOS);
  return `${url.pathname}${url.search}${url.hash}`;
}

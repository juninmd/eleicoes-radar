import { TEM_SEGUNDO_TURNO } from "./apuracao-tse.js";
const CHAVE = "radar:turno";
const INICIO_2T = Date.UTC(2026, 9, 25, 3);
export function lerTurno(agora = new Date) {
  const padrao = agora.getTime() >= INICIO_2T ? 2 : 1;
  try {
    const v = localStorage.getItem(CHAVE);
    return v === "1" ? 1 : v === "2" ? 2 : padrao;
  } catch {
    return padrao;
  }
}
export function gravarTurno(t) {
  try {
    localStorage.setItem(CHAVE, String(t));
  } catch {}
}
export function seletorTurno(cargo, turno) {
  if (!TEM_SEGUNDO_TURNO.has(cargo))
    return "";
  const b = (t, rot) => `<button type="button" data-turno="${t}" aria-pressed="${turno === t}">${rot}</button>`;
  return `<div class="apu-vistas apu-turnos" role="group" aria-label="Turno">${b(1, "1º turno")}${b(2, "2º turno")}</div>
    <span class="muted small apu-turno-datas">1º turno em 04/10 · 2º turno em 25/10</span>`;
}

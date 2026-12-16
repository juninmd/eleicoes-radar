export function epochDe(d) {
  const dia = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d?.versao?.data ?? "");
  const hora = /^(\d{2}):(\d{2}):(\d{2})$/.exec(d?.versao?.hora ?? "");
  return dia && hora ? Date.UTC(Number(dia[3]), Number(dia[2]) - 1, Number(dia[1]), Number(hora[1]) + 3, Number(hora[2]), Number(hora[3])) : NaN;
}
export function idadeTxt(ms) {
  const min = Math.floor(Math.max(0, ms) / 60000);
  if (min < 1)
    return "há segundos";
  if (min < 60)
    return `há ${min} min`;
  return `há ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
}
export function pausaDoTse(arquivos, agora, limiteMs = 10 * 60000) {
  const epochs = arquivos.map(epochDe).filter(Number.isFinite);
  if (!epochs.length)
    return null;
  const ultima = new Date(Math.max(...epochs));
  const idadeMs = agora.getTime() - ultima.getTime();
  return { ultima, idadeMs, parado: idadeMs > limiteMs };
}
export const POLL_RAPIDO_MS = 30000;
export const POLL_LENTO_MS = 120000;
export function intervaloDe(d, agora, base) {
  if (!d)
    return base;
  if (d.fase === "concluida")
    return POLL_LENTO_MS;
  if (d.fase !== "parcial")
    return base;
  const idade = agora.getTime() - epochDe(d);
  if (idade > 10 * 60000)
    return POLL_LENTO_MS;
  const s = d.secoes;
  return s && s.total > 0 && s.totalizadas / s.total >= 0.9 ? POLL_RAPIDO_MS : base;
}

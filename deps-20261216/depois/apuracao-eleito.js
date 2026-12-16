const UMA_VAGA = new Set(["Presidente", "Governador"]);
export const eleitoTse = (c) => /^eleit/i.test(c.situacao);
function contexto(d, cargo, uf) {
  const majoritario = UMA_VAGA.has(cargo) || cargo === "Senador";
  if (!d || !majoritario || d.fase === "aguardando")
    return null;
  if (cargo === "Presidente" && uf !== "BR")
    return null;
  const { apto, apurado } = d.eleitorado ?? {};
  const validos = d.votos?.validos;
  if (!(apto > 0) || !(apurado >= 0) || apurado > apto || !(validos > 0))
    return null;
  const ids = d.candidatos.map((c) => c.id);
  if (ids.some((id) => !id) || new Set(ids).size !== ids.length)
    return null;
  const ordem = [...d.candidatos].sort((a, b) => b.votos - a.votos);
  return { validos, ordem, soma: ordem.reduce((a, c) => a + c.votos, 0), falta: apto - apurado };
}
export function decididos(d, cargo, uf) {
  const nenhum = new Set;
  const ctx = contexto(d, cargo, uf);
  if (!ctx)
    return nenhum;
  const { ordem, falta } = ctx;
  const vagas = d.cargo?.vagas;
  let prova = nenhum;
  if (UMA_VAGA.has(cargo)) {
    if (vagas !== 1)
      return nenhum;
    const base = Math.max(ctx.validos, ctx.soma);
    if (ordem[0] && ordem[0].votos > (base + falta) / 2)
      prova = new Set([ordem[0].id]);
  } else {
    const ultimo = ordem[vagas - 1];
    const fora = ordem[vagas];
    if (ultimo && fora && ultimo.votos > 0 && ultimo.votos - fora.votos > falta)
      prova = new Set(ordem.slice(0, vagas).map((c) => c.id));
  }
  const contradiz = d.candidatos.some((c) => prova.has(c.id) ? c.situacao && !eleitoTse(c) : eleitoTse(c));
  return contradiz ? nenhum : prova;
}
const TSE_2T = /^2\s*[ºo°]?\s*turno/i;
export function segundoTurno(d, cargo, uf) {
  const ctx = UMA_VAGA.has(cargo) && d?.cargo?.vagas === 1 ? contexto(d, cargo, uf) : null;
  if (!ctx || ctx.ordem.length < 3)
    return null;
  const [a, b, terceiro] = ctx.ordem;
  const { falta } = ctx;
  if (!(a.votos > 0) || a.votos + falta > (Math.min(ctx.validos, ctx.soma) + falta) / 2)
    return null;
  const fechada = b.votos - terceiro.votos > falta;
  const marcados = d.candidatos.filter((c) => TSE_2T.test(c.situacao)).map((c) => c.id);
  if (d.candidatos.some(eleitoTse))
    return null;
  if (marcados.length && (!fechada || marcados.some((id) => id !== a.id && id !== b.id)))
    return null;
  return { finalistas: fechada ? [a.id, b.id] : null };
}

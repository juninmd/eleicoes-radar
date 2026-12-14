// Wires the live tab's server side: presence, the TSE monitor and push. Started by serve.ts in production only.
import { criarApi, type Api } from "./api.js";
import { abrirArmazem, armazemMemoria, type Armazem } from "./armazem.js";
import { criarMonitor } from "./monitor.js";
import { criarPauta } from "./pauta.js";
import { criarPresenca } from "./presenca.js";
import { criarPush, criarVapid } from "./push.js";

export async function criarRuntime(env: Record<string, string | undefined> = process.env): Promise<{ api: Api; parar: () => void }> {
  // RADAR_DB points at a file on a volume. Without it (or if it cannot be opened) the poll and the subscriptions live in memory, as before.
  let armazem: Armazem;
  try {
    armazem = env.RADAR_DB ? abrirArmazem(env.RADAR_DB, { retencaoMs: (Number(env.RADAR_RETENCAO_DIAS) || 90) * 86_400_000 }) : armazemMemoria();
  } catch (e) {
    console.error(`armazém: não abriu ${env.RADAR_DB} (${e}); seguindo só em memória`);
    armazem = armazemMemoria();
  }
  const presenca = criarPresenca({ armazem });
  const vapid = await criarVapid(env).catch((e) => { console.error(`push: chaves VAPID inválidas (${e})`); return null; });
  const push = criarPush({ vapid, armazem });
  const pauta = criarPauta({ armazem, push });
  const turno = env.RADAR_TURNO === "1" ? 1 : 2;
  const monitor = criarMonitor({
    turno,
    base: env.RADAR_TSE_BASE || undefined, // only for rehearsals against a fake TSE
    onOpcoes: (corrida, opcoes) => presenca.definirOpcoes(corrida, opcoes),
    onEventos: (eventos) => { console.log(`eventos ${eventos.map((e) => e.id).join(", ")}`); void push.notificar().then((x) => console.log(`push: ${x.enviados} enviados, ${x.removidos} removidos, ${x.falhas} falhas`)); },
  });
  if (env.RADAR_MONITOR !== "off") monitor.iniciar(Number(env.RADAR_MONITOR_MS) || 40_000);
  console.log(`ao vivo: monitor ${env.RADAR_MONITOR === "off" ? "desligado" : "ligado"} (turno ${turno}), push ${vapid ? "ligado" : "desligado (sem chaves VAPID)"}, armazém ${armazem.persistente ? `em disco (${push.total()} inscritos recuperados)` : "só em memória"}`);
  // Agenda of the Câmara: checked every 15 minutes, and only when somebody follows a bill (see pauta.ts).
  const relogioPauta = env.RADAR_PAUTA === "off" ? null : setInterval(() => { void pauta.verificar().then((n) => n && console.log(`pauta: ${n} avisos`), (e) => console.error(`pauta: ${e}`)); }, Number(env.RADAR_PAUTA_MS) || 15 * 60_000);
  // `kubectl exec deploy/eleicoes-radar -- kill -USR2 1`: sends a clearly labelled test notice to every subscriber. No HTTP route does this.
  process.on("SIGUSR2", () => {
    const e = monitor.testar();
    console.log(`teste de push ${e.id}`);
    void push.notificar().then((x) => console.log(`push de teste: ${x.enviados} enviados, ${x.removidos} removidos, ${x.falhas} falhas (de ${push.total() + x.removidos} inscritos)`));
  });
  return { api: criarApi({ presenca, push, monitor, persistente: armazem.persistente, pauta }), parar: () => { if (relogioPauta) clearInterval(relogioPauta); monitor.parar(); armazem.fechar(); } };
}

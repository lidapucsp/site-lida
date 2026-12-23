/**
 * Prazos do quadro (TAR-04): situação, filtro, ordem e "meus prazos próximos".
 * Módulo puro: `hoje` entra por parâmetro para os testes. Datas são `YYYY-MM-DD` (coluna `date`),
 * comparadas como dias inteiros, sem hora e sem fuso.
 */
import type { Tarefa } from '@/lib/permissoesTarefas'

/** Quantos dias à frente a tarefa é considerada "a vencer em breve". */
export const DIAS_EM_BREVE = 3
/** Janela de "Próximos 7 dias" e de "Meus prazos". */
export const DIAS_DA_SEMANA = 7

export function hojeLocal(agora = new Date()): string {
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`
}

const emDias = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number)
  return Date.UTC(a, m - 1, d) / 86_400_000
}

/** Dias de `hoje` até o prazo: negativo = já passou. */
export const diasAte = (prazo: string, hoje: string) => emDias(prazo) - emDias(hoje)

export type SituacaoDoPrazo = 'sem' | 'vencida' | 'hoje' | 'em_breve' | 'ok'

/** Tarefa concluída, sem prazo ou ainda só um pedido não chama atenção. */
export function situacaoDoPrazo(t: Pick<Tarefa, 'prazo' | 'status' | 'arquivada'>, hoje = hojeLocal()): SituacaoDoPrazo {
  if (!t.prazo || t.arquivada || t.status === 'concluido' || t.status === 'recusada') return 'sem'
  const dias = diasAte(t.prazo, hoje)
  if (dias < 0) return 'vencida'
  if (dias === 0) return 'hoje'
  return dias <= DIAS_EM_BREVE ? 'em_breve' : 'ok'
}

const dataCurta = (iso: string) => iso.slice(8, 10) + '/' + iso.slice(5, 7)

/** Texto curto do cartão: só destaca o que importa; o resto é a data. */
export function rotuloDoPrazo(t: Pick<Tarefa, 'prazo' | 'status' | 'arquivada'>, hoje = hojeLocal()): string {
  if (!t.prazo) return ''
  const dias = diasAte(t.prazo, hoje)
  switch (situacaoDoPrazo(t, hoje)) {
    case 'vencida':
      return dias === -1 ? 'Venceu ontem' : `Venceu ${dataCurta(t.prazo)}`
    case 'hoje':
      return 'Vence hoje'
    case 'em_breve':
      return dias === 1 ? 'Vence amanhã' : `Vence ${dataCurta(t.prazo)}`
    default:
      return dataCurta(t.prazo)
  }
}

export type FiltroDePrazo = 'todos' | 'vencidas' | 'semana' | 'sem_prazo'
export type OrdemDoQuadro = 'recentes' | 'prazo'

export function passaNoPrazo(t: Tarefa, filtro: FiltroDePrazo, hoje = hojeLocal()): boolean {
  switch (filtro) {
    case 'todos':
      return true
    case 'sem_prazo':
      return !t.prazo
    case 'vencidas':
      return situacaoDoPrazo(t, hoje) === 'vencida'
    case 'semana':
      // inclui o que já venceu: devia ter saído
      return situacaoDoPrazo(t, hoje) !== 'sem' && diasAte(t.prazo as string, hoje) <= DIAS_DA_SEMANA
  }
}

/** "recentes" mantém a ordem recebida (mais novas primeiro); "prazo" põe o mais próximo no topo, sem prazo no fim. */
export function ordenar(tarefas: Tarefa[], ordem: OrdemDoQuadro): Tarefa[] {
  if (ordem === 'recentes') return tarefas
  return [...tarefas].sort((a, b) => {
    if (a.prazo === b.prazo) return 0
    if (!a.prazo) return 1
    if (!b.prazo) return -1
    return a.prazo < b.prazo ? -1 : 1
  })
}

/** Tarefas da pessoa em andamento (não concluídas) que venceram ou vencem em até 7 dias. */
export function meusPrazosProximos(usuarioId: string, tarefas: Tarefa[], hoje = hojeLocal()): Tarefa[] {
  return ordenar(
    tarefas.filter(
      (t) =>
        t.responsavelId === usuarioId &&
        !t.arquivada &&
        (t.status === 'a_fazer' || t.status === 'em_andamento' || t.status === 'revisao') &&
        t.prazo !== null &&
        diasAte(t.prazo, hoje) <= DIAS_DA_SEMANA,
    ),
    'prazo',
  )
}

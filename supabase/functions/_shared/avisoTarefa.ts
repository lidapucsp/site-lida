// TAR-07: aviso por e-mail ao responsável de uma tarefa do quadro. Módulo puro (sem Deno, sem rede): o banco e o SMTP
// entram por `deps`, o que permite testar tudo com simulações. Reaproveita do MAIL-02 o SMTP, os limites e o log (envios_email).
// Quem pode avisar, o limite de 10 min por tarefa+pessoa e o e-mail do destinatário são decididos NO BANCO
// (reservar_aviso_tarefa): o corpo da requisição só traz o id da tarefa, nunca destinatário.
import { assuntoTarefa, gerarEmailTarefa, primeiroNome, type ContextoEmail } from './emailModelos.ts'
import { classificarErro, emailValido, resumo, type ConfigEnvio, type RegistroEnvio, type RespostaEnvio, type Smtp } from './envioEmail.ts'

export const JANELA_AVISO_MIN = 10
export const MODELO_AVISO_TAREFA = 'tarefa_atribuida'
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Resposta de reservar_aviso_tarefa (banco). Sem `ok`, vem `codigo` e `motivo`. */
export interface ReservaAviso {
  ok: boolean
  codigo?: 'sem_permissao' | 'nao_encontrada' | 'estado' | 'sem_email' | 'limite'
  motivo?: string
  espera_min?: number
  historico_id?: number
  titulo?: string
  prazo?: string | null
  email?: string
  responsavel_nome?: string | null
  quem_nome?: string | null
}

export interface DepsAviso {
  userId: string
  userNome: string | null
  config: ConfigEnvio
  ctx: Omit<ContextoEmail, 'nome'>
  smtp: Smtp
  /** Chama reservar_aviso_tarefa(userId, tarefa): confere permissão e limite e grava no histórico da tarefa */
  reservar(tarefaId: string): Promise<ReservaAviso>
  /** Desfaz a reserva (o e-mail não saiu) */
  cancelar(historicoId: number): Promise<void>
  usoNasUltimas24h(): Promise<number>
  /** Registra no log de envios (envios_email), sem conteúdo */
  registrar(r: Omit<RegistroEnvio, 'id'>): Promise<void>
}

const erro = (status: number, mensagem: string, extra: Record<string, unknown> = {}): RespostaEnvio => ({
  status, corpo: { success: false, error: mensagem, ...extra },
})

const STATUS_POR_CODIGO: Record<string, number> = { sem_permissao: 403, nao_encontrada: 404, estado: 409, sem_email: 422, limite: 429 }

export async function tratarAvisoTarefa(body: unknown, deps: DepsAviso): Promise<RespostaEnvio> {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const tarefaId = typeof b.tarefa_id === 'string' ? b.tarefa_id.trim() : ''
  if (!RE_UUID.test(tarefaId)) return erro(400, 'Tarefa inválida')

  const r = await deps.reservar(tarefaId)
  if (!r.ok || r.historico_id === undefined) {
    const codigo = r.codigo ?? 'estado'
    return erro(STATUS_POR_CODIGO[codigo] ?? 409, r.motivo ?? 'Não foi possível avisar por e-mail', {
      codigo, ...(r.espera_min ? { espera_min: r.espera_min } : {}),
    })
  }
  const historicoId = r.historico_id

  // Teto diário do MAIL-02 (o aviso também gasta do limite do Gmail). Fica DEPOIS da permissão: quem não pode avisar
  // recebe 403/404 e nunca vê o teto. Se estourou, desfaz a reserva (não trava os 10 minutos).
  if ((await deps.usoNasUltimas24h()) + 1 > deps.config.tetoDiario) {
    await deps.cancelar(historicoId)
    return erro(429, `Limite diário de e-mails atingido (${deps.config.tetoDiario} nas últimas 24 h). Tente mais tarde.`, { codigo: 'limite_diario' })
  }
  const email = (r.email ?? '').trim().toLowerCase()
  if (!emailValido(email)) {
    await deps.cancelar(historicoId)
    return erro(422, 'A conta do responsável não tem e-mail válido, então o aviso não pode ser enviado', { codigo: 'sem_email' })
  }

  const site = deps.ctx.urlSite.replace(/\/+$/, '')
  let msg
  try {
    msg = gerarEmailTarefa(
      { titulo: r.titulo ?? '', prazo: r.prazo ?? null, quemAtribuiu: r.quem_nome ?? deps.userNome ?? '', link: `${site}/quadro?tarefa=${tarefaId}` },
      { ...deps.ctx, nome: primeiroNome(r.responsavel_nome) },
    )
  } catch (e) {
    await deps.cancelar(historicoId)
    throw e
  }
  try {
    await deps.smtp.enviar({ para: email, assunto: msg.assunto, texto: msg.texto, html: msg.html })
  } catch (e) {
    await deps.cancelar(historicoId)   // não saiu: não fica no histórico nem trava os próximos 10 minutos
    return erro(502, `Não foi possível enviar o aviso: ${classificarErro(e).motivo}`)
  }

  // O e-mail já saiu: se o log falhar, não desfaz nada (o histórico da tarefa já tem o aviso)
  try {
    await deps.registrar({
      enviado_por: deps.userId, modelo: MODELO_AVISO_TAREFA, assunto: assuntoTarefa(r.titulo ?? '').slice(0, 200),
      conteudo_hash: await resumo(`${MODELO_AVISO_TAREFA}:${tarefaId}:${historicoId}`),
      destinatarios: [{ e: email, ...(primeiroNome(r.responsavel_nome) ? { n: primeiroNome(r.responsavel_nome) } : {}) }],
      total: 1, processados: 1, enviados: 1, falhas: [], status: 'concluido',
    })
  } catch (e) {
    console.error('[send-email] aviso enviado, mas o log falhou', e)
  }
  return { status: 200, corpo: { success: true, message: 'Aviso enviado por e-mail', janela_min: JANELA_AVISO_MIN } }
}

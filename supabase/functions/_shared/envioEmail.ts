// MAIL-02: regras do envio em lotes. Módulo puro (sem Deno, sem rede): quem manda de verdade (SMTP) e quem
// guarda (banco) entram por `deps`, o que permite testar tudo com simulações.
import { acharModelo, gerarEmail, primeiroNome, validarCampos, type ContextoEmail } from './emailModelos.ts'

export interface Destinatario { e: string; n?: string }
export interface Falha { e: string; m: string }

export interface ConfigEnvio {
  /** Máximo de destinatários por envio (padrão 400; o Gmail comum aceita ~500/dia no total) */
  tetoPorEnvio: number
  /** Máximo de e-mails nas últimas 24 h somando todos os envios (padrão 450) */
  tetoDiario: number
  /** Quantos e-mails por chamada da função (padrão 25) */
  tamanhoLote: number
  /** Pausa entre e-mails, em ms (padrão 600) */
  pausaMs: number
  /** Tentativas por e-mail (padrão 3) */
  tentativas: number
  /** Tempo máximo gasto numa chamada, em ms (padrão 90 000; o limite do Supabase é maior) */
  orcamentoMs: number
  /** Testes ("enviar para mim") por pessoa por hora (padrão 10) */
  tetoTestesHora: number
}

export function lerConfig(get: (chave: string) => string | undefined): ConfigEnvio {
  const num = (k: string, padrao: number, min: number, max: number) => {
    const n = Number(get(k))
    return Number.isFinite(n) && get(k) !== undefined && get(k) !== '' ? Math.min(max, Math.max(min, Math.floor(n))) : padrao
  }
  return {
    tetoPorEnvio: num('EMAIL_TETO_POR_ENVIO', 400, 1, 2000),
    tetoDiario: num('EMAIL_TETO_DIARIO', 450, 1, 2000),
    tamanhoLote: num('EMAIL_TAMANHO_LOTE', 25, 1, 100),
    pausaMs: num('EMAIL_PAUSA_MS', 600, 0, 10000),
    tentativas: num('EMAIL_TENTATIVAS', 3, 1, 5),
    orcamentoMs: num('EMAIL_ORCAMENTO_MS', 90000, 5000, 300000),
    tetoTestesHora: num('EMAIL_TETO_TESTES_HORA', 10, 1, 100),
  }
}

const RE_EMAIL = /^[^\s@<>(),;:"'\\]+@[^\s@<>(),;:"'\\]+\.[^\s@<>(),;:"'\\]{2,}$/

export function emailValido(e: string): boolean {
  return e.length <= 254 && RE_EMAIL.test(e)
}

/** Tira duplicados (sem diferenciar caixa) e separa os endereços inválidos. */
export function normalizarDestinatarios(lista: { email?: string | null; nome?: string | null }[]) {
  const vistos = new Set<string>()
  const validos: Destinatario[] = []
  const invalidos: string[] = []
  for (const item of lista) {
    const e = (item.email ?? '').trim().toLowerCase()
    if (!e) continue
    if (!emailValido(e)) { invalidos.push(e.slice(0, 80)); continue }
    if (vistos.has(e)) continue
    vistos.add(e)
    const n = primeiroNome(item.nome)
    validos.push(n ? { e, n } : { e })
  }
  return { validos, invalidos }
}

/** Separa uma lista colada (vírgula, ponto e vírgula, espaço ou linha). */
export function separarEmails(texto: string): string[] {
  return texto.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)
}

export type TipoErro = 'limite' | 'permanente' | 'temporario'

/** Classifica o erro do SMTP. Nunca devolve o texto bruto (pode ter dados do servidor): só um motivo curto. */
export function classificarErro(err: unknown): { tipo: TipoErro; motivo: string } {
  const msg = String((err as { message?: string })?.message ?? err ?? '').toLowerCase()
  if (/5\.4\.5|quota|daily user sending|too many (messages|recipients)|limit exceeded/.test(msg)) {
    return { tipo: 'limite', motivo: 'limite de envio do Gmail atingido' }
  }
  if (/\b55[0-9]\b|5\.1\.1|no such user|does not exist|invalid (recipient|address)|mailbox unavailable/.test(msg)) {
    return { tipo: 'permanente', motivo: 'endereço recusado pelo servidor' }
  }
  if (/auth|535|534|username and password/.test(msg)) {
    return { tipo: 'limite', motivo: 'falha de autenticação no SMTP (confira os segredos da função)' }
  }
  if (/\b4[0-9]{2}\b|timeout|timed out|econn|connection|socket|reset|temporar/.test(msg)) {
    return { tipo: 'temporario', motivo: 'falha temporária de conexão' }
  }
  return { tipo: 'temporario', motivo: 'erro ao enviar' }
}

export interface Smtp {
  enviar(msg: { para: string; assunto: string; texto: string; html: string }): Promise<void>
}

export interface ResultadoLote {
  /** Quantos destinatários da lista já foram tratados (enviados ou com falha) */
  processados: number
  enviados: number
  falhas: Falha[]
  /** true se parou por limite do Gmail/autenticação (não adianta continuar) */
  interrompido: boolean
  motivoInterrupcao?: string
}

/** Envia do destinatário `inicio` em diante, até o tamanho do lote ou o orçamento de tempo. */
export async function enviarLote(args: {
  destinatarios: Destinatario[]
  inicio: number
  config: ConfigEnvio
  smtp: Smtp
  gerar: (d: Destinatario) => { assunto: string; texto: string; html: string }
  dormir?: (ms: number) => Promise<void>
  agora?: () => number
}): Promise<ResultadoLote> {
  const { destinatarios, config, smtp, gerar } = args
  const dormir = args.dormir ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const agora = args.agora ?? (() => Date.now())
  const t0 = agora()
  const res: ResultadoLote = { processados: args.inicio, enviados: 0, falhas: [], interrompido: false }
  let feitosNoLote = 0

  while (res.processados < destinatarios.length && feitosNoLote < config.tamanhoLote) {
    // Folga de ~10 s para fechar a resposta: não começa outro e-mail perto do fim do orçamento
    if (feitosNoLote > 0 && agora() - t0 > config.orcamentoMs) break
    const d = destinatarios[res.processados]
    const msg = gerar(d)
    let ultimo: { tipo: TipoErro; motivo: string } | null = null
    let ok = false
    for (let tentativa = 1; tentativa <= config.tentativas; tentativa++) {
      try {
        await smtp.enviar({ para: d.e, ...msg })
        ok = true
        break
      } catch (err) {
        ultimo = classificarErro(err)
        if (ultimo.tipo !== 'temporario') break
        if (tentativa < config.tentativas) await dormir(config.pausaMs * 2 ** tentativa)
      }
    }
    if (ok) {
      res.enviados++
    } else if (ultimo && ultimo.tipo === 'limite') {
      // não conta este destinatário como tratado: continua dele quando o problema passar
      res.interrompido = true
      res.motivoInterrupcao = ultimo.motivo
      break
    } else {
      res.falhas.push({ e: d.e, m: ultimo?.motivo ?? 'erro ao enviar' })
    }
    res.processados++
    feitosNoLote++
    if (res.processados < destinatarios.length && feitosNoLote < config.tamanhoLote) await dormir(config.pausaMs)
  }
  return res
}

// ---------- tratador da requisição ----------

export type SpecDestinatarios =
  | { tipo: 'todos' }
  | { tipo: 'cargo'; cargo: string; area_id?: string }
  | { tipo: 'manual'; emails: string }

export interface Usuario { id: string; email: string | null; nome: string | null }

export interface RegistroEnvio {
  id: string
  enviado_por: string
  modelo: string
  assunto: string
  conteudo_hash: string
  destinatarios: Destinatario[]
  total: number
  processados: number
  enviados: number
  falhas: Falha[]
  status: 'em_andamento' | 'concluido' | 'parcial' | 'falha' | 'interrompido'
  /** Reserva do lote em curso: enquanto no futuro, outra chamada não envia este envio */
  bloqueado_ate?: string | null
}

export interface DepsEnvio {
  userId: string
  userEmail: string | null
  userNome: string | null
  config: ConfigEnvio
  ctx: Omit<ContextoEmail, 'nome'>
  smtp: Smtp
  listarUsuarios(): Promise<Usuario[]>
  pessoasComCargo(cargo: string, areaId?: string): Promise<string[]>
  /** E-mails das últimas 24 h: já enviados + ainda por enviar dos envios em andamento/interrompidos (e testes) */
  usoNasUltimas24h(): Promise<number>
  /** Testes feitos por esta pessoa na última hora */
  testesNaUltimaHora(userId: string): Promise<number>
  /** Envio igual (mesmo conteúdo) em andamento ou interrompido, criado nos últimos minutos; o mais antigo */
  acharConcorrente(hash: string, desdeMinutos: number): Promise<RegistroEnvio | null>
  /** Apaga um registro recém-criado que perdeu a disputa com outro igual */
  descartarEnvio(id: string): Promise<void>
  /** Reserva o lote ANTES de enviar: só dá certo se `processados` é o esperado e ninguém tem a reserva */
  reservarLote(id: string, processadosEsperado: number, ateMs: number): Promise<boolean>
  /** Solta a reserva (erro inesperado no meio do lote) */
  liberarLote(id: string): Promise<void>
  criarEnvio(r: Omit<RegistroEnvio, 'id'>): Promise<string>
  carregarEnvio(id: string): Promise<RegistroEnvio | null>
  /** Atualiza só se `processados` ainda for o esperado (evita duas chamadas ao mesmo tempo). Devolve se atualizou. */
  atualizarEnvio(id: string, processadosEsperado: number, patch: Partial<RegistroEnvio>): Promise<boolean>
  dormir?: (ms: number) => Promise<void>
  agora?: () => number
}

export interface RespostaEnvio { status: number; corpo: Record<string, unknown> }

const erro = (status: number, mensagem: string, extra: Record<string, unknown> = {}): RespostaEnvio => ({
  status,
  corpo: { success: false, error: mensagem, ...extra },
})

const CARGOS = ['admin', 'presidente', 'diretor', 'colaborador']
const AREAS = ['marketing', 'academico', 'administrativo', 'tecnologia', 'parcerias']

export async function resumo(texto: string): Promise<string> {
  const dados = new TextEncoder().encode(texto)
  const h = await crypto.subtle.digest('SHA-256', dados)
  return Array.from(new Uint8Array(h)).map((x) => x.toString(16).padStart(2, '0')).join('')
}

const FALHAS_MAX = 200
/** Janela (minutos) em que um envio igual ainda em andamento bloqueia um novo */
export const JANELA_DUPLICADO_MIN = 30

function conflitoDuplicado(igual: RegistroEnvio, userId: string): RespostaEnvio {
  const meu = igual.enviado_por === userId
  return erro(
    409,
    meu
      ? 'Já existe um envio igual em andamento. Use "Retomar envio" na lista de envios pendentes, sem criar outro.'
      : 'Outra pessoa já tem um envio igual em andamento. Aguarde terminar.',
    meu ? { envio_id: igual.id, duplicado: true } : { duplicado: true },
  )
}

function respostaProgresso(r: RegistroEnvio, interrompidoMotivo?: string): RespostaEnvio {
  const concluido = r.status !== 'em_andamento' && r.status !== 'interrompido'
  return {
    status: 200,
    corpo: {
      success: true,
      envio_id: r.id,
      status: r.status,
      total: r.total,
      processados: r.processados,
      enviados: r.enviados,
      falhas_total: r.falhas.length,
      falhas: r.falhas.slice(0, 20),
      concluido,
      interrompido: r.status === 'interrompido',
      motivo_interrupcao: interrompidoMotivo,
    },
  }
}

/** Trata um pedido já autenticado (quem chama foi validado por requireAdmin antes). */
export async function tratarEnvio(body: unknown, deps: DepsEnvio): Promise<RespostaEnvio> {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const acao = b.acao
  if (acao !== 'teste' && acao !== 'enviar') return erro(400, 'Ação inválida')

  const modelo = acharModelo(b.modelo)
  if (!modelo) return erro(400, 'Modelo inválido')
  const prep = validarCampos(modelo, b.campos, b.assunto)
  if (prep.erros.length) return erro(400, prep.erros[0], { erros: prep.erros })

  const gerarPara = (d: { n?: string }) => gerarEmail(modelo, prep.campos, prep.assunto, { ...deps.ctx, nome: d.n })

  // ---- teste: só para quem chamou ----
  if (acao === 'teste') {
    if (!deps.userEmail || !emailValido(deps.userEmail)) return erro(400, 'Sua conta não tem e-mail válido para o teste')
    if ((await deps.testesNaUltimaHora(deps.userId)) >= deps.config.tetoTestesHora) {
      return erro(429, `Limite de testes: no máximo ${deps.config.tetoTestesHora} por hora. Tente mais tarde.`)
    }
    const msg = gerarPara({ n: primeiroNome(deps.userNome) })
    try {
      await deps.smtp.enviar({ para: deps.userEmail, assunto: `[TESTE] ${msg.assunto}`, texto: msg.texto, html: msg.html })
    } catch (e) {
      return erro(502, `Não foi possível enviar o teste: ${classificarErro(e).motivo}`)
    }
    // O teste também é um e-mail real: entra no log (sem conteúdo) e conta no limite diário e no limite por hora
    await deps.criarEnvio({
      enviado_por: deps.userId, modelo: 'teste', assunto: msg.assunto.slice(0, 200),
      conteudo_hash: await resumo(`teste:${Date.now()}:${deps.userId}`), destinatarios: [], total: 1, processados: 1,
      enviados: 1, falhas: [], status: 'concluido',
    })
    return { status: 200, corpo: { success: true, message: 'Teste enviado para o seu e-mail' } }
  }

  // ---- envio real ----
  const hash = await resumo(JSON.stringify([modelo.id, prep.assunto, prep.campos]))
  let registro: RegistroEnvio | null = null

  if (typeof b.envio_id === 'string' && b.envio_id) {
    registro = await deps.carregarEnvio(b.envio_id)
    if (!registro || registro.enviado_por !== deps.userId) return erro(404, 'Envio não encontrado')
    if (registro.conteudo_hash !== hash || registro.modelo !== modelo.id) {
      return erro(409, 'O conteúdo mudou depois que o envio começou. Para continuar, use exatamente o mesmo conteúdo.')
    }
    if (registro.status !== 'em_andamento' && registro.status !== 'interrompido') {
      return respostaProgresso(registro)
    }
  } else {
    const spec = (b.destinatarios && typeof b.destinatarios === 'object' ? b.destinatarios : {}) as Record<string, unknown>
    if (modelo.id.startsWith('resultado_') && spec.tipo !== 'manual') {
      return erro(400, 'Resultado do processo seletivo só pode ser enviado por lista de e-mails (uma pessoa por envio).')
    }
    // Já existe um envio igual em andamento? Não cria outro (evita duplicar por clique duplo, outra aba ou outra pessoa)
    const igual = await deps.acharConcorrente(hash, JANELA_DUPLICADO_MIN)
    if (igual) return conflitoDuplicado(igual, deps.userId)
    let candidatos: { email: string | null; nome: string | null }[] = []
    if (spec.tipo === 'todos') {
      candidatos = await deps.listarUsuarios()
    } else if (spec.tipo === 'cargo') {
      const cargo = String(spec.cargo ?? '')
      const area = spec.area_id === undefined || spec.area_id === '' ? undefined : String(spec.area_id)
      if (!CARGOS.includes(cargo)) return erro(400, 'Cargo inválido')
      if (area !== undefined && !AREAS.includes(area)) return erro(400, 'Área inválida')
      const ids = new Set(await deps.pessoasComCargo(cargo, area))
      candidatos = (await deps.listarUsuarios()).filter((u) => ids.has(u.id))
    } else if (spec.tipo === 'manual') {
      const lista = separarEmails(String(spec.emails ?? ''))
      if (lista.length > deps.config.tetoPorEnvio) return erro(400, `Lista grande demais: máximo de ${deps.config.tetoPorEnvio} por envio.`)
      candidatos = lista.map((email) => ({ email, nome: null }))
      const { invalidos } = normalizarDestinatarios(candidatos)
      if (invalidos.length) return erro(400, `E-mail inválido na lista: ${invalidos.slice(0, 3).join(', ')}`, { invalidos })
    } else {
      return erro(400, 'Escolha os destinatários')
    }

    const { validos } = normalizarDestinatarios(candidatos)
    if (validos.length === 0) return erro(400, 'Nenhum destinatário encontrado para essa escolha')
    if (validos.length > deps.config.tetoPorEnvio) {
      return erro(400, `São ${validos.length} destinatários e o máximo por envio é ${deps.config.tetoPorEnvio}. Divida em grupos menores.`)
    }
    const hoje = await deps.usoNasUltimas24h()
    if (hoje + validos.length > deps.config.tetoDiario) {
      return erro(429, `Limite diário: já foram (ou estão reservados) ${hoje} e-mails nas últimas 24 h e este envio tem ${validos.length} (teto ${deps.config.tetoDiario}). Tente mais tarde ou reduza a lista.`)
    }

    const novo: Omit<RegistroEnvio, 'id'> = {
      enviado_por: deps.userId,
      modelo: modelo.id,
      assunto: prep.assunto,
      conteudo_hash: hash,
      destinatarios: validos,
      total: validos.length,
      processados: 0,
      enviados: 0,
      falhas: [],
      status: 'em_andamento',
    }
    const id = await deps.criarEnvio(novo)
    registro = { id, ...novo }
    // Duas chamadas ao mesmo tempo podem passar pela checagem acima: vale o registro mais antigo, o outro some
    const primeiro = await deps.acharConcorrente(hash, JANELA_DUPLICADO_MIN)
    if (primeiro && primeiro.id !== id) {
      await deps.descartarEnvio(id)
      return conflitoDuplicado(primeiro, deps.userId)
    }
  }

  // Reserva o lote ANTES de mandar qualquer e-mail: uma segunda chamada ao mesmo tempo é recusada aqui
  const reservou = await deps.reservarLote(registro.id, registro.processados, deps.config.orcamentoMs + 60000)
  if (!reservou) return erro(409, 'Outra chamada está processando este envio. Aguarde e tente de novo.')

  let r: ResultadoLote
  try {
    r = await enviarLote({
      destinatarios: registro.destinatarios,
      inicio: registro.processados,
      config: deps.config,
      smtp: deps.smtp,
      gerar: (d) => gerarPara(d),
      dormir: deps.dormir,
      agora: deps.agora,
    })
  } catch (e) {
    await deps.liberarLote(registro.id)
    throw e
  }

  const falhas = [...registro.falhas, ...r.falhas].slice(0, FALHAS_MAX)
  const falhasTotal = registro.falhas.length + r.falhas.length
  const enviados = registro.enviados + r.enviados
  const terminou = !r.interrompido && r.processados >= registro.total
  const status: RegistroEnvio['status'] = r.interrompido ? 'interrompido'
    : !terminou ? 'em_andamento'
    : falhasTotal === 0 ? 'concluido'
    : enviados === 0 ? 'falha'
    : 'parcial'
  const patch = { processados: r.processados, enviados, falhas, status, bloqueado_ate: null }
  const gravou = await deps.atualizarEnvio(registro.id, registro.processados, patch)
  if (!gravou) return erro(409, 'Não foi possível gravar o progresso (reserva expirada). Use "Retomar envio".')
  return respostaProgresso({ ...registro, ...patch }, r.motivoInterrupcao)
}

/**
 * Regras do quadro de tarefas, do lado da tela.
 *
 * Quem manda é o banco (migrations perm02 e tar02): toda mudança passa pelas funções
 * do Supabase, que conferem o cargo. Este módulo repete as mesmas regras só para a
 * tela saber o que oferecer e explicar por que algo não pode. Se uma regra mudar no
 * banco, mude aqui também.
 *
 * Módulo puro: sem React, sem Supabase.
 */
import type { AcaoTarefa, AreaId, PrioridadeTarefa, StatusTarefa } from '@/types/database'

export const AREAS = ['marketing', 'academico', 'administrativo', 'tecnologia', 'parcerias'] as const satisfies readonly AreaId[]
export type Area = AreaId

export const NOME_AREA: Record<Area, string> = {
  marketing: 'Marketing',
  academico: 'Acadêmico',
  administrativo: 'Administrativo',
  tecnologia: 'Tecnologia',
  parcerias: 'Parcerias',
}

/** Tarefa sem área é da presidência. */
export const nomeArea = (area: Area | null) => (area ? NOME_AREA[area] : 'Presidência')

export const COLUNAS = [
  { id: 'pendente', titulo: 'Pendentes de aprovação', curto: 'Pendentes' },
  { id: 'a_fazer', titulo: 'A fazer', curto: 'A fazer' },
  { id: 'em_andamento', titulo: 'Em andamento', curto: 'Andamento' },
  { id: 'revisao', titulo: 'Revisão', curto: 'Revisão' },
  { id: 'concluido', titulo: 'Concluído', curto: 'Concluído' },
] as const

export type ColunaId = (typeof COLUNAS)[number]['id']
/** `recusada` não é coluna própria: aparece em Pendentes, marcada. */
export type Status = StatusTarefa
export type Prioridade = PrioridadeTarefa
export type Acao = AcaoTarefa

/** Quem tem todos os campos vazios ou falsos é apenas membro. Uma pessoa pode acumular cargos e áreas. */
export interface Pessoa {
  id: string
  nome: string
  admin?: boolean
  presidente?: boolean
  diretorDe: Area[]
  colaboradorDe: Area[]
}

export interface Tarefa {
  id: string
  titulo: string
  descricao: string
  prazo: string | null
  prioridade: Prioridade
  status: Status
  /** Área dona da tarefa (a de destino, no caso de pedido). Vazia = tarefa da presidência. */
  area: Area | null
  /** Vazio enquanto um pedido para a área não foi aprovado (ou se a conta foi removida). */
  responsavelId: string | null
  criadorId: string | null
  /** Define quem revisa: tarefa dada a uma pessoa específica, a uma área ou a um grupo. */
  criadaPara: 'pessoa' | 'area' | 'grupo'
  motivoRecusa?: string
  comentarioRevisao?: string
  /** Sai do quadro sem ser apagada; pode ser restaurada. */
  arquivada?: boolean
  /** Último repasse (TAR-04): quem passou a tarefa para o responsável atual, e quando. */
  repassadaPorId?: string | null
  repassadaEm?: string | null
}

// ---------------------------------------------------------------------------
// Pessoas e cargos
// ---------------------------------------------------------------------------

/** Admin e presidente: veem tudo, criam para qualquer um e podem fazer qualquer ação. */
export const ehGestorGeral = (p: Pessoa) => Boolean(p.admin || p.presidente)
export const ehDiretor = (p: Pessoa) => p.diretorDe.length > 0
export const dirige = (p: Pessoa, area: Area | null) => area !== null && p.diretorDe.includes(area)
const pertence = (p: Pessoa, area: Area) => dirige(p, area) || p.colaboradorDe.includes(area)
export const acessaQuadro = (p: Pessoa) => ehGestorGeral(p) || ehDiretor(p) || p.colaboradorDe.length > 0
export const podeCriar = (p: Pessoa) => ehGestorGeral(p) || ehDiretor(p)
export const veColunaPendentes = (p: Pessoa) => ehGestorGeral(p) || ehDiretor(p)

export const pessoasDaArea = (pessoas: Pessoa[], area: Area) => pessoas.filter((p) => pertence(p, area))

export const timeDaArea = (pessoas: Pessoa[], area: Area) =>
  pessoas.filter((p) => p.colaboradorDe.includes(area) && !dirige(p, area))

/** Colaboradores das áreas que a pessoa dirige. */
export const meuTime = (usuario: Pessoa, pessoas: Pessoa[]) =>
  pessoas.filter((p) => p.id !== usuario.id && usuario.diretorDe.some((a) => p.colaboradorDe.includes(a) && !dirige(p, a)))

/** A área que dirige, senão a em que colabora (mesma ordem da tabela `areas`). */
const areaPrincipal = (p: Pessoa): Area | null =>
  AREAS.find((a) => dirige(p, a)) ?? AREAS.find((a) => p.colaboradorDe.includes(a)) ?? null

/** Quem pode receber a tarefa no lugar do responsável atual. Sem área, só a presidência. */
export const candidatosAResponsavel = (t: Tarefa, pessoas: Pessoa[]) =>
  t.area ? pessoasDaArea(pessoas, t.area) : pessoas.filter((p) => p.presidente)

// ---------------------------------------------------------------------------
// Quem vê
// ---------------------------------------------------------------------------

const aguardandoAprovacao = (t: Tarefa) => t.status === 'pendente' || t.status === 'recusada'

export function podeVer(usuario: Pessoa, t: Tarefa): boolean {
  if (ehGestorGeral(usuario)) return true
  if (dirige(usuario, t.area)) return true
  // Diretor acompanha o que pediu a outras áreas.
  if (ehDiretor(usuario) && t.criadorId === usuario.id) return true
  // Os demais: só o que é seu, depois de aprovado. Membro não vê nada.
  return !aguardandoAprovacao(t) && t.responsavelId === usuario.id && acessaQuadro(usuario)
}

// ---------------------------------------------------------------------------
// Revisão
// ---------------------------------------------------------------------------

/** Só vai direto para Concluído o que a pessoa criou para si mesma. */
export const vaiParaRevisao = (t: Tarefa) => t.responsavelId !== t.criadorId

/** Quem é chamado a aprovar a entrega (admin e presidência também podem aprovar qualquer uma). */
export function revisoresDe(t: Tarefa, pessoas: Pessoa[]): string[] {
  if (!t.responsavelId || !vaiParaRevisao(t)) return []

  const presidentes = pessoas.filter((p) => p.presidente).map((p) => p.id)
  const direcao = pessoas.filter((p) => dirige(p, t.area)).map((p) => p.id)

  let lista: (string | null)[]
  if (t.criadaPara === 'pessoa') {
    lista = [t.criadorId]
  } else {
    const responsavel = pessoas.find((p) => p.id === t.responsavelId)
    // Tarefa de diretor: a presidência. De colaborador: a direção da área.
    lista = responsavel && dirige(responsavel, t.area) ? presidentes : direcao
  }

  // Ninguém revisa a própria entrega.
  lista = lista.filter((id) => id !== t.responsavelId)
  if (!lista.length) lista = [t.criadorId]

  // Só vale quem ainda enxerga a tarefa.
  const validos = lista.filter((id): id is string => pessoas.some((p) => p.id === id && podeVer(p, t)))
  if (validos.length) return validos

  // Quem revisaria saiu ou perdeu o cargo: presidência e direção da área.
  return [...new Set([...presidentes, ...direcao])].filter((id) => id !== t.responsavelId)
}

// ---------------------------------------------------------------------------
// Ações
// ---------------------------------------------------------------------------

/** O que admin e presidência podem em cada status. */
const ACOES_DO_GESTOR: Record<Status, Acao[]> = {
  pendente: ['aprovar_pedido', 'recusar_pedido'],
  recusada: ['reenviar'],
  a_fazer: ['iniciar'],
  em_andamento: ['finalizar', 'voltar_a_fazer'],
  revisao: ['aprovar_entrega', 'devolver'],
  concluido: ['reabrir'],
}

export function acoesPermitidas(usuario: Pessoa, t: Tarefa, pessoas: Pessoa[]): Acao[] {
  if (t.arquivada || !podeVer(usuario, t)) return []
  if (ehGestorGeral(usuario)) return ACOES_DO_GESTOR[t.status]

  const responsavel = t.responsavelId === usuario.id
  const gerencia = dirige(usuario, t.area)
  const revisa = () => revisoresDe(t, pessoas).includes(usuario.id)

  switch (t.status) {
    case 'pendente':
      return gerencia ? ['aprovar_pedido', 'recusar_pedido'] : []
    case 'recusada':
      return t.criadorId === usuario.id ? ['reenviar'] : []
    case 'a_fazer':
      return responsavel || gerencia ? ['iniciar'] : []
    case 'em_andamento':
      if (responsavel) return ['finalizar', 'voltar_a_fazer']
      return gerencia ? ['voltar_a_fazer'] : []
    case 'revisao':
      return revisa() ? ['aprovar_entrega', 'devolver'] : []
    case 'concluido':
      // Quem pediu a outra área acompanha, mas não reabre o que é de lá.
      return revisa() || (t.criadorId === usuario.id && gerencia) ? ['reabrir'] : []
  }
}

export function podeEditar(usuario: Pessoa, t: Tarefa): boolean {
  if (t.arquivada || !podeVer(usuario, t)) return false
  if (ehGestorGeral(usuario)) return true
  if (t.status === 'concluido') return false
  if (dirige(usuario, t.area)) return true
  return t.criadorId === usuario.id && aguardandoAprovacao(t)
}

const STATUS_REPASSAVEIS: Status[] = ['a_fazer', 'em_andamento', 'revisao']

/**
 * Para quem esta pessoa pode repassar a tarefa (espelha `motivo_sem_repasse` do banco, TAR-04).
 * Lista vazia = não pode repassar. Direção da área só passa para si ou para colaborador;
 * presidência e admin, para qualquer pessoa da área. Tarefa sem área só vai para presidente.
 */
export function candidatosAoRepasse(usuario: Pessoa, t: Tarefa, pessoas: Pessoa[]): Pessoa[] {
  if (t.arquivada || !podeVer(usuario, t) || !STATUS_REPASSAVEIS.includes(t.status)) return []
  if (!ehGestorGeral(usuario) && !dirige(usuario, t.area)) return []
  return candidatosAResponsavel(t, pessoas).filter(
    (p) =>
      p.id !== t.responsavelId &&
      (t.area === null || ehGestorGeral(usuario) || p.id === usuario.id || !dirige(p, t.area)),
  )
}

export const podeRepassar = (usuario: Pessoa, t: Tarefa, pessoas: Pessoa[]) =>
  candidatosAoRepasse(usuario, t, pessoas).length > 0

/** Vale para arquivar, restaurar e excluir. */
export function podeRemover(usuario: Pessoa, t: Tarefa): boolean {
  if (!podeVer(usuario, t)) return false
  if (ehGestorGeral(usuario)) return true
  return t.criadorId === usuario.id && (dirige(usuario, t.area) || aguardandoAprovacao(t))
}

/** Quem se espera que aprove um pedido, para os textos da tela. */
export function quemAprovaPedido(area: Area | null, criadorId: string | null, pessoas: Pessoa[]): string {
  const direcao = `a direção de ${nomeArea(area)}`
  // A presidência não espera por si mesma.
  return pessoas.some((p) => p.id === criadorId && p.presidente) ? direcao : `${direcao} ou a presidência`
}

// ---------------------------------------------------------------------------
// Motivos: por que algo não é permitido, em linguagem simples.
// ---------------------------------------------------------------------------

const nomeDe = (pessoas: Pessoa[], id: string | null) => pessoas.find((p) => p.id === id)?.nome ?? 'a definir'

/** Monta "Só X, a presidência ou o admin podem ...". Admin e presidente sempre podem. */
function so(quem: string[], fazer: string): string {
  const todos = [...new Set([...quem, 'a presidência', 'o admin'])]
  return `Só ${todos.slice(0, -1).join(', ')} ou ${todos[todos.length - 1]} podem ${fazer}.`
}

/** Nomes das pessoas, sem as que já entram como "presidência" ou "admin". */
const nomes = (pessoas: Pessoa[], ids: string[]) =>
  pessoas.filter((p) => ids.includes(p.id) && !ehGestorGeral(p)).map((p) => p.nome)

const direcaoDe = (area: Area | null) => (area ? [`a direção de ${NOME_AREA[area]}`] : [])

const ARQUIVADA = 'Tarefa arquivada. Restaure antes de mexer nela.'

/** `null` quando a ação é permitida. */
export function motivoBloqueio(usuario: Pessoa, t: Tarefa, acao: Acao, pessoas: Pessoa[]): string | null {
  if (acoesPermitidas(usuario, t, pessoas).includes(acao)) return null
  if (!podeVer(usuario, t)) return 'Você não tem acesso a esta tarefa.'
  if (t.arquivada) return ARQUIVADA

  const direcao = direcaoDe(t.area)
  const responsavel = `o responsável (${nomeDe(pessoas, t.responsavelId)})`
  const revisores = revisoresDe(t, pessoas)

  switch (acao) {
    case 'iniciar':
    case 'voltar_a_fazer':
      return so([responsavel, ...direcao], 'mover esta tarefa')
    case 'finalizar':
      return so([responsavel], vaiParaRevisao(t) ? 'enviar para revisão' : 'concluir esta tarefa')
    case 'aprovar_entrega':
    case 'devolver':
      return so(nomes(pessoas, revisores), 'aprovar ou devolver esta entrega')
    case 'reabrir':
      return so(nomes(pessoas, revisores), 'reabrir esta tarefa')
    case 'aprovar_pedido':
    case 'recusar_pedido':
      return so(direcao, 'aprovar ou recusar este pedido')
    case 'reenviar':
      return so([`quem pediu (${nomeDe(pessoas, t.criadorId)})`], 'enviar o pedido de novo')
  }
}

const PROXIMO_PASSO: Record<Status, Acao> = {
  pendente: 'aprovar_pedido',
  recusada: 'reenviar',
  a_fazer: 'iniciar',
  em_andamento: 'finalizar',
  revisao: 'aprovar_entrega',
  concluido: 'reabrir',
}

/** Para o cartão aberto: o próximo passo que esta pessoa não pode dar, e por quê. */
export function motivosDoCartao(usuario: Pessoa, t: Tarefa, pessoas: Pessoa[]): string[] {
  if (t.arquivada) return []
  const motivo = motivoBloqueio(usuario, t, PROXIMO_PASSO[t.status], pessoas)
  return motivo ? [motivo] : []
}

export function motivoEdicao(usuario: Pessoa, t: Tarefa, pessoas: Pessoa[] = []): string | null {
  if (podeEditar(usuario, t)) return null
  if (t.arquivada) return ARQUIVADA
  if (t.status === 'concluido' && dirige(usuario, t.area)) {
    // "Reabra" só para quem de fato pode reabrir; os outros só sabem que não se edita.
    return acoesPermitidas(usuario, t, pessoas).includes('reabrir')
      ? 'Tarefa concluída não é editada. Reabra para mudar.'
      : 'Tarefa concluída não é editada.'
  }
  return so(direcaoDe(t.area), 'editar')
}

export function motivoRemocao(usuario: Pessoa, t: Tarefa, pessoas: Pessoa[]): string | null {
  if (podeRemover(usuario, t)) return null
  const criador = pessoas.find((p) => p.id === t.criadorId)
  const criadorPode = criador && !ehGestorGeral(criador) && podeRemover(criador, t)
  return so(criadorPode ? [`quem criou (${criador.nome})`] : [], 'arquivar, restaurar ou excluir')
}

/** Status em que a tarefa fica depois da ação. */
export function statusApos(acao: Acao, t: Tarefa): Status {
  switch (acao) {
    case 'iniciar':
    case 'devolver':
    case 'reabrir':
      return 'em_andamento'
    case 'voltar_a_fazer':
    case 'aprovar_pedido':
      return 'a_fazer'
    case 'finalizar':
      return vaiParaRevisao(t) ? 'revisao' : 'concluido'
    case 'aprovar_entrega':
      return 'concluido'
    case 'recusar_pedido':
      return 'recusada'
    case 'reenviar':
      return 'pendente'
  }
}

/** Ação que corresponde a arrastar o cartão para uma coluna, se o usuário puder. */
export function acaoParaColuna(usuario: Pessoa, t: Tarefa, coluna: ColunaId, pessoas: Pessoa[]): Acao | null {
  const acao = acoesPermitidas(usuario, t, pessoas).find((a) => a !== 'recusar_pedido' && statusApos(a, t) === coluna)
  return acao ?? null
}

/** Por que o cartão não pode ir para essa coluna. `null` quando pode (ou já está nela). */
export function motivoColuna(usuario: Pessoa, t: Tarefa, coluna: ColunaId, pessoas: Pessoa[]): string | null {
  const atual: ColunaId = t.status === 'recusada' ? 'pendente' : t.status
  if (t.arquivada) return ARQUIVADA
  if (atual === coluna || acaoParaColuna(usuario, t, coluna, pessoas)) return null

  const bloqueio = (acao: Acao) => motivoBloqueio(usuario, t, acao, pessoas)

  if (coluna === 'pendente') return 'Só pedidos para outra área ficam em Pendentes de aprovação.'
  if (t.status === 'recusada') return 'Pedido recusado. Ele precisa ser enviado de novo antes de andar.'
  if (t.status === 'pendente') {
    return bloqueio('aprovar_pedido') ?? 'Aprove o pedido primeiro. Depois de aprovado, ele vai para A fazer.'
  }
  if (atual === 'a_fazer' && (coluna === 'revisao' || coluna === 'concluido')) {
    return bloqueio('iniciar') ?? 'Comece a tarefa primeiro: leve para Em andamento.'
  }

  switch (coluna) {
    case 'a_fazer':
      if (atual === 'em_andamento') return bloqueio('voltar_a_fazer')
      return atual === 'revisao'
        ? 'Da revisão não dá para voltar direto para A fazer. Devolva para ajustes: ela vai para Em andamento.'
        : 'Tarefa concluída não volta direto para A fazer. Reabra primeiro: ela vai para Em andamento.'
    case 'em_andamento':
      return bloqueio(atual === 'a_fazer' ? 'iniciar' : atual === 'revisao' ? 'devolver' : 'reabrir')
    case 'revisao':
      if (!vaiParaRevisao(t)) return 'Esta tarefa não passa por revisão. Leve direto para Concluído.'
      return atual === 'concluido'
        ? 'Tarefa concluída não volta para revisão. Reabra: ela vai para Em andamento.'
        : bloqueio('finalizar')
    case 'concluido':
      if (atual === 'revisao') return bloqueio('aprovar_entrega')
      if (vaiParaRevisao(t) && !bloqueio('finalizar')) {
        const quem = revisoresDe(t, pessoas).map((id) => nomeDe(pessoas, id)).join(', ')
        return `Antes de concluir, envie para revisão. Quem aprova é ${quem || 'a presidência ou o admin'}.`
      }
      return bloqueio('finalizar')
  }
}

// ---------------------------------------------------------------------------
// Quem cria para quem
// ---------------------------------------------------------------------------

export type Destino =
  | { tipo: 'todos' }
  | { tipo: 'presidente' }
  | { tipo: 'diretores' }
  | { tipo: 'area'; area: Area }
  | { tipo: 'time'; area: Area }
  | { tipo: 'pessoa'; pessoaId: string; area: Area }

export interface OpcaoDestino {
  valor: string
  rotulo: string
  grupo: 'Grupos' | 'Áreas' | 'Pessoas' | 'Pedir para outra área'
  destino: Destino
}

export function opcoesDeDestino(usuario: Pessoa, pessoas: Pessoa[]): OpcaoDestino[] {
  const pessoa = (p: Pessoa, area: Area, rotulo: string): OpcaoDestino => ({
    valor: `pessoa:${p.id}:${area}`,
    rotulo,
    grupo: 'Pessoas',
    destino: { tipo: 'pessoa', pessoaId: p.id, area },
  })

  if (ehGestorGeral(usuario)) {
    const presidentes = pessoas.filter((p) => p.presidente)
    return [
      { valor: 'todos', rotulo: 'Todos', grupo: 'Grupos', destino: { tipo: 'todos' } },
      { valor: 'diretores', rotulo: 'Todos os diretores', grupo: 'Grupos', destino: { tipo: 'diretores' } },
      // Quem também dirige uma área pode mandar só para o próprio time.
      ...usuario.diretorDe
        .filter((area) => timeDaArea(pessoas, area).length > 0)
        .map((area): OpcaoDestino => ({
          valor: `time:${area}`,
          rotulo: `Todo o meu time (${NOME_AREA[area]})`,
          grupo: 'Grupos',
          destino: { tipo: 'time', area },
        })),
      ...(presidentes.length
        ? [
            {
              valor: 'presidente',
              rotulo: `Só a presidência (${presidentes.map((p) => p.nome).join(', ')})`,
              grupo: 'Grupos' as const,
              destino: { tipo: 'presidente' as const },
            },
          ]
        : []),
      ...AREAS.map((area): OpcaoDestino => ({
        valor: `area:${area}`,
        rotulo: `Área ${NOME_AREA[area]}`,
        grupo: 'Áreas',
        destino: { tipo: 'area', area },
      })),
      ...AREAS.flatMap((area) =>
        pessoasDaArea(pessoas, area).map((p) =>
          pessoa(p, area, `${p.id === usuario.id ? 'Para mim' : p.nome} · ${NOME_AREA[area]}`),
        ),
      ),
    ]
  }

  if (!ehDiretor(usuario)) return []

  return [
    ...usuario.diretorDe.flatMap((area) => [
      pessoa(usuario, area, usuario.diretorDe.length > 1 ? `Para mim · ${NOME_AREA[area]}` : 'Para mim'),
      ...timeDaArea(pessoas, area).map((p) => pessoa(p, area, p.nome)),
      ...(timeDaArea(pessoas, area).length > 0
        ? [{ valor: `time:${area}`, rotulo: `Todo o meu time (${NOME_AREA[area]})`, grupo: 'Pessoas' as const, destino: { tipo: 'time' as const, area } }]
        : []),
    ]),
    ...AREAS.filter((area) => !dirige(usuario, area)).map((area): OpcaoDestino => ({
      valor: `area:${area}`,
      rotulo: `Área ${NOME_AREA[area]}`,
      grupo: 'Pedir para outra área',
      destino: { tipo: 'area', area },
    })),
  ]
}

/**
 * `direto`: nasce em A fazer. `pedido`: nasce em Pendentes de aprovação.
 * `escolhe`: a presidente, ao criar para uma área que não é a dela, decide.
 */
export function modoDeCriacao(usuario: Pessoa, destino: Destino): 'direto' | 'pedido' | 'escolhe' {
  const paraArea = destino.tipo === 'area' || destino.tipo === 'pessoa'
  if (!paraArea || dirige(usuario, destino.area)) return 'direto'
  if (destino.tipo === 'pessoa' && destino.pessoaId === usuario.id) return 'direto'
  if (usuario.presidente) return 'escolhe'
  return usuario.admin ? 'direto' : 'pedido'
}

export type CartaoPrevisto = Pick<Tarefa, 'status' | 'area' | 'responsavelId' | 'criadaPara'>

/**
 * Prévia do que `criar_tarefas` vai gerar (um cartão por pessoa), para a tela avisar
 * antes de enviar. Quem cria de verdade é o banco.
 */
export function preverCartoes(
  usuario: Pessoa,
  destino: Destino,
  pessoas: Pessoa[],
  opcoes: { pedirAprovacao?: boolean } = {},
): CartaoPrevisto[] {
  const chave = JSON.stringify(destino)
  if (!opcoesDeDestino(usuario, pessoas).some((o) => JSON.stringify(o.destino) === chave)) {
    throw new Error('Você não pode criar tarefa para esse destino.')
  }
  const modo = modoDeCriacao(usuario, destino)

  if ((destino.tipo === 'area' || destino.tipo === 'pessoa') && (modo === 'pedido' || (modo === 'escolhe' && opcoes.pedirAprovacao))) {
    return [
      {
        status: 'pendente',
        area: destino.area,
        responsavelId: destino.tipo === 'pessoa' ? destino.pessoaId : null,
        criadaPara: destino.tipo,
      },
    ]
  }

  const cartao = (p: Pessoa, area: Area | null, criadaPara: Tarefa['criadaPara']): CartaoPrevisto => ({
    status: 'a_fazer',
    area,
    responsavelId: p.id,
    criadaPara,
  })
  const outros = (lista: Pessoa[]) => lista.filter((p) => p.id !== usuario.id)

  let cartoes: CartaoPrevisto[]
  switch (destino.tipo) {
    case 'pessoa':
      cartoes = pessoas.filter((p) => p.id === destino.pessoaId).map((p) => cartao(p, destino.area, 'pessoa'))
      break
    case 'presidente':
      // Sem área, para nenhuma direção mexer.
      cartoes = pessoas.filter((p) => p.presidente).map((p) => cartao(p, null, 'pessoa'))
      break
    case 'area':
      cartoes = outros(pessoasDaArea(pessoas, destino.area)).map((p) => cartao(p, destino.area, 'area'))
      break
    case 'time':
      cartoes = outros(timeDaArea(pessoas, destino.area)).map((p) => cartao(p, destino.area, 'area'))
      break
    case 'diretores':
      cartoes = outros(pessoas.filter(ehDiretor)).map((p) => cartao(p, areaPrincipal(p), 'grupo'))
      break
    case 'todos':
      cartoes = outros(pessoas.filter((p) => p.presidente || ehDiretor(p) || p.colaboradorDe.length > 0)).map((p) =>
        cartao(p, areaPrincipal(p), 'grupo'),
      )
      break
  }
  if (!cartoes.length) throw new Error('Não há ninguém nesse destino para receber a tarefa.')
  return cartoes
}

// ---------------------------------------------------------------------------
// Filtros
// ---------------------------------------------------------------------------

export type Filtro =
  /** Admin e presidente: por área e por pessoa (null = sem restrição). */
  | { tipo: 'geral'; area: Area | null; pessoaId: string | null }
  | { tipo: 'minha_area' }
  | { tipo: 'minhas' }
  | { tipo: 'meu_time' }
  | { tipo: 'pessoa_do_time'; pessoaId: string }

export function filtroInicial(usuario: Pessoa): Filtro {
  // Admin abre vendo tudo; presidente, na própria área.
  if (usuario.admin) return { tipo: 'geral', area: null, pessoaId: null }
  if (usuario.presidente) return { tipo: 'geral', area: areaPrincipal(usuario), pessoaId: null }
  if (ehDiretor(usuario)) return { tipo: 'minha_area' }
  return { tipo: 'minhas' }
}

function passaNoFiltro(usuario: Pessoa, t: Tarefa, filtro: Filtro, pessoas: Pessoa[]): boolean {
  switch (filtro.tipo) {
    case 'geral': {
      // Na própria área entra também o que é seu sem ser dela (ex.: tarefa da presidência, sem área).
      const naArea =
        !filtro.area ||
        t.area === filtro.area ||
        (t.responsavelId === usuario.id && pertence(usuario, filtro.area))
      return naArea && (!filtro.pessoaId || t.responsavelId === filtro.pessoaId)
    }
    case 'minha_area':
      // Inclui o que o diretor pediu a outras áreas, para ele acompanhar.
      return dirige(usuario, t.area) || t.criadorId === usuario.id || t.responsavelId === usuario.id
    case 'minhas':
      return t.responsavelId === usuario.id
    case 'meu_time':
      return dirige(usuario, t.area) && meuTime(usuario, pessoas).some((p) => p.id === t.responsavelId)
    case 'pessoa_do_time':
      return dirige(usuario, t.area) && t.responsavelId === filtro.pessoaId
  }
}

/** `arquivadas` troca o quadro normal pelo arquivo; o resto do filtro continua valendo. */
export function tarefasDoQuadro(
  usuario: Pessoa,
  tarefas: Tarefa[],
  filtro: Filtro,
  pessoas: Pessoa[],
  { arquivadas = false } = {},
): Tarefa[] {
  return tarefas.filter(
    (t) => Boolean(t.arquivada) === arquivadas && podeVer(usuario, t) && passaNoFiltro(usuario, t, filtro, pessoas),
  )
}

/**
 * Aprovações em que a pessoa é a esperada, independentemente do filtro. Poder aprovar não basta:
 * o admin pode tudo, mas não é cobrado pelo que cabe a outros.
 */
export function esperandoPor(usuario: Pessoa, tarefas: Tarefa[], pessoas: Pessoa[]): Tarefa[] {
  return tarefas.filter((t) => {
    if (t.arquivada) return false
    // A presidência não espera pelo próprio pedido.
    if (t.status === 'pendente') {
      return t.criadorId !== usuario.id && Boolean(usuario.presidente || dirige(usuario, t.area))
    }
    return t.status === 'revisao' && revisoresDe(t, pessoas).includes(usuario.id)
  })
}

/**
 * TAR-07: a pessoa pode avisar o responsável por e-mail? Espelha `aviso_tarefa_conferir` do banco (sem o e-mail da
 * conta e sem o limite de 10 minutos, que só o banco sabe). Devolve o motivo, ou null se pode.
 */
export function motivoSemAviso(usuario: Pessoa, t: Tarefa): string | null {
  if (!podeVer(usuario, t)) return 'Tarefa não encontrada'
  if (!ehGestorGeral(usuario) && !dirige(usuario, t.area)) {
    return 'Só a direção da área, a presidência ou o admin avisam por e-mail'
  }
  if (t.arquivada) return 'Restaure a tarefa antes de avisar'
  if (!STATUS_REPASSAVEIS.includes(t.status)) return 'Só dá para avisar de tarefa a fazer, em andamento ou em revisão'
  if (!t.responsavelId) return 'A tarefa ainda não tem responsável'
  if (t.responsavelId === usuario.id) return 'A tarefa é sua: não há quem avisar'
  return null
}

/**
 * Acesso ao banco do sistema novo (cargos e quadro de tarefas).
 * As tarefas são somente leitura pela API: toda mudança passa por uma função (rpc)
 * que confere o cargo. Ver supabase/SISTEMA_NOVO_BANCO.md.
 */
import { supabase } from '@/lib/supabase'
import { AREAS, type Acao, type Area, type Destino, type Pessoa, type Prioridade, type Tarefa } from '@/lib/permissoesTarefas'
import type { Database } from '@/types/database'

type Tabelas = Database['public']['Tables']
export type Cargo = Tabelas['pessoas_cargos']['Row']
export type TipoDeCargo = Cargo['cargo']
type LinhaTarefa = Tabelas['quadro_tarefas']['Row']
export type Perfil = Pick<Tabelas['profiles']['Row'], 'id' | 'full_name' | 'username'>

export const nomeDoPerfil = (p: Perfil) => p.full_name?.trim() || p.username || 'Sem nome'

export function montarPessoas(perfis: Perfil[], cargos: Cargo[]): Pessoa[] {
  return perfis
    .map((perfil) => {
      const meus = cargos.filter((c) => c.pessoa_id === perfil.id)
      const areasDe = (cargo: TipoDeCargo) => AREAS.filter((a) => meus.some((c) => c.cargo === cargo && c.area_id === a))
      return {
        id: perfil.id,
        nome: nomeDoPerfil(perfil),
        admin: meus.some((c) => c.cargo === 'admin'),
        presidente: meus.some((c) => c.cargo === 'presidente'),
        diretorDe: areasDe('diretor'),
        colaboradorDe: areasDe('colaborador'),
      }
    })
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

export function paraTarefa(linha: LinhaTarefa): Tarefa {
  return {
    id: linha.id,
    titulo: linha.titulo,
    descricao: linha.descricao,
    prazo: linha.prazo,
    prioridade: linha.prioridade,
    status: linha.status,
    area: linha.area_id,
    responsavelId: linha.responsavel_id,
    criadorId: linha.criador_id,
    criadaPara: linha.criada_para,
    motivoRecusa: linha.motivo_recusa ?? undefined,
    comentarioRevisao: linha.comentario_revisao ?? undefined,
    arquivada: linha.arquivada_em !== null,
    repassadaPorId: linha.repassada_por,
    repassadaEm: linha.repassada_em,
  }
}

// ---------------------------------------------------------------------------
// Erros
// ---------------------------------------------------------------------------

export interface ErroDoSupabase {
  code?: string
  message: string
}

/** As funções do banco já respondem em português; o resto é traduzido aqui. */
export function mensagemDoBanco(erro: ErroDoSupabase): string {
  if (/permission denied|row-level security/i.test(erro.message)) return 'Você não tem permissão para fazer isso.'
  if (erro.code === '42501' || erro.code === '22023') return erro.message
  if (erro.code === '23505') return 'Essa pessoa já tem esse cargo.'
  if (erro.code === '23514') return 'Algum campo passou do limite ou está inválido. Confira e tente de novo.'
  if (/fetch|network/i.test(erro.message)) return 'Sem conexão com o servidor. Tente de novo.'
  return 'Não foi possível concluir. Atualize a página e tente de novo.'
}

function conferir<T>({ data, error }: { data: T; error: ErroDoSupabase | null }): NonNullable<T> {
  if (error) {
    console.error('[QUADRO]', error)
    throw new Error(mensagemDoBanco(error))
  }
  return data as NonNullable<T>
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

export async function carregarPessoas(): Promise<{ pessoas: Pessoa[]; cargos: Cargo[] }> {
  const [perfis, cargos] = await Promise.all([
    supabase.from('profiles').select('id, full_name, username'),
    supabase.from('pessoas_cargos').select('*'),
  ])
  const lista = conferir(cargos)
  return { pessoas: montarPessoas(conferir(perfis), lista), cargos: lista }
}

/** O banco já devolve só o que a pessoa pode ver (inclusive as arquivadas). */
export async function carregarTarefas(): Promise<Tarefa[]> {
  const linhas = conferir(await supabase.from('quadro_tarefas').select('*').order('created_at', { ascending: false }))
  return linhas.map(paraTarefa)
}

export type EventoDoHistorico = Tabelas['quadro_tarefas_historico']['Row']

/** Linha do tempo de uma tarefa, do mais antigo para o mais novo. O banco só mostra as tarefas visíveis. */
export async function carregarHistorico(tarefaId: string): Promise<EventoDoHistorico[]> {
  return conferir(
    await supabase.from('quadro_tarefas_historico').select('*').eq('tarefa_id', tarefaId).order('id', { ascending: true }),
  )
}

const ACOES_DO_HISTORICO: Record<string, string> = {
  criar: 'criou a tarefa',
  pedir: 'fez o pedido',
  aprovar_pedido: 'aprovou o pedido',
  recusar_pedido: 'recusou o pedido',
  reenviar: 'enviou o pedido de novo',
  iniciar: 'começou a tarefa',
  voltar_a_fazer: 'voltou a tarefa para A fazer',
  finalizar: 'finalizou a tarefa',
  aprovar_entrega: 'aprovou a entrega',
  devolver: 'devolveu para ajustes',
  reabrir: 'reabriu a tarefa',
  arquivar: 'arquivou a tarefa',
  restaurar: 'restaurou a tarefa',
}

/** Frase da linha do tempo, sem o nome de quem fez (a tela mostra à parte). */
export function frasesDoHistorico(e: EventoDoHistorico, nome: (id: string | null) => string): string {
  const detalhes = (e.detalhes ?? {}) as Record<string, unknown>
  switch (e.acao) {
    case 'repassar':
      return `repassou de ${nome((detalhes.de as string) ?? null)} para ${nome((detalhes.para as string) ?? e.responsavel_id)}`
    case 'avisar_email':
      return `avisou ${nome(e.responsavel_id)} por e-mail`
    case 'editar': {
      const antes = (detalhes.responsavel_id as string | null | undefined) ?? null
      return antes !== e.responsavel_id
        ? `editou a tarefa e trocou o responsável de ${nome(antes)} para ${nome(e.responsavel_id)}`
        : 'editou a tarefa'
    }
    case 'criar':
      return e.responsavel_id ? `criou a tarefa para ${nome(e.responsavel_id)}` : ACOES_DO_HISTORICO.criar
    case 'aprovar_pedido':
      return e.responsavel_id ? `aprovou o pedido; responsável: ${nome(e.responsavel_id)}` : ACOES_DO_HISTORICO.aprovar_pedido
    default:
      return ACOES_DO_HISTORICO[e.acao] ?? e.acao
  }
}

// ---------------------------------------------------------------------------
// Escrita: só pelas funções do banco
// ---------------------------------------------------------------------------

export interface DadosDaTarefa {
  titulo: string
  descricao: string
  prazo: string | null
  prioridade: Prioridade
}

export async function criarTarefas(destino: Destino, dados: DadosDaTarefa, pedirAprovacao: boolean): Promise<Tarefa[]> {
  const linhas = conferir(
    await supabase.rpc('criar_tarefas', {
      p_titulo: dados.titulo,
      p_destino: destino.tipo,
      p_area: 'area' in destino ? destino.area : null,
      p_pessoa: destino.tipo === 'pessoa' ? destino.pessoaId : null,
      p_descricao: dados.descricao,
      p_prazo: dados.prazo,
      p_prioridade: dados.prioridade,
      // Sempre enviado: sem ele o banco cria direto quando é a presidência.
      p_pedir_aprovacao: pedirAprovacao,
    }),
  )
  return linhas.map(paraTarefa)
}

export async function moverTarefa(
  id: string,
  acao: Acao,
  extra: { responsavelId?: string; texto?: string } = {},
): Promise<void> {
  conferir(
    await supabase.rpc('mover_tarefa', {
      p_tarefa: id,
      p_acao: acao,
      p_responsavel: extra.responsavelId || null,
      p_texto: extra.texto?.trim() || null,
    }),
  )
}

export async function editarTarefa(
  id: string,
  campos: DadosDaTarefa & { responsavelId: string | null },
): Promise<void> {
  conferir(
    await supabase.rpc('editar_tarefa', {
      p_tarefa: id,
      p_titulo: campos.titulo,
      p_descricao: campos.descricao,
      p_prazo: campos.prazo,
      p_prioridade: campos.prioridade,
      p_responsavel: campos.responsavelId,
    }),
  )
}

/** Só direção da área, presidência e admin. O banco registra quem repassou, de quem e para quem. */
export async function repassarTarefa(id: string, responsavelId: string, comentario?: string): Promise<void> {
  conferir(
    await supabase.rpc('repassar_tarefa', {
      p_tarefa: id,
      p_responsavel: responsavelId,
      p_comentario: comentario?.trim() || null,
    }),
  )
}

/** TAR-07: o banco diz se pode (cargo, estado da tarefa, e-mail da conta e limite de 10 min) e por quê. */
export type ConsultaAviso = Database['public']['Functions']['pode_avisar_tarefa']['Returns']

export async function consultarAviso(tarefaId: string): Promise<ConsultaAviso> {
  return conferir(await supabase.rpc('pode_avisar_tarefa', { p_tarefa: tarefaId }))
}

/**
 * TAR-07: pede à função send-email para avisar o responsável da tarefa. Só vai o id da tarefa: quem recebe, o e-mail e
 * a permissão são decididos no servidor. Lança Error com a explicação em português quando recusa.
 */
export async function avisarPorEmail(tarefaId: string): Promise<void> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Sessão expirada. Entre de novo.')
  let resp: Response
  try {
    resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ acao: 'aviso_tarefa', tarefa_id: tarefaId }),
    })
  } catch {
    throw new Error('Sem conexão com o servidor. Tente de novo.')
  }
  const dados = await resp.json().catch(() => ({}))
  if (!resp.ok || !dados?.success) throw new Error(dados?.error || 'Não foi possível enviar o aviso por e-mail.')
}

export async function arquivarTarefa(id: string): Promise<void> {
  conferir(await supabase.rpc('arquivar_tarefa', { p_tarefa: id }))
}

export async function restaurarTarefa(id: string): Promise<void> {
  conferir(await supabase.rpc('restaurar_tarefa', { p_tarefa: id }))
}

export async function excluirTarefa(id: string): Promise<void> {
  const { error } = await supabase.rpc('excluir_tarefa', { p_tarefa: id })
  conferir({ data: true, error })
}

// ---------------------------------------------------------------------------
// Cargos (tabela com escrita direta, protegida por RLS)
// ---------------------------------------------------------------------------

export async function darCargo(pessoaId: string, cargo: TipoDeCargo, area: Area | null): Promise<void> {
  const { error } = await supabase.from('pessoas_cargos').insert({ pessoa_id: pessoaId, cargo, area_id: area })
  conferir({ data: true, error })
}

export async function tirarCargo(id: string): Promise<void> {
  // Quando a regra do banco barra um delete, não há erro: só nenhuma linha apagada.
  const apagadas = conferir(await supabase.from('pessoas_cargos').delete().eq('id', id).select('id'))
  if (!apagadas.length) throw new Error('Não foi possível tirar esse cargo. Você pode não ter permissão.')
}

/** `adminDoPainel` é o `profiles.is_admin`: na transição ele também distribui cargos. */
export const podeGerenciarAdmin = (adminDoPainel: boolean, meus: Cargo[]) =>
  adminDoPainel || meus.some((c) => c.cargo === 'admin')

export const podeGerenciarCargos = (adminDoPainel: boolean, meus: Cargo[]) =>
  podeGerenciarAdmin(adminDoPainel, meus) || meus.some((c) => c.cargo === 'presidente')

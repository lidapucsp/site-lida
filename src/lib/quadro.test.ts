import { beforeEach, describe, expect, it, vi } from 'vitest'

// Cliente simulado: nenhum teste chega ao Supabase de verdade.
const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: { rpc, from } }))

import {
  criarTarefas,
  editarTarefa,
  excluirTarefa,
  mensagemDoBanco,
  montarPessoas,
  moverTarefa,
  frasesDoHistorico,
  paraTarefa,
  repassarTarefa,
  podeGerenciarAdmin,
  podeGerenciarCargos,
  tirarCargo,
  type Cargo,
} from './quadro'

const cargo = (pessoa_id: string, tipo: Cargo['cargo'], area_id: Cargo['area_id'] = null): Cargo => ({
  id: `${pessoa_id}-${tipo}-${area_id}`,
  pessoa_id,
  cargo: tipo,
  area_id,
  created_at: '',
})

const dados = { titulo: 'Ata', descricao: '', prazo: null, prioridade: 'media' as const }

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: [], error: null })
  from.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('leitura', () => {
  it('junta perfis e cargos; sem cargo é membro', () => {
    const pessoas = montarPessoas(
      [
        { id: 'b', full_name: 'Bruna', username: 'bruna' },
        { id: 'a', full_name: '  ', username: 'ana' },
      ],
      [cargo('b', 'presidente'), cargo('b', 'diretor', 'parcerias'), cargo('b', 'diretor', 'marketing')],
    )
    expect(pessoas).toEqual([
      { id: 'a', nome: 'ana', admin: false, presidente: false, diretorDe: [], colaboradorDe: [] },
      { id: 'b', nome: 'Bruna', admin: false, presidente: true, diretorDe: ['marketing', 'parcerias'], colaboradorDe: [] },
    ])
  })

  it('tarefa arquivada é a que tem data de arquivamento, e a área pode ser vazia', () => {
    const linha = {
      id: 't', titulo: 'x', descricao: '', prazo: null, prioridade: 'media' as const, status: 'a_fazer' as const,
      area_id: null, responsavel_id: 'p', criador_id: null, criada_para: 'pessoa' as const, lote_id: 'l',
      motivo_recusa: null, comentario_revisao: null, concluida_em: null, arquivada_em: null, arquivada_por: null,
      repassada_por: null, repassada_em: null, created_at: '', updated_at: '',
    }
    expect(paraTarefa(linha)).toMatchObject({ area: null, arquivada: false, criadorId: null })
    expect(paraTarefa({ ...linha, arquivada_em: '2026-12-16' }).arquivada).toBe(true)
  })
})

describe('repasse e histórico (TAR-04)', () => {
  it('repassar chama a função do banco e manda recado vazio como nulo', async () => {
    await repassarTarefa('t', 'p', '  ')
    expect(rpc).toHaveBeenCalledWith('repassar_tarefa', { p_tarefa: 't', p_responsavel: 'p', p_comentario: null })
    await repassarTarefa('t', 'p', ' Boa sorte ')
    expect(rpc).toHaveBeenLastCalledWith('repassar_tarefa', { p_tarefa: 't', p_responsavel: 'p', p_comentario: 'Boa sorte' })
  })

  it('a negação do banco chega em português', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'Essa pessoa não é da área da tarefa' } })
    await expect(repassarTarefa('t', 'p')).rejects.toThrow('Essa pessoa não é da área da tarefa')
  })

  const nome = (id: string | null) => (id ? `Pessoa ${id}` : 'ninguém')
  const evento = (extra: object) =>
    ({ id: 1, tarefa_id: 't', autor_id: 'a', acao: 'editar', status_anterior: null, status_novo: 'a_fazer',
       responsavel_id: 'b', comentario: null, detalhes: null, created_at: '', ...extra }) as Parameters<typeof frasesDoHistorico>[0]

  it('a linha do tempo diz de quem para quem', () => {
    expect(frasesDoHistorico(evento({ acao: 'repassar', detalhes: { de: 'x', para: 'y' } }), nome)).toBe(
      'repassou de Pessoa x para Pessoa y',
    )
  })

  it('editar só fala de responsável quando ele mudou', () => {
    expect(frasesDoHistorico(evento({ detalhes: { responsavel_id: 'b' } }), nome)).toBe('editou a tarefa')
    expect(frasesDoHistorico(evento({ detalhes: { responsavel_id: 'z' } }), nome)).toContain('de Pessoa z para Pessoa b')
  })

  it('ação desconhecida aparece como está, sem quebrar', () => {
    expect(frasesDoHistorico(evento({ acao: 'nova_coisa' }), nome)).toBe('nova_coisa')
  })
})

describe('escrita pelas funções do banco', () => {
  it('criar envia sempre p_pedir_aprovacao e limpa área e pessoa que não se aplicam', async () => {
    await criarTarefas({ tipo: 'todos' }, dados, false)
    expect(rpc).toHaveBeenCalledWith('criar_tarefas', {
      p_titulo: 'Ata', p_destino: 'todos', p_area: null, p_pessoa: null,
      p_descricao: '', p_prazo: null, p_prioridade: 'media', p_pedir_aprovacao: false,
    })
  })

  it('mover manda vazio como nulo', async () => {
    await moverTarefa('t', 'devolver', { responsavelId: '', texto: '  ' })
    expect(rpc).toHaveBeenCalledWith('mover_tarefa', { p_tarefa: 't', p_acao: 'devolver', p_responsavel: null, p_texto: null })
  })

  it('editar e excluir chamam as funções certas', async () => {
    await editarTarefa('t', { ...dados, responsavelId: 'p' })
    await excluirTarefa('t')
    expect(rpc.mock.calls.map(([nome]) => nome)).toEqual(['editar_tarefa', 'excluir_tarefa'])
    expect(from).not.toHaveBeenCalled()
  })

  it('repassa a recusa do banco como erro em português', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'Você não pode criar tarefas' } })
    await expect(criarTarefas({ tipo: 'todos' }, dados, false)).rejects.toThrow('Você não pode criar tarefas')
  })

  it('traduz o que o banco responde em inglês', () => {
    expect(mensagemDoBanco({ code: '42501', message: 'permission denied for table x' })).toBe('Você não tem permissão para fazer isso.')
    expect(mensagemDoBanco({ code: '23505', message: 'duplicate key' })).toBe('Essa pessoa já tem esse cargo.')
    expect(mensagemDoBanco({ code: '23514', message: 'violates check' })).toMatch(/limite/)
    expect(mensagemDoBanco({ message: 'TypeError: Failed to fetch' })).toMatch(/conexão/)
    expect(mensagemDoBanco({ code: 'XX000', message: 'boom' })).not.toContain('boom')
  })
})

describe('cargos', () => {
  it('apagar zero linhas (regra do banco barrou) vira erro', async () => {
    from.mockReturnValue({ delete: () => ({ eq: () => ({ select: async () => ({ data: [], error: null }) }) }) })
    await expect(tirarCargo('c')).rejects.toThrow(/permissão/)
  })

  it('admin do painel e admin mexem em tudo; presidência, menos no de admin', () => {
    expect(podeGerenciarAdmin(true, [])).toBe(true)
    expect(podeGerenciarCargos(false, [cargo('p', 'presidente')])).toBe(true)
    expect(podeGerenciarAdmin(false, [cargo('p', 'presidente')])).toBe(false)
    expect(podeGerenciarCargos(false, [cargo('p', 'diretor', 'marketing')])).toBe(false)
  })
})

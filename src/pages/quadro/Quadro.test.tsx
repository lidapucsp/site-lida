import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Cliente simulado: tabelas em memória e rpc espionado.
const { banco, rpc } = vi.hoisted(() => ({ banco: {} as Record<string, object[]>, rpc: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc,
    from: (tabela: string) => ({
      select: () => {
        const resposta = Promise.resolve({ data: banco[tabela] ?? [], error: null })
        return Object.assign(resposta, { order: () => resposta, eq: () => ({ order: () => resposta }) })
      },
    }),
  },
}))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'eu' }, profile: { is_admin: false } }) }))

import Quadro from './Quadro'

const abrir = () =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Quadro />
    </MemoryRouter>,
  )

const linha = (extra: object) => ({
  id: 't1', titulo: 'Montar bibliografia', descricao: '', prazo: null, prioridade: 'media', status: 'a_fazer',
  area_id: 'academico', responsavel_id: 'eu', criador_id: 'outra', criada_para: 'pessoa',
  motivo_recusa: null, comentario_revisao: null, arquivada_em: null, ...extra,
})

beforeEach(() => {
  banco.profiles = [
    { id: 'eu', full_name: 'Ana Teste', username: 'ana' },
    { id: 'outra', full_name: 'Bia Teste', username: 'bia' },
  ]
  banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'colaborador', area_id: 'academico' }]
  banco.quadro_tarefas = [linha({}), linha({ id: 't2', titulo: 'Já arquivada', arquivada_em: '2026-12-01' })]
  rpc.mockReset().mockResolvedValue({ data: {}, error: null })
})
afterEach(cleanup)

describe('tela do quadro', () => {
  it('membro sem cargo não vê o quadro', async () => {
    banco.pessoas_cargos = []
    abrir()
    expect(await screen.findByText('Sem acesso ao quadro')).toBeInTheDocument()
    expect(screen.queryByText('Montar bibliografia')).not.toBeInTheDocument()
  })

  it('colaborador vê as suas, sem criar e sem as arquivadas', async () => {
    abrir()
    expect(await screen.findByText('Montar bibliografia')).toBeInTheDocument()
    expect(screen.queryByText('Já arquivada')).not.toBeInTheDocument()
    expect(screen.queryByText('Nova tarefa')).not.toBeInTheDocument()
    expect(screen.queryByText('Pessoas e cargos')).not.toBeInTheDocument()
  })

  it('o botão do cartão grava pela função do banco', async () => {
    abrir()
    fireEvent.click(await screen.findByText('Montar bibliografia'))
    fireEvent.click(await screen.findByRole('button', { name: 'Começar' }))
    await vi.waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('mover_tarefa', {
        p_tarefa: 't1', p_acao: 'iniciar', p_responsavel: null, p_texto: null,
      }),
    )
  })

  it('colaborador não vê "Repassar"; vê o histórico da própria tarefa', async () => {
    banco.quadro_tarefas_historico = [
      { id: 1, tarefa_id: 't1', autor_id: 'outra', acao: 'criar', status_novo: 'a_fazer', responsavel_id: 'eu', comentario: null, detalhes: null, created_at: '2026-12-20T12:00:00Z' },
    ]
    abrir()
    fireEvent.click(await screen.findByText('Montar bibliografia'))
    expect(await screen.findByText('criou a tarefa para Ana Teste')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Repassar/ })).not.toBeInTheDocument()
  })

  it('direção da área vê "Repassar" no cartão do time e o cartão mostra quem criou e o prazo', async () => {
    banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'diretor', area_id: 'academico' }]
    banco.profiles.push({ id: 'col', full_name: 'Caio Time', username: 'caio' })
    banco.pessoas_cargos.push({ id: 'c2', pessoa_id: 'col', cargo: 'colaborador', area_id: 'academico' })
    banco.quadro_tarefas = [linha({ responsavel_id: 'col', criador_id: 'eu', prazo: '2000-01-01', repassada_por: 'eu' })]
    banco.quadro_tarefas_historico = []
    abrir()
    expect(await screen.findByText('Venceu 01/01')).toBeInTheDocument()
    expect(screen.getByText('Repassada por Ana Teste')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Montar bibliografia'))
    expect(await screen.findByRole('button', { name: /Repassar/ })).toBeInTheDocument()
  })
})

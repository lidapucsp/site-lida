import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Cliente simulado: tabelas em memória e rpc espionado.
const { banco, rpc, getSession } = vi.hoisted(() => ({ banco: {} as Record<string, object[]>, rpc: vi.fn(), getSession: vi.fn() }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc,
    auth: { getSession },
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

const abrir = (url = '/') =>
  render(
    <MemoryRouter initialEntries={[url]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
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

  describe('aviso por e-mail (TAR-07)', () => {
    const diretor = () => {
      banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'diretor', area_id: 'academico' }]
      banco.profiles.push({ id: 'col', full_name: 'Caio Time', username: 'caio' })
      banco.pessoas_cargos.push({ id: 'c2', pessoa_id: 'col', cargo: 'colaborador', area_id: 'academico' })
      banco.quadro_tarefas = [linha({ responsavel_id: 'col', criador_id: 'eu' })]
      banco.quadro_tarefas_historico = []
    }
    const consulta = (resposta: object) =>
      rpc.mockImplementation(async (nome: string) => ({ data: nome === 'pode_avisar_tarefa' ? resposta : {}, error: null }))

    it('colaborador não vê o botão', async () => {
      abrir()
      fireEvent.click(await screen.findByText('Montar bibliografia'))
      await screen.findByRole('button', { name: 'Começar' })
      expect(screen.queryByRole('button', { name: /Avisar por e-mail/ })).not.toBeInTheDocument()
    })

    it('direção avisa: o corpo leva só a ação e o id da tarefa, nunca destinatário', async () => {
      diretor()
      consulta({ pode: true })
      getSession.mockResolvedValue({ data: { session: { access_token: 'tok' } } })
      const fetchSim = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) })
      vi.stubGlobal('fetch', fetchSim)
      abrir()
      fireEvent.click(await screen.findByText('Montar bibliografia'))
      const botao = await screen.findByRole('button', { name: /Avisar por e-mail/ })
      await vi.waitFor(() => expect(botao).toBeEnabled())
      fireEvent.click(botao)
      await vi.waitFor(() => expect(fetchSim).toHaveBeenCalledTimes(1))
      expect(JSON.parse(fetchSim.mock.calls[0][1].body)).toEqual({ acao: 'aviso_tarefa', tarefa_id: 't1' })
      expect(fetchSim.mock.calls[0][0]).toContain('/functions/v1/send-email')
      vi.unstubAllGlobals()
    })

    it('fica desabilitado, com a explicação do banco, quando não dá para avisar (e-mail ou limite de 10 min)', async () => {
      diretor()
      consulta({ pode: false, codigo: 'limite', motivo: 'Esta pessoa já foi avisada desta tarefa há pouco. Tente de novo em 7 min' })
      abrir()
      fireEvent.click(await screen.findByText('Montar bibliografia'))
      const botao = await screen.findByRole('button', { name: /Avisar por e-mail/ })
      expect(await screen.findByText(/Tente de novo em 7 min/)).toBeInTheDocument()
      expect(botao).toBeDisabled()
    })

    it('"Repassar" traz a opção de avisar marcada', async () => {
      diretor()
      consulta({ pode: true })
      abrir()
      fireEvent.click(await screen.findByText('Montar bibliografia'))
      fireEvent.click(await screen.findByRole('button', { name: /Repassar/ }))
      expect(await screen.findByRole('checkbox', { name: /Avisar a pessoa por e-mail/ })).toBeChecked()
    })

    it('o link do e-mail (?tarefa=) abre o cartão', async () => {
      abrir('/quadro?tarefa=t1')
      expect(await screen.findByRole('dialog')).toBeInTheDocument()
      expect(screen.getAllByText('Montar bibliografia').length).toBeGreaterThan(0)
    })
  })
})

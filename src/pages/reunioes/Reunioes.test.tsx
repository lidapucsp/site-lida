import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { banco } = vi.hoisted(() => ({ banco: {} as Record<string, object[]> }))
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (tabela: string) => ({
      select: () => {
        const resposta = Promise.resolve({ data: banco[tabela] ?? [], error: null })
        return Object.assign(resposta, { order: () => resposta, eq: () => resposta })
      },
    }),
  },
}))
const auth = vi.hoisted(() => ({ is_admin: false }))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'eu' }, profile: { is_admin: auth.is_admin } }) }))

import ReunioesInternas from './ReunioesInternas'

const abrir = () =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ReunioesInternas />
    </MemoryRouter>,
  )

const reuniao = (extra: object) => ({
  id: 'r1', data: '2026-12-10', titulo: 'Reunião de dezembro', participantes: '', pauta: '', ata: 'Falamos do evento', transcricao: '',
  encaminhamentos: '', encaminhamentos_lista: [], participantes_ids: [], anexos: [], restrita: false, arquivada_em: null, criado_por: null, created_at: '2026-12-10T10:00:00Z', updated_at: '', ...extra,
})

beforeEach(() => {
  auth.is_admin = false
  banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'colaborador', area_id: 'academico' }]
  banco.reunioes_internas = [reuniao({}), reuniao({ id: 'r2', titulo: 'Outra', data: '2026-11-01', ata: 'orçamento' })]
})
afterEach(cleanup)

describe('tela de reuniões internas', () => {
  it('quem não tem cargo não vê nada', async () => {
    banco.pessoas_cargos = []
    abrir()
    expect(await screen.findByText('Sem acesso às reuniões')).toBeInTheDocument()
    expect(screen.queryByText('Reunião de dezembro')).not.toBeInTheDocument()
  })

  it('colaborador lê e busca, mas não cria', async () => {
    abrir()
    expect(await screen.findByText('Reunião de dezembro')).toBeInTheDocument()
    expect(screen.queryByText('Nova reunião')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar reuniões'), { target: { value: 'orcamento' } })
    expect(screen.queryByText('Reunião de dezembro')).not.toBeInTheDocument()
    expect(screen.getByText('Outra')).toBeInTheDocument()
  })

  it('diretor vê o botão de nova reunião e a marca de restrita', async () => {
    banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'diretor', area_id: 'marketing' }]
    banco.reunioes_internas = [reuniao({ restrita: true })]
    abrir()
    expect(await screen.findByText('Nova reunião')).toBeInTheDocument()
    expect(screen.getByText('Diretoria')).toBeInTheDocument()
  })
})

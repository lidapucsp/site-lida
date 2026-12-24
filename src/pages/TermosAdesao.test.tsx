import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { banco, rpc } = vi.hoisted(() => ({ banco: {} as Record<string, object[]>, rpc: vi.fn() }))
vi.mock('@/lib/supabase', () => {
  const consulta = (tabela: string) => {
    const r: Record<string, unknown> & Promise<{ data: object[]; error: null }> = Promise.resolve({ data: banco[tabela] ?? [], error: null }) as never
    for (const m of ['eq', 'order', 'select']) r[m] = () => r
    return r
  }
  return { supabase: { rpc, from: (t: string) => ({ select: () => consulta(t) }) } }
})
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'eu' }, profile: { is_admin: false } }) }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import TermosAdesao from './TermosAdesao'

const base = { processo_id: 'p1', turma_codigo: '2026.2', turma_titulo: 'Turma 2026.2', periodo: '2026.2', dispensa_motivo: null, entregue_em: null, atualizado_por: null, atualizado_em: null }
const abrir = () =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <TermosAdesao />
    </MemoryRouter>,
  )

beforeEach(() => {
  banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'colaborador', area_id: 'administrativo' }]
  rpc.mockReset().mockImplementation((nome: string) =>
    Promise.resolve({
      error: null,
      data:
        nome === 'termos_lista'
          ? [
              { ...base, aprovado_id: 'a1', nome: 'Ana Teste', estado: 'entregue', link_termo: 'https://drive.google.com/x', entregue_em: '2026-12-20' },
              { ...base, aprovado_id: 'a2', nome: 'Bia Teste', estado: 'pendente', link_termo: null },
              { ...base, aprovado_id: 'a3', nome: 'Caio Teste', estado: 'dispensado', link_termo: null, dispensa_motivo: 'veterano' },
            ]
          : null,
    }),
  )
})
afterEach(cleanup)

describe('tela de termos', () => {
  it('mostra contadores, aviso de dados pessoais e a lista', async () => {
    abrir()
    expect(await screen.findByText('Ana Teste')).toBeInTheDocument()
    expect(screen.getByText(/dados pessoais e assinatura/)).toBeInTheDocument()
    expect(screen.getByText(/Qualquer pessoa com o link/)).toBeInTheDocument()
    expect(screen.getByText('Entregue em 20/12/2026')).toBeInTheDocument()
    expect(screen.getByText(/Motivo: veterano/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pendentes (1)' })).toBeInTheDocument()
  })

  it('filtra por estado e por nome', async () => {
    abrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Pendentes (1)' }))
    expect(screen.queryByText('Ana Teste')).not.toBeInTheDocument()
    expect(screen.getByText('Bia Teste')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Todos (3)' }))
    fireEvent.change(screen.getByLabelText('Buscar por nome'), { target: { value: 'CAIO' } })
    expect(screen.queryByText('Bia Teste')).not.toBeInTheDocument()
    expect(screen.getByText('Caio Teste')).toBeInTheDocument()
  })

  it('marcar entregue: recusa link que não é https e grava o válido', async () => {
    abrir()
    fireEvent.click(await screen.findByLabelText('Marcar entregue: Bia Teste'))
    const campo = screen.getByPlaceholderText('https://drive.google.com/...')
    fireEvent.change(campo, { target: { value: 'http://drive.google.com/x' } })
    fireEvent.click(screen.getByText('Salvar'))
    expect(await screen.findByText(/comece com https/)).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalledWith('termo_registrar', expect.anything())
    fireEvent.change(campo, { target: { value: 'https://drive.google.com/ok' } })
    fireEvent.click(screen.getByText('Salvar'))
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith('termo_registrar', { p_aprovado: 'a2', p_estado: 'entregue', p_link: 'https://drive.google.com/ok', p_motivo: null }),
    )
  })

  it('dispensar exige motivo', async () => {
    abrir()
    fireEvent.click(await screen.findByLabelText('Dispensar: Bia Teste'))
    fireEvent.click(screen.getByText('Salvar'))
    expect(await screen.findByText(/Explique o motivo/)).toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText(/veterano/), { target: { value: 'Bolsista' } })
    fireEvent.click(screen.getByText('Salvar'))
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('termo_registrar', { p_aprovado: 'a2', p_estado: 'dispensado', p_link: null, p_motivo: 'Bolsista' }))
  })

  it('copia só os nomes dos pendentes', async () => {
    const escrever = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText: escrever } })
    abrir()
    fireEvent.click(await screen.findByText('Copiar pendentes'))
    await waitFor(() => expect(escrever).toHaveBeenCalled())
    const texto = escrever.mock.calls[0][0] as string
    expect(texto).toMatch(/faltam 1 de 2/)
    expect(texto).toContain('- Bia Teste')
    expect(texto).not.toMatch(/Ana Teste|https/)
  })

  it('quem não é do Administrativo não vê nada e nem consulta o banco', async () => {
    banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'diretor', area_id: 'academico' }]
    abrir()
    expect(await screen.findByText('Acesso restrito')).toBeInTheDocument()
    expect(rpc).not.toHaveBeenCalled()
    expect(screen.queryByText('Ana Teste')).not.toBeInTheDocument()
  })
})

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('@/lib/supabase', () => ({ supabase: { rpc } }))

import { FormularioReuniao } from './FormularioReuniao'

afterEach(cleanup)
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })

describe('formulário de reunião (REU-02)', () => {
  it('digitar "gil" filtra, clicar adiciona como chip removível', async () => {
    rpc.mockResolvedValue({ data: [{ id: '1', nome: 'Gilberto Souza' }, { id: '2', nome: 'Ana Gil' }, { id: '3', nome: 'Bia Lima' }], error: null })
    render(<FormularioReuniao onFechar={() => {}} onSalvo={() => {}} />)
    const campo = screen.getByLabelText('Buscar pessoa cadastrada')
    await vi.waitFor(() => expect(rpc).toHaveBeenCalledWith('pessoas_para_reunioes'))
    await new Promise((r) => setTimeout(r, 0))
    fireEvent.change(campo, { target: { value: 'gil' } })
    expect(await screen.findByText('Gilberto Souza')).toBeInTheDocument()
    expect(screen.getByText('Ana Gil')).toBeInTheDocument()
    expect(screen.queryByText('Bia Lima')).not.toBeInTheDocument()
    fireEvent.mouseDown(screen.getByText('Gilberto Souza'))
    expect(screen.getByLabelText('Tirar Gilberto Souza')).toBeInTheDocument()
    fireEvent.change(campo, { target: { value: 'gil' } })
    expect(screen.queryByText('Gilberto Souza', { selector: 'button' })).not.toBeInTheDocument() // já escolhido sai da lista
    fireEvent.click(screen.getByLabelText('Tirar Gilberto Souza'))
    expect(screen.queryByLabelText('Tirar Gilberto Souza')).not.toBeInTheDocument()
  })

  it('Adicionar cria uma linha de encaminhamento que pode ser removida', () => {
    rpc.mockResolvedValue({ data: [], error: null })
    render(<FormularioReuniao onFechar={() => {}} onSalvo={() => {}} />)
    fireEvent.click(screen.getAllByText('Adicionar')[0])
    expect(screen.getByLabelText('O que faz')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Remover encaminhamento'))
    expect(screen.queryByLabelText('O que faz')).not.toBeInTheDocument()
  })
})

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { verificar } = vi.hoisted(() => ({ verificar: vi.fn() }))
vi.mock('@/hooks/useCertificados', () => ({ verificarCertificado: verificar }))
vi.mock('@/components/layout/Layout', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }))

import VerificarCertificado from './VerificarCertificado'

const abrir = (codigo: string) =>
  render(
    <MemoryRouter initialEntries={[`/verificar/${codigo}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/verificar/:codigo" element={<VerificarCertificado />} />
      </Routes>
    </MemoryRouter>,
  )
afterEach(cleanup)

describe('verificar certificado', () => {
  it('código válido: mostra o mínimo e "Autêntico"', async () => {
    verificar.mockResolvedValue({ nome: 'Ana Teste', atividade: 'Aula 1', data_atividade: '2026-08-01', horas: 2 })
    abrir('abcd2345')
    expect(await screen.findByText('Autêntico')).toBeInTheDocument()
    expect(screen.getByText(/1 de agosto de 2026/)).toBeInTheDocument()
    expect(verificar).toHaveBeenCalledWith('abcd2345')
  })
  it('código inexistente: avisa sem revelar nada', async () => {
    verificar.mockResolvedValue(null)
    abrir('ZZZZZZZZ')
    expect(await screen.findByText(/Nenhum certificado encontrado/)).toBeInTheDocument()
    expect(screen.queryByText('Autêntico')).not.toBeInTheDocument()
  })
})

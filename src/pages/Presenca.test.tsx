import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Cliente simulado: respostas em memória; espiona o que o site grava.
const { banco, rpc, gravacoes } = vi.hoisted(() => ({
  banco: {} as Record<string, object[]>,
  rpc: vi.fn(),
  gravacoes: [] as { tabela: string; op: string; dados?: object }[],
}))
vi.mock('@/lib/supabase', () => {
  const consulta = (tabela: string) => {
    const resposta: Record<string, unknown> & Promise<{ data: object[]; error: null }> = Promise.resolve({
      data: banco[tabela] ?? [],
      error: null,
    }) as never
    for (const m of ['eq', 'gte', 'lte', 'order', 'select', 'limit']) resposta[m] = () => resposta
    return resposta
  }
  return {
    supabase: {
      rpc,
      from: (tabela: string) => ({
        select: () => consulta(tabela),
        insert: (dados: object) => {
          gravacoes.push({ tabela, op: 'insert', dados })
          return Promise.resolve({ error: null })
        },
        update: (dados: object) => {
          gravacoes.push({ tabela, op: 'update', dados })
          return consulta('nada')
        },
        delete: () => {
          gravacoes.push({ tabela, op: 'delete' })
          return consulta('nada')
        },
        upsert: () => {
          gravacoes.push({ tabela, op: 'upsert' })
          return Promise.resolve({ error: null })
        },
      }),
    },
  }
})
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'eu' }, profile: { is_admin: false } }) }))

import Presenca from './Presenca'

const abrir = () =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Presenca />
    </MemoryRouter>,
  )

beforeEach(() => {
  gravacoes.length = 0
  banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'colaborador', area_id: 'administrativo' }]
  banco.calendario = [
    { id: 'e1', titulo: 'Aula 1', data: '2026-08-01', tipo: 'Reunião', categoria: 'aula', ativo: true },
    { id: 'e2', titulo: 'Show', data: '2026-08-02', tipo: 'Evento', categoria: 'evento', ativo: true },
  ]
  banco.presencas = [{ aprovado_id: 'a1', calendario_id: 'e1' }]
  rpc.mockReset().mockImplementation((nome: string) =>
    Promise.resolve({
      error: null,
      data:
        nome === 'presenca_turmas'
          ? [{ id: 't1', titulo: 'Turma 2026.2', periodo: '2026.2', total: 2 }]
          : [
              { aprovado_id: 'a1', nome: 'Ana Teste', ordem: 1, termo_assinado: false, link_termo: 'https://drive.google.com/x' },
              { aprovado_id: 'a2', nome: 'Bia Teste', ordem: 2, termo_assinado: false, link_termo: null },
              { aprovado_id: 'a3', nome: 'Caio Teste', ordem: 3, termo_assinado: false, link_termo: null, termo_dispensado: true },
            ],
    }),
  )
})
afterEach(cleanup)

describe('tela de presença', () => {
  it('abre, mostra a tabela e só as aulas e oficinas', async () => {
    abrir()
    expect(await screen.findByText('Ana Teste')).toBeInTheDocument()
    expect(screen.getByText('Bia Teste')).toBeInTheDocument()
    expect(screen.getByTitle('Aula 1')).toBeInTheDocument()
    expect(screen.queryByTitle('Show')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Ana Teste, Aula 1 01/08')).toBeChecked()
    expect(screen.getByLabelText('Bia Teste, Aula 1 01/08')).not.toBeChecked()
  })

  it('marca e desmarca na hora', async () => {
    abrir()
    fireEvent.click(await screen.findByLabelText('Bia Teste, Aula 1 01/08'))
    await waitFor(() => expect(gravacoes).toContainEqual({ tabela: 'presencas', op: 'insert', dados: { aprovado_id: 'a2', calendario_id: 'e1' } }))
    fireEvent.click(screen.getByLabelText('Ana Teste, Aula 1 01/08'))
    await waitFor(() => expect(gravacoes).toContainEqual({ tabela: 'presencas', op: 'delete' }))
  })

  it('termo: usa update e depois insert, nunca upsert', async () => {
    abrir()
    fireEvent.click(await screen.findByLabelText('Termo assinado: Ana Teste'))
    await waitFor(() => expect(gravacoes.map((g) => g.op)).toEqual(['update', 'insert']))
    expect(gravacoes.some((g) => g.op === 'upsert')).toBe(false)
  })

  it('busca por nome sem acento nem caixa', async () => {
    abrir()
    fireEvent.change(await screen.findByLabelText('Buscar por nome'), { target: { value: 'BIA' } })
    expect(screen.queryByText('Ana Teste')).not.toBeInTheDocument()
    expect(screen.getByText('Bia Teste')).toBeInTheDocument()
  })

  it('cargo que só vê: caixas desligadas', async () => {
    banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'colaborador', area_id: 'marketing' }]
    abrir()
    expect(await screen.findByLabelText('Bia Teste, Aula 1 01/08')).toBeDisabled()
  })

  it('sem cargo não vê nada', async () => {
    banco.pessoas_cargos = []
    abrir()
    expect(await screen.findByText('Acesso restrito')).toBeInTheDocument()
    expect(screen.queryByText('Ana Teste')).not.toBeInTheDocument()
  })

  it('tom: explica que presença não é obrigatória e não usa vermelho nem alerta', async () => {
    const { container } = abrir()
    expect(await screen.findByText(/não é obrigatória em todos os encontros/)).toBeInTheDocument()
    expect(container.innerHTML).not.toMatch(/red-|text-destructive|abaixo de/)
  })

  it('link do termo: recusa o que não é http(s) e grava o válido', async () => {
    abrir()
    await screen.findByText('Ana Teste')
    fireEvent.click(screen.getByLabelText('Link do termo de Bia Teste'))
    fireEvent.change(await screen.findByPlaceholderText('https://drive.google.com/...'), { target: { value: 'javascript:alert(1)' } })
    fireEvent.click(screen.getByText('Salvar'))
    expect(await screen.findByText(/comece com https/)).toBeInTheDocument()
    expect(gravacoes.filter((g) => g.tabela === 'presenca_termos')).toHaveLength(0)
    fireEvent.change(screen.getByPlaceholderText('https://drive.google.com/...'), { target: { value: 'https://drive.google.com/ok' } })
    fireEvent.click(screen.getByText('Salvar'))
    await waitFor(() => expect(gravacoes).toContainEqual({ tabela: 'presenca_termos', op: 'update', dados: { link_termo: 'https://drive.google.com/ok' } }))
  })

  it('DOC-01a: dispensado aparece travado, com legenda, e sem editar link', async () => {
    abrir()
    expect(await screen.findByLabelText('Termo assinado: Caio Teste')).toBeDisabled()
    expect(screen.getByText('Dispensado: veja em Termos de adesão')).toBeInTheDocument()
    expect(screen.queryByLabelText('Link do termo de Caio Teste')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Termo assinado: Bia Teste')).not.toBeDisabled()
  })

  it('DOC-01a: quem não é do Administrativo não vê a coluna do termo, nem o link', async () => {
    banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'colaborador', area_id: 'academico' }]
    abrir()
    expect(await screen.findByText('Ana Teste')).toBeInTheDocument()
    expect(screen.queryByText('Termo')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Abrir o termo de Ana Teste')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Termo assinado: Ana Teste')).not.toBeInTheDocument()
  })
})

describe('certificados (AUTO-02)', () => {
  it('quem marca presença vê os botões; só habilitados para quem esteve presente', async () => {
    abrir()
    expect(await screen.findByLabelText('Certificado de Ana Teste')).toBeEnabled()
    expect(screen.getByLabelText('Certificado de Bia Teste')).toBeDisabled()
    expect(screen.getByLabelText('Certificados de Aula 1 01/08')).toBeEnabled()
  })

  it('cargo que só vê não tem botão de certificado', async () => {
    banco.pessoas_cargos = [{ id: 'c1', pessoa_id: 'eu', cargo: 'colaborador', area_id: 'marketing' }]
    abrir()
    await screen.findByText('Ana Teste')
    expect(screen.queryByLabelText('Certificado de Ana Teste')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Certificados de Aula 1 01/08')).not.toBeInTheDocument()
  })

  it('quem já recebeu vem desmarcado e reemitir pede confirmação', async () => {
    banco.certificados = [{ aprovado_id: 'a1', calendario_id: 'e1', horas: 2, texto: 'Texto {nome}' }]
    abrir()
    fireEvent.click(await screen.findByLabelText('Certificados de Aula 1 01/08'))
    const caixa = await screen.findByRole('checkbox', { name: /Ana Teste/ })
    await waitFor(() => expect(screen.getByText(/já emitido/)).toBeInTheDocument())
    expect(caixa).not.toBeChecked()
    fireEvent.click(caixa)
    fireEvent.click(screen.getByRole('button', { name: /Gerar certificado/ }))
    expect(await screen.findByText(/já recebeu 1 certificado/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Emitir outro com novo código/ })).toBeInTheDocument()
    delete banco.certificados
  })

  it('abre a janela com a pessoa e a atividade escolhidas', async () => {
    abrir()
    fireEvent.click(await screen.findByLabelText('Certificado de Ana Teste'))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(await screen.findByLabelText('Horas')).toHaveValue('2')
    expect(screen.getByRole('button', { name: /Gerar certificado/ })).toBeInTheDocument()
  })
})

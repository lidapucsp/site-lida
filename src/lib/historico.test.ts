import { describe, expect, it } from 'vitest'
import {
  ID_GERAL,
  casa,
  filtrarPastas,
  montarPastas,
  normalizar,
  rotuloContagem,
  textoPastaVazia,
  type EntradaPastas,
  type ItemHistorico,
  type PerfilBasico,
} from './historico'
import type { Turma } from './turmas'

const turma = (codigo: string, inicio: string, situacao: Turma['situacao'] = 'encerrada'): Turma => ({
  id: codigo, codigo, titulo: `Turma ${codigo}`, inicio, fim: inicio, situacao, processo_id: null, created_at: '', updated_at: '',
})
const t21 = turma('2026.1', '2026-01-01')
const t22 = turma('2026.2', '2026-07-01', 'em_andamento')
const item = (id: string, turma_id: string | null, data = '2026-08-01', extra: Partial<ItemHistorico> = {}): ItemHistorico => ({
  id, titulo: `Item ${id}`, descricao: null, data, turma_id, autor: null, link: null, ...extra,
})
const perfil = (id: string, nome: string, extra: Partial<PerfilBasico> = {}): PerfilBasico => ({
  id, full_name: nome, username: id, instituicao: null, funcao: null, cargo: null, avatar_url: null, ...extra,
})
const base = (extra: Partial<EntradaPastas> = {}): EntradaPastas => ({
  turmas: [t21, t22],
  visiveis: [{ turma_id: '2026.2', ve_pessoas: true }, { turma_id: '2026.1', ve_pessoas: true }],
  aulas: [item('a1', '2026.2', '2026-08-10'), item('a2', '2026.2', '2026-09-10'), item('a0', '2026.1', '2026-03-10')],
  materiais: [item('m1', '2026.2')],
  pessoas: [
    { turma_id: '2026.2', pessoa_id: 'p2', papel: 'membro' },
    { turma_id: '2026.2', pessoa_id: 'p1', papel: 'membro' },
    { turma_id: null, pessoa_id: 'd1', papel: 'diretoria' },
  ],
  perfis: [perfil('p1', 'Ana Souza'), perfil('p2', 'Bruno Lima'), perfil('d1', 'Carla Diretora', { cargo: 'Diretora' })],
  ...extra,
})

describe('normalizar e casa', () => {
  it('ignora acento, caixa e espaços', () => {
    expect(normalizar('  JOSÉ Àvila ')).toBe('jose avila')
  })
  it('exige todas as palavras, em qualquer ordem', () => {
    expect(casa('lima bruno', 'Bruno Lima')).toBe(true)
    expect(casa('bruno souza', 'Bruno Lima')).toBe(false)
  })
  it('busca vazia casa com tudo; campo nulo não quebra', () => {
    expect(casa('', null)).toBe(true)
    expect(casa('x', null, undefined)).toBe(false)
  })
})

describe('montarPastas', () => {
  it('ordena da turma mais nova para a mais antiga e marca a atual', () => {
    const p = montarPastas(base())
    expect(p.map((x) => x.codigo)).toEqual(['2026.2', '2026.1'])
    expect(p.map((x) => x.atual)).toEqual([true, false])
  })
  it('a turma atual é a mais nova de todas, mesmo que a pessoa não a abra', () => {
    const p = montarPastas(base({ visiveis: [{ turma_id: '2026.1', ve_pessoas: true }], aulas: [], materiais: [] }))
    expect(p.map((x) => x.codigo)).toEqual(['2026.1'])
    expect(p[0].atual).toBe(false)
  })
  it('conta aulas, materiais, membros e diretoria; aulas da mais nova data para a mais antiga', () => {
    const [atual] = montarPastas(base())
    expect(atual.total).toEqual({ aulas: 2, materiais: 1, membros: 2, diretoria: 1 })
    expect(atual.aulas.map((a) => a.id)).toEqual(['a2', 'a1'])
    expect(atual.membros?.map((m) => m.nome)).toEqual(['Ana Souza', 'Bruno Lima'])
    expect(atual.diretoria[0]).toMatchObject({ nome: 'Carla Diretora', detalhe: 'Diretora' })
  })
  it('turma vazia aparece com zeros (2026.1 sem ninguém)', () => {
    const p = montarPastas(base({ aulas: [], materiais: [], pessoas: [], perfis: [] }))
    expect(p[1].total).toEqual({ aulas: 0, materiais: 0, membros: 0, diretoria: 0 })
  })
  it('quem só tem acesso extra à turma não recebe nomes nem número de membros', () => {
    const p = montarPastas(base({ visiveis: [{ turma_id: '2026.1', ve_pessoas: false }], pessoas: [{ turma_id: null, pessoa_id: 'd1', papel: 'diretoria' }] }))
    expect(p[0].membros).toBeNull()
    expect(p[0].total.membros).toBeNull()
  })
  it('não vaza membros de turma que não está entre as pastas visíveis', () => {
    const p = montarPastas(
      base({
        visiveis: [{ turma_id: '2026.1', ve_pessoas: true }],
        aulas: [],
        materiais: [],
        pessoas: [{ turma_id: '2026.2', pessoa_id: 'p1', papel: 'membro' }],
      }),
    )
    expect(p).toHaveLength(1)
    expect(p[0].membros).toEqual([])
  })
  it('conteúdo sem turma e de turma que a pessoa não abre vai para "Geral e liberados", no fim', () => {
    const p = montarPastas(
      base({
        visiveis: [{ turma_id: '2026.2', ve_pessoas: true }],
        aulas: [item('g', null), item('lib', '2026.1'), item('a1', '2026.2')],
        materiais: [],
      }),
    )
    const geral = p[p.length - 1]
    expect(geral.id).toBe(ID_GERAL)
    expect(geral.aulas.map((a) => a.id).sort()).toEqual(['g', 'lib'])
    expect(geral.membros).toBeNull()
    expect(p[0].aulas.map((a) => a.id)).toEqual(['a1'])
  })
  it('sem conteúdo geral não cria a pasta Geral; desligado (nenhuma pasta) fica só com o geral', () => {
    expect(montarPastas(base()).some((x) => x.geral)).toBe(false)
    const p = montarPastas(base({ visiveis: [], aulas: [item('g', null)], materiais: [], pessoas: [] }))
    expect(p.map((x) => x.id)).toEqual([ID_GERAL])
  })
  it('perfil que a regra não entregou aparece sem nome inventado', () => {
    const [atual] = montarPastas(base({ perfis: [] }))
    expect(atual.membros?.every((m) => m.nome === 'Membro')).toBe(true)
    expect(atual.diretoria[0].nome).toBe('Diretoria')
  })
  it('usa o usuário quando não há nome completo', () => {
    const [atual] = montarPastas(base({ perfis: [perfil('p1', '', { full_name: null, username: 'ana.s' })] }))
    expect(atual.membros?.map((m) => m.nome)).toContain('ana.s')
  })
})

describe('filtrarPastas', () => {
  it('busca vazia devolve tudo, com a contagem total', () => {
    const r = filtrarPastas(montarPastas(base()), '  ')
    expect(r).toHaveLength(2)
    expect(r[0].achados).toBe(2 + 1 + 2 + 1)
  })
  it('acha membro sem acento e some com as pastas sem resultado', () => {
    const r = filtrarPastas(montarPastas(base()), 'BRUNO')
    expect(r.map((p) => p.codigo)).toEqual(['2026.2'])
    expect(r[0].membros?.map((m) => m.nome)).toEqual(['Bruno Lima'])
    expect(r[0].aulas).toEqual([])
  })
  it('a busca só mexe na lista: o total da pasta continua igual', () => {
    const r = filtrarPastas(montarPastas(base()), 'item a1')
    expect(r[0].aulas.map((a) => a.id)).toEqual(['a1'])
    expect(r[0].total.aulas).toBe(2)
  })
  it('o nome da turma casa e mostra a pasta inteira', () => {
    const r = filtrarPastas(montarPastas(base()), '2026.1')
    expect(r.map((p) => p.codigo)).toEqual(['2026.1'])
    expect(r[0].aulas).toHaveLength(1)
  })
  it('nada achado devolve lista vazia', () => {
    expect(filtrarPastas(montarPastas(base()), 'zzzz')).toEqual([])
  })
  it('a busca não revela membros de pasta sem permissão', () => {
    const p = montarPastas(base({ visiveis: [{ turma_id: '2026.2', ve_pessoas: false }], pessoas: [{ turma_id: '2026.2', pessoa_id: 'p1', papel: 'membro' }] }))
    expect(filtrarPastas(p, 'Ana')).toEqual([])
  })
  it('acha pela descrição e pelo autor', () => {
    const p = montarPastas(base({ aulas: [item('a1', '2026.2', '2026-08-10', { descricao: 'Proteção de dados', autor: 'Prof. Zé' })] }))
    expect(filtrarPastas(p, 'protecao')).toHaveLength(1)
    expect(filtrarPastas(p, 'ze')).toHaveLength(1)
  })
})

describe('textos', () => {
  it('rotuloContagem usa singular, plural e traço quando não pode ver', () => {
    expect(rotuloContagem(1, 'aula', 'aulas')).toBe('1 aula')
    expect(rotuloContagem(0, 'aula', 'aulas')).toBe('0 aulas')
    expect(rotuloContagem(null, 'membro', 'membros')).toBe('—')
  })
  it('estado vazio: turma encerrada, em andamento, geral e pasta com conteúdo', () => {
    const zero = { aulas: 0, materiais: 0, membros: 0, diretoria: 0 }
    expect(textoPastaVazia({ geral: false, situacao: 'encerrada', total: zero })).toContain('ainda não tem')
    expect(textoPastaVazia({ geral: false, situacao: 'em_andamento', total: zero })).toContain('conteúdo publicado')
    expect(textoPastaVazia({ geral: true, situacao: null, total: zero })).toBe('Nada por aqui ainda.')
    expect(textoPastaVazia({ geral: false, situacao: 'encerrada', total: { ...zero, aulas: 1 } })).toBe('')
  })
})

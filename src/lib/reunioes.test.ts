import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/supabase', () => ({ supabase: {} }))

import {
  anexosValidos, buscarPessoas, encaminhamentosValidos, filtrarReunioes, podeApagarReunioes, podeEditarReunioes, podeVerReunioes, trechoDaBusca, urlSegura, type Reuniao,
} from './reunioes'

const c = (cargo: 'admin' | 'presidente' | 'diretor' | 'colaborador') => ({ cargo })
const r = (extra: Partial<Reuniao>): Reuniao => ({
  id: '1', data: '2026-12-01', titulo: 'Reunião geral', participantes: '', pauta: '', ata: '', transcricao: '',
  encaminhamentos: '', encaminhamentos_lista: [], participantes_ids: [], anexos: [], restrita: false, arquivada_em: null, criado_por: null,
  created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', ...extra,
})

describe('permissões das reuniões (repetem o banco)', () => {
  it('sem cargo: nada', () => {
    expect(podeVerReunioes(false, [])).toBe(false)
    expect(podeEditarReunioes(false, [])).toBe(false)
    expect(podeApagarReunioes(false, [])).toBe(false)
  })
  it('colaborador só vê', () => {
    expect([podeVerReunioes(false, [c('colaborador')]), podeEditarReunioes(false, [c('colaborador')]), podeApagarReunioes(false, [c('colaborador')])]).toEqual([true, false, false])
  })
  it('diretor vê e edita, não apaga', () => {
    expect([podeVerReunioes(false, [c('diretor')]), podeEditarReunioes(false, [c('diretor')]), podeApagarReunioes(false, [c('diretor')])]).toEqual([true, true, false])
  })
  it('presidente, admin e admin do painel fazem tudo', () => {
    const casos: [boolean, { cargo: 'admin' | 'presidente' | 'diretor' | 'colaborador' }[]][] = [[false, [c('presidente')]], [false, [c('admin')]], [true, []]]
    for (const [adm, cargos] of casos) {
      expect([podeVerReunioes(adm, cargos), podeEditarReunioes(adm, cargos), podeApagarReunioes(adm, cargos)]).toEqual([true, true, true])
    }
  })
})

describe('listagem e busca', () => {
  const lista = [
    r({ id: 'a', titulo: 'Antiga', data: '2026-10-01' }),
    r({ id: 'b', titulo: 'Recente', data: '2026-12-10', ata: 'Discutimos a Avaliação do semestre' }),
    r({ id: 'c', titulo: 'Arquivada', arquivada_em: '2026-12-11T00:00:00Z' }),
  ]
  it('ordena por data, da mais recente, e separa as arquivadas', () => {
    expect(filtrarReunioes(lista, '', false).map((x) => x.id)).toEqual(['b', 'a'])
    expect(filtrarReunioes(lista, '', true).map((x) => x.id)).toEqual(['c'])
  })
  it('busca no título e no texto, sem acento nem maiúscula', () => {
    expect(filtrarReunioes(lista, 'avaliacao', false).map((x) => x.id)).toEqual(['b'])
    expect(filtrarReunioes(lista, 'ANTIGA', false).map((x) => x.id)).toEqual(['a'])
    expect(filtrarReunioes(lista, 'inexistente', false)).toEqual([])
  })
  it('mostra o trecho onde achou', () => {
    expect(trechoDaBusca(lista[1], 'semestre')).toContain('semestre')
    expect(trechoDaBusca(lista[1], '')).toBeNull()
  })
})

describe('links de anexo', () => {
  it('só http(s)', () => {
    expect(urlSegura('https://drive.google.com/x')).toContain('drive.google.com')
    expect(urlSegura('javascript:alert(1)')).toBeNull()
    expect(urlSegura('data:text/html,x')).toBeNull()
    expect(urlSegura('não é link')).toBeNull()
  })
  it('descarta anexo mal formado vindo do banco', () => {
    expect(anexosValidos([{ titulo: 'Ata', url: 'https://a.com' }, { url: 'javascript:1' }, 'x', null])).toEqual([{ titulo: 'Ata', url: 'https://a.com/' }])
    expect(anexosValidos({})).toEqual([])
  })
})

describe('pessoas e encaminhamentos (REU-02)', () => {
  const pessoas = [{ id: '1', nome: 'Gilberto Souza' }, { id: '2', nome: 'Ana Gil' }, { id: '3', nome: 'Bia Lima' }]
  it('"gil" acha todo nome que contém gil, sem acento nem maiúscula, e tira quem já foi escolhido', () => {
    expect(buscarPessoas(pessoas, 'GIL').map((p) => p.id)).toEqual(['1', '2'])
    expect(buscarPessoas(pessoas, 'gil', ['1']).map((p) => p.id)).toEqual(['2'])
    expect(buscarPessoas(pessoas, 'zzz')).toEqual([])
  })
  it('descarta encaminhamento mal formado vindo do banco', () => {
    expect(encaminhamentosValidos([
      { quem_id: null, quem_nome: 'Ana', o_que: 'Enviar ofício', ate_quando: '2026-12-30' },
      { quem_id: '1', quem_nome: '', o_que: 'Reservar sala', ate_quando: null },
      { quem_id: null, quem_nome: '', o_que: 'sem responsável', ate_quando: null },
      { quem_id: null, quem_nome: 'X', o_que: '  ', ate_quando: null },
      'solto',
    ])).toHaveLength(2)
    expect(encaminhamentosValidos('x')).toEqual([])
  })
  it('a busca acha texto de encaminhamento', () => {
    const base = { id: '1', data: '2026-12-01', titulo: 'T', participantes: '', pauta: '', ata: '', transcricao: '', encaminhamentos: '',
      participantes_ids: [], anexos: [], restrita: false, arquivada_em: null, criado_por: null, created_at: '', updated_at: '' }
    const lista = [{ ...base, encaminhamentos_lista: [{ quem_id: null, quem_nome: 'Carla', o_que: 'Revisar o estatuto', ate_quando: null }] }]
    expect(filtrarReunioes(lista, 'estatuto', false)).toHaveLength(1)
  })
})

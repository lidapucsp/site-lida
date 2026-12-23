import { describe, expect, it } from 'vitest'
import type { Tarefa } from './permissoesTarefas'
import { diasAte, meusPrazosProximos, ordenar, passaNoPrazo, rotuloDoPrazo, situacaoDoPrazo } from './prazos'

const HOJE = '2026-12-22'
const t = (prazo: string | null, extra: Partial<Tarefa> = {}): Tarefa => ({
  id: String(prazo) + (extra.id ?? ''), titulo: 'x', descricao: '', prazo, prioridade: 'media', status: 'a_fazer',
  area: 'academico', responsavelId: 'eu', criadorId: 'o', criadaPara: 'pessoa', ...extra,
})

describe('prazos', () => {
  it('conta dias inteiros, inclusive na virada de mês e de ano', () => {
    expect(diasAte('2026-12-25', HOJE)).toBe(3)
    expect(diasAte('2027-01-01', HOJE)).toBe(10)
    expect(diasAte('2026-12-21', HOJE)).toBe(-1)
  })

  it('situação: vencida, hoje, em breve, ok; sem destaque para concluída, recusada, arquivada e sem prazo', () => {
    expect(situacaoDoPrazo(t('2026-12-21'), HOJE)).toBe('vencida')
    expect(situacaoDoPrazo(t('2026-12-22'), HOJE)).toBe('hoje')
    expect(situacaoDoPrazo(t('2026-12-25'), HOJE)).toBe('em_breve')
    expect(situacaoDoPrazo(t('2026-12-26'), HOJE)).toBe('ok')
    expect(situacaoDoPrazo(t('2026-12-01', { status: 'concluido' }), HOJE)).toBe('sem')
    expect(situacaoDoPrazo(t('2026-12-01', { status: 'recusada' }), HOJE)).toBe('sem')
    expect(situacaoDoPrazo(t('2026-12-01', { arquivada: true }), HOJE)).toBe('sem')
    expect(situacaoDoPrazo(t(null), HOJE)).toBe('sem')
  })

  it('rótulo do cartão', () => {
    expect(rotuloDoPrazo(t('2026-12-21'), HOJE)).toBe('Venceu ontem')
    expect(rotuloDoPrazo(t('2026-12-10'), HOJE)).toBe('Venceu 10/12')
    expect(rotuloDoPrazo(t('2026-12-22'), HOJE)).toBe('Vence hoje')
    expect(rotuloDoPrazo(t('2026-12-23'), HOJE)).toBe('Vence amanhã')
    expect(rotuloDoPrazo(t('2026-12-24'), HOJE)).toBe('Vence 24/12')
    expect(rotuloDoPrazo(t('2027-02-03'), HOJE)).toBe('03/02')
    expect(rotuloDoPrazo(t('2026-12-01', { status: 'concluido' }), HOJE)).toBe('01/12')
  })

  it('filtros de prazo', () => {
    const lista = [t('2026-12-20'), t('2026-12-28'), t('2027-01-20'), t(null)]
    const f = (x: Parameters<typeof passaNoPrazo>[1]) => lista.filter((i) => passaNoPrazo(i, x, HOJE)).map((i) => i.prazo)
    expect(f('todos')).toHaveLength(4)
    expect(f('vencidas')).toEqual(['2026-12-20'])
    expect(f('semana')).toEqual(['2026-12-20', '2026-12-28'])
    expect(f('sem_prazo')).toEqual([null])
  })

  it('ordem por prazo: mais próximo no topo, sem prazo no fim; "recentes" não mexe', () => {
    const lista = [t(null), t('2027-01-05'), t('2026-12-20'), t('2026-12-30')]
    expect(ordenar(lista, 'prazo').map((i) => i.prazo)).toEqual(['2026-12-20', '2026-12-30', '2027-01-05', null])
    expect(ordenar(lista, 'recentes')).toBe(lista)
    expect(lista[0].prazo).toBeNull()
  })

  it('meus prazos próximos: só as minhas, abertas, até 7 dias, vencidas primeiro', () => {
    const lista = [
      t('2026-12-29', { id: 'a' }),
      t('2026-12-30', { id: 'b' }),
      t('2026-12-10', { id: 'c' }),
      t('2026-12-23', { id: 'd', responsavelId: 'outra' }),
      t('2026-12-23', { id: 'e', status: 'concluido' }),
      t('2026-12-23', { id: 'f', arquivada: true }),
      t('2026-12-23', { id: 'g', status: 'pendente' }),
      t(null, { id: 'h' }),
    ]
    expect(meusPrazosProximos('eu', lista, HOJE).map((i) => i.id)).toEqual(['c', 'a'])
  })
})

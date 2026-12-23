import type { Tarefa } from '@/lib/permissoesTarefas'
import { situacaoDoPrazo } from '@/lib/prazos'

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/)
  return (partes.length > 1 ? partes[0][0] + partes[partes.length - 1][0] : nome.slice(0, 2)).toUpperCase()
}

export function atrasada(t: Tarefa): boolean {
  return situacaoDoPrazo(t) === 'vencida'
}

export const mensagemDeErro = (e: unknown) => (e instanceof Error ? e.message : 'Não foi possível concluir.')

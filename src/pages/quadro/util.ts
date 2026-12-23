import type { Tarefa } from '@/lib/permissoesTarefas'

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/)
  return (partes.length > 1 ? partes[0][0] + partes[partes.length - 1][0] : nome.slice(0, 2)).toUpperCase()
}

export function atrasada(t: Tarefa): boolean {
  if (!t.prazo || t.status === 'concluido') return false
  const d = new Date()
  const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return t.prazo < hoje
}

export const mensagemDeErro = (e: unknown) => (e instanceof Error ? e.message : 'Não foi possível concluir.')

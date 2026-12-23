import { CalendarDays } from 'lucide-react'
import { nomeArea, type Pessoa, type Tarefa } from '@/lib/permissoesTarefas'
import { cn, formatDateBR } from '@/lib/utils'
import { atrasada, iniciais } from './util'

interface Props {
  tarefa: Tarefa
  responsavel?: Pessoa
  /** A tarefa depende de uma aprovação de quem está olhando. */
  esperaPorMim: boolean
  onAbrir: () => void
  onArrastar: () => void
  onSoltar: () => void
}

export function CartaoTarefa({ tarefa, responsavel, esperaPorMim, onAbrir, onArrastar, onSoltar }: Props) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', tarefa.id)
        onArrastar()
      }}
      onDragEnd={onSoltar}
      className={cn(
        'w-full rounded-xl border bg-white p-3.5 text-left shadow-sm transition hover:border-gold hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold',
        esperaPorMim ? 'border-gold' : 'border-navy/10',
      )}
    >
      {esperaPorMim && (
        <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gold-dark">
          <span className="h-1.5 w-1.5 rounded-full bg-gold-dark" />
          Esperando você
        </span>
      )}
      {tarefa.status === 'recusada' && (
        <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-red-700">Recusada</span>
      )}

      <span className="block text-sm font-semibold leading-snug text-navy">{tarefa.titulo}</span>
      <span className="mt-1 block text-xs text-muted-foreground">
        {nomeArea(tarefa.area)}
        {tarefa.prioridade === 'alta' && <span className="font-semibold text-red-700"> · Prioridade alta</span>}
      </span>

      <span className="mt-3 flex items-center justify-between gap-2 text-xs text-navy-light">
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold',
              responsavel ? 'bg-navy text-cream' : 'border border-dashed border-navy/40',
            )}
          >
            {responsavel ? iniciais(responsavel.nome) : '?'}
          </span>
          <span className="truncate">{responsavel?.nome ?? 'A definir'}</span>
        </span>
        {tarefa.prazo && (
          <span className={cn('flex shrink-0 items-center gap-1', atrasada(tarefa) && 'font-semibold text-red-700')}>
            <CalendarDays className="h-3.5 w-3.5" />
            {formatDateBR(tarefa.prazo).slice(0, 5)}
          </span>
        )}
      </span>
    </button>
  )
}

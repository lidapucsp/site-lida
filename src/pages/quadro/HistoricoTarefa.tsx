import { useEffect, useState } from 'react'
import type { Pessoa } from '@/lib/permissoesTarefas'
import { carregarHistorico, frasesDoHistorico, type EventoDoHistorico } from '@/lib/quadro'

const quando = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Linha do tempo da tarefa (TAR-04): quem fez o quê e quando. */
export function HistoricoTarefa({ tarefaId, pessoas }: { tarefaId: string; pessoas: Pessoa[] }) {
  const [eventos, setEventos] = useState<EventoDoHistorico[] | null>(null)
  const [falhou, setFalhou] = useState(false)

  useEffect(() => {
    let vivo = true
    carregarHistorico(tarefaId)
      .then((e) => vivo && setEventos(e))
      .catch(() => vivo && setFalhou(true))
    return () => {
      vivo = false
    }
  }, [tarefaId])

  const nome = (id: string | null) => pessoas.find((p) => p.id === id)?.nome ?? 'conta removida'

  return (
    <section aria-label="Histórico da tarefa" className="border-t border-navy/10 pt-3">
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-gold-dark">Histórico</h3>
      {falhou ? (
        <p className="text-xs text-muted-foreground">Não foi possível carregar o histórico.</p>
      ) : !eventos ? (
        <p className="text-xs text-muted-foreground">Carregando...</p>
      ) : !eventos.length ? (
        <p className="text-xs text-muted-foreground">Sem registros.</p>
      ) : (
        <ol className="space-y-3 border-l border-navy/15 pl-4">
          {eventos.map((e) => (
            <li key={e.id} className="relative text-sm text-navy">
              <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-gold-dark" />
              <span className="font-medium">{nome(e.autor_id)}</span> {frasesDoHistorico(e, nome)}
              {e.comentario && <span className="mt-0.5 block text-xs italic text-navy-light">“{e.comentario}”</span>}
              <time dateTime={e.created_at} className="mt-0.5 block text-[11px] text-muted-foreground">
                {quando(e.created_at)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

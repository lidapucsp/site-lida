import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { useFiltroTurma } from '@/hooks/useFiltroTurma'
import { TODAS, ordenarTurmas } from '@/lib/turmas'

interface Props {
  filtro: string
  onChange: (v: string) => void
  opcoes: ReturnType<typeof useFiltroTurma>['opcoes']
  atualId: string | undefined
}

export function FiltroTurma({ filtro, onChange, opcoes, atualId }: Props) {
  return (
    <div className="flex items-center gap-4">
      <label className="text-sm font-medium text-navy">Turma:</label>
      <Select value={filtro} onValueChange={onChange}>
        <SelectTrigger className="w-64 border-gold/30" aria-label="Filtrar por turma">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ordenarTurmas(opcoes).map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.id === atualId ? `Turma atual (${t.codigo})` : `Turma ${t.codigo}`}
            </SelectItem>
          ))}
          <SelectItem value={TODAS}>Todas as turmas</SelectItem>
        </SelectContent>
      </Select>
    </div>
  )
}

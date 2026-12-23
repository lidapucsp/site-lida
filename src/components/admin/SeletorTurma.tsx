import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Turma } from '@/lib/turmas'

const GERAL = 'geral'

/** Turma de uma aula ou material. "Todas as turmas" (sem turma) = conteúdo geral, visto por todos os membros. */
export function SeletorTurma({ turmas, value, onChange, tipo }: { turmas: Turma[]; value: string; onChange: (v: string) => void; tipo: 'aula' | 'material' }) {
  return (
    <div>
      <Label htmlFor="turma_id">Turma</Label>
      <Select value={value || GERAL} onValueChange={(v) => onChange(v === GERAL ? '' : v)}>
        <SelectTrigger id="turma_id">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={GERAL}>Todas as turmas (geral)</SelectItem>
          {turmas.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.codigo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="mt-1 text-xs text-gray-500">
        {value
          ? `Só quem é desta turma (e a diretoria) vê ${tipo === 'aula' ? 'esta aula' : 'este material'}.`
          : `Sem turma, ${tipo === 'aula' ? 'a aula' : 'o material'} é visto por todos os membros.`}
      </p>
    </div>
  )
}

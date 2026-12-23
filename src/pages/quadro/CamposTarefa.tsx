import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { Prioridade } from '@/lib/permissoesTarefas'
import type { DadosDaTarefa } from '@/lib/quadro'

interface Props {
  valor: DadosDaTarefa
  onMudar: (valor: DadosDaTarefa) => void
}

/** Campos comuns à criação e à edição. */
export function CamposTarefa({ valor, onMudar }: Props) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="titulo">Título</Label>
        <Input
          id="titulo"
          maxLength={200}
          value={valor.titulo}
          onChange={(e) => onMudar({ ...valor, titulo: e.target.value })}
          placeholder="O que precisa ser feito?"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="descricao">Descrição</Label>
        <Textarea
          id="descricao"
          maxLength={5000}
          rows={3}
          value={valor.descricao}
          onChange={(e) => onMudar({ ...valor, descricao: e.target.value })}
          placeholder="Detalhes (opcional)"
        />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="prazo">Prazo</Label>
          <Input
            id="prazo"
            type="date"
            value={valor.prazo ?? ''}
            onChange={(e) => onMudar({ ...valor, prazo: e.target.value || null })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="prioridade">Prioridade</Label>
          <Select value={valor.prioridade} onValueChange={(v) => onMudar({ ...valor, prioridade: v as Prioridade })}>
            <SelectTrigger id="prioridade">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="baixa">Baixa</SelectItem>
              <SelectItem value="media">Média</SelectItem>
              <SelectItem value="alta">Alta</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </>
  )
}

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  modoDeCriacao,
  opcoesDeDestino,
  preverCartoes,
  quemAprovaPedido,
  type Destino,
  type Pessoa,
} from '@/lib/permissoesTarefas'
import type { DadosDaTarefa } from '@/lib/quadro'
import { CamposTarefa } from './CamposTarefa'
import { mensagemDeErro } from './util'

interface Props {
  usuario: Pessoa
  pessoas: Pessoa[]
  onCriar: (destino: Destino, dados: DadosDaTarefa, pedirAprovacao: boolean, avisar: boolean) => void
  ocupado: boolean
  onFechar: () => void
}

const VAZIA: DadosDaTarefa = { titulo: '', descricao: '', prazo: null, prioridade: 'media' }

export function ModalNovaTarefa({ usuario, pessoas, onCriar, ocupado, onFechar }: Props) {
  const [dados, setDados] = useState(VAZIA)
  const [valorDestino, setValorDestino] = useState('')
  const [pedirAprovacao, setPedirAprovacao] = useState(true)
  const [avisar, setAvisar] = useState(true)

  const opcoes = opcoesDeDestino(usuario, pessoas)
  const grupos = [...new Set(opcoes.map((o) => o.grupo))]
  const destino = opcoes.find((o) => o.valor === valorDestino)?.destino
  const modo = destino ? modoDeCriacao(usuario, destino) : null
  const vaiPedir = modo === 'pedido' || (modo === 'escolhe' && pedirAprovacao)

  // Prévia de quantos cartões serão criados.
  let aviso = ''
  if (destino) {
    try {
      const previa = preverCartoes(usuario, destino, pessoas, { pedirAprovacao })
      if (vaiPedir && 'area' in destino) {
        aviso = `Vai para "Pendentes de aprovação" até ${quemAprovaPedido(destino.area, usuario.id, pessoas)} aprovar.`
      } else if (previa.length > 1) {
        aviso = `Cria ${previa.length} cartões em "A fazer", um para cada pessoa.`
      } else {
        aviso = 'Vai direto para "A fazer".'
      }
    } catch (e) {
      aviso = mensagemDeErro(e)
    }
  }

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (!destino) {
      toast.error('Escolha para quem é a tarefa.')
      return
    }
    onCriar(destino, dados, pedirAprovacao, avisar && !vaiPedir)
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl p-5 sm:p-6">
        <DialogHeader className="text-left">
          <DialogTitle className="text-navy">Nova tarefa</DialogTitle>
          <DialogDescription>Criando como {usuario.nome}.</DialogDescription>
        </DialogHeader>

        <form onSubmit={enviar} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="destino">Para quem</Label>
            <Select value={valorDestino} onValueChange={setValorDestino}>
              <SelectTrigger id="destino">
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {grupos.map((grupo) => (
                  <SelectGroup key={grupo}>
                    <SelectLabel>{grupo}</SelectLabel>
                    {opcoes
                      .filter((o) => o.grupo === grupo)
                      .map((o) => (
                        <SelectItem key={o.valor} value={o.valor}>
                          {o.rotulo}
                        </SelectItem>
                      ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>

          {modo === 'escolhe' && (
            <RadioGroup
              value={pedirAprovacao ? 'pedir' : 'direto'}
              onValueChange={(v) => setPedirAprovacao(v === 'pedir')}
              className="rounded-xl border border-navy/10 bg-cream p-3"
              aria-label="Como enviar"
            >
              <Label className="flex items-center gap-2 font-normal">
                <RadioGroupItem value="pedir" />
                Pedir aprovação da direção da área
              </Label>
              <Label className="flex items-center gap-2 font-normal">
                <RadioGroupItem value="direto" />
                Criar direto
              </Label>
            </RadioGroup>
          )}

          {aviso && <p className="text-sm text-navy-light">{aviso}</p>}

          {destino && !vaiPedir && (
            <Label className="flex items-center gap-2 font-normal">
              <Checkbox checked={avisar} onCheckedChange={(v) => setAvisar(v === true)} />
              Avisar quem receber por e-mail
            </Label>
          )}

          <CamposTarefa valor={dados} onMudar={setDados} />

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" variant="hero" disabled={ocupado}>
              {vaiPedir ? 'Enviar pedido' : 'Criar tarefa'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

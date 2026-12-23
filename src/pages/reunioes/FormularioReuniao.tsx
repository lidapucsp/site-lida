import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { usePessoasReuniao } from '@/hooks/useReunioesInternas'
import { anexosValidos, encaminhamentosValidos, salvarReuniao, urlSegura, type Anexo, type Encaminhamento, type Reuniao } from '@/lib/reunioes'
import { SeletorPessoas, SeletorQuem } from './SeletorPessoa'

interface Props {
  /** Vazio = nova reunião. */
  reuniao?: Reuniao
  onFechar: () => void
  onSalvo: () => void
}

const hoje = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function FormularioReuniao({ reuniao, onFechar, onSalvo }: Props) {
  const [data, setData] = useState(reuniao?.data ?? hoje())
  const [titulo, setTitulo] = useState(reuniao?.titulo ?? '')
  const [participantes, setParticipantes] = useState(reuniao?.participantes ?? '')
  const [pauta, setPauta] = useState(reuniao?.pauta ?? '')
  const [ata, setAta] = useState(reuniao?.ata ?? '')
  const [transcricao, setTranscricao] = useState(reuniao?.transcricao ?? '')
  const pessoas = usePessoasReuniao(true)
  const [participantesIds, setParticipantesIds] = useState<string[]>(reuniao?.participantes_ids ?? [])
  const [textoAntigo, setTextoAntigo] = useState(reuniao?.encaminhamentos ?? '')
  const [lista, setLista] = useState<Encaminhamento[]>(() => encaminhamentosValidos(reuniao?.encaminhamentos_lista))
  const [restrita, setRestrita] = useState(reuniao?.restrita ?? false)
  const [anexos, setAnexos] = useState<Anexo[]>(() => anexosValidos(reuniao?.anexos))
  const [novoLink, setNovoLink] = useState({ titulo: '', url: '' })
  const [ocupado, setOcupado] = useState(false)

  const adicionarLink = () => {
    const url = urlSegura(novoLink.url)
    if (!url) return toast.error('Cole um endereço que comece com https://')
    setAnexos((a) => [...a, { titulo: novoLink.titulo.trim() || url, url }])
    setNovoLink({ titulo: '', url: '' })
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!titulo.trim()) return toast.error('Dê um título à reunião.')
    if (!data) return toast.error('Informe a data.')
    // Link digitado e não adicionado entra junto, em vez de sumir.
    const todos = [...anexos]
    if (novoLink.url.trim()) {
      const url = urlSegura(novoLink.url)
      if (!url) return toast.error('Cole um endereço que comece com https://')
      todos.push({ titulo: novoLink.titulo.trim() || url, url })
    }
    // Linha em branco some; linha pela metade avisa em vez de perder o que foi digitado.
    const linhas = lista.filter((l) => l.o_que.trim() || l.quem_id || l.quem_nome.trim() || l.ate_quando)
    if (linhas.some((l) => !l.o_que.trim() || (!l.quem_id && !l.quem_nome.trim()))) {
      return toast.error('Em cada encaminhamento, diga quem faz e o que faz.')
    }
    setOcupado(true)
    try {
      await salvarReuniao(reuniao?.id ?? null, {
        data, titulo: titulo.trim(), participantes, participantes_ids: participantesIds, pauta, ata, transcricao,
        encaminhamentos: textoAntigo,
        encaminhamentos_lista: linhas.map((l) => ({ ...l, o_que: l.o_que.trim(), quem_nome: l.quem_id ? '' : l.quem_nome.trim() })),
        restrita, anexos: todos,
      })
      toast.success(reuniao ? 'Reunião atualizada.' : 'Reunião criada.')
      onSalvo()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto rounded-2xl p-5 sm:p-6">
        <DialogHeader className="text-left">
          <DialogTitle className="text-navy">{reuniao ? 'Editar reunião' : 'Nova reunião'}</DialogTitle>
          <DialogDescription>Ata, pauta e encaminhamentos ficam só para quem tem cargo.</DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[10rem_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="r-data">Data</Label>
              <Input id="r-data" type="date" required value={data} onChange={(e) => setData(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="r-titulo">Título</Label>
              <Input id="r-titulo" maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Reunião geral de dezembro" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Participantes</Label>
            <SeletorPessoas pessoas={pessoas} valor={participantesIds} onMudar={setParticipantesIds} />
            <Textarea id="r-part" aria-label="Outros participantes" rows={2} maxLength={2000} value={participantes} onChange={(e) => setParticipantes(e.target.value)} placeholder="Outros (externos ou sem conta), separados por vírgula" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-pauta">Pauta</Label>
            <Textarea id="r-pauta" rows={4} maxLength={20000} value={pauta} onChange={(e) => setPauta(e.target.value)} placeholder="Tópicos, um por linha" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="r-ata">Ata</Label>
            <Textarea id="r-ata" rows={8} maxLength={100000} value={ata} onChange={(e) => setAta(e.target.value)} />
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-navy">Encaminhamentos</legend>
            {lista.map((l, i) => {
              const mudar = (p: Partial<Encaminhamento>) => setLista((x) => x.map((e, j) => (j === i ? { ...e, ...p } : e)))
              return (
                <div key={i} className="space-y-2 rounded-xl border border-navy/10 bg-cream p-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_9.5rem]">
                    <SeletorQuem pessoas={pessoas} quemId={l.quem_id} quemNome={l.quem_nome} onMudar={(quem_id, quem_nome) => mudar({ quem_id, quem_nome })} />
                    <Input type="date" aria-label="Até quando (opcional)" value={l.ate_quando ?? ''} onChange={(e) => mudar({ ate_quando: e.target.value || null })} />
                  </div>
                  <div className="flex items-start gap-2">
                    <Textarea aria-label="O que faz" rows={2} maxLength={2000} placeholder="O que faz" value={l.o_que} onChange={(e) => mudar({ o_que: e.target.value })} />
                    <button type="button" aria-label="Remover encaminhamento" className="mt-2 text-navy-light hover:text-red-700" onClick={() => setLista((x) => x.filter((_, j) => j !== i))}>
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )
            })}
            <Button type="button" variant="outline" size="sm" onClick={() => setLista((x) => [...x, { quem_id: null, quem_nome: '', o_que: '', ate_quando: null }])}>
              <Plus className="h-4 w-4" /> Adicionar
            </Button>
            {textoAntigo.trim() !== '' && (
              <div className="space-y-1.5 pt-1">
                <Label htmlFor="r-enc">Texto antigo dos encaminhamentos</Label>
                <Textarea id="r-enc" rows={3} maxLength={20000} value={textoAntigo} onChange={(e) => setTextoAntigo(e.target.value)} />
                <p className="text-xs text-navy-light">Passe o que for preciso para a lista acima e apague este texto.</p>
              </div>
            )}
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="r-trans">Transcrição</Label>
            <Textarea id="r-trans" rows={5} maxLength={500000} value={transcricao} onChange={(e) => setTranscricao(e.target.value)} placeholder="Cole aqui o texto longo (opcional)" />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-navy">Anexos (links do Drive)</legend>
            {anexos.map((a, i) => (
              <div key={`${a.url}-${i}`} className="flex items-center gap-2 rounded-lg bg-cream px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{a.titulo}</span>
                <button type="button" aria-label={`Tirar anexo ${a.titulo}`} className="text-navy-light hover:text-red-700" onClick={() => setAnexos((l) => l.filter((_, j) => j !== i))}>
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
              <Input aria-label="Nome do anexo" placeholder="Nome (opcional)" value={novoLink.titulo} onChange={(e) => setNovoLink({ ...novoLink, titulo: e.target.value })} />
              <Input aria-label="Endereço do anexo" placeholder="https://drive.google.com/..." value={novoLink.url} onChange={(e) => setNovoLink({ ...novoLink, url: e.target.value })} />
              <Button type="button" variant="outline" onClick={adicionarLink}>
                <Plus className="h-4 w-4" /> Adicionar
              </Button>
            </div>
          </fieldset>

          <Label className="flex items-start gap-3 rounded-xl border border-navy/10 bg-cream p-3 font-normal">
            <Switch checked={restrita} onCheckedChange={setRestrita} className="mt-0.5" aria-label="Restrita à diretoria" />
            <span>
              <span className="block font-medium text-navy">Restrita à diretoria</span>
              <span className="text-sm text-navy-light">Só diretores, presidência e admin veem. Colaboradores não.</span>
            </span>
          </Label>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onFechar}>Cancelar</Button>
            <Button type="submit" variant="hero" disabled={ocupado}>{reuniao ? 'Salvar' : 'Criar reunião'}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Archive, ArchiveRestore, Mail, Pencil, Repeat, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  acoesPermitidas,
  candidatosAoRepasse,
  candidatosAResponsavel,
  motivoEdicao,
  motivoRemocao,
  motivoSemAviso,
  motivosDoCartao,
  nomeArea,
  quemAprovaPedido,
  revisoresDe,
  vaiParaRevisao,
  COLUNAS,
  type Acao,
  type Pessoa,
  type Tarefa,
} from '@/lib/permissoesTarefas'
import {
  arquivarTarefa,
  avisarPorEmail,
  consultarAviso,
  editarTarefa,
  excluirTarefa,
  moverTarefa,
  repassarTarefa,
  restaurarTarefa,
  type ConsultaAviso,
  type DadosDaTarefa,
} from '@/lib/quadro'
import { rotuloDoPrazo, situacaoDoPrazo } from '@/lib/prazos'
import type { Executar } from '@/hooks/useQuadro'
import { cn, formatDateBR } from '@/lib/utils'
import { CamposTarefa } from './CamposTarefa'
import { HistoricoTarefa } from './HistoricoTarefa'

interface Props {
  tarefa: Tarefa
  usuario: Pessoa
  pessoas: Pessoa[]
  executar: Executar
  /** Uma gravação está em andamento. */
  ocupado: boolean
  onFechar: () => void
}

const NOME_PRIORIDADE = { baixa: 'Baixa', media: 'Média', alta: 'Alta' }

export function ModalTarefa({ tarefa, usuario, pessoas, executar, ocupado, onFechar }: Props) {
  const [tela, setTela] = useState<'ver' | 'editar' | 'recusar' | 'devolver' | 'repassar' | 'excluir'>('ver')
  const [rascunho, setRascunho] = useState<DadosDaTarefa & { responsavelId: string | null }>(tarefa)
  const [responsavelEscolhido, setResponsavelEscolhido] = useState(tarefa.responsavelId ?? '')
  const [texto, setTexto] = useState('')
  const [novoResponsavel, setNovoResponsavel] = useState('')
  const [avisarRepasse, setAvisarRepasse] = useState(true)
  // TAR-07: o banco diz se o aviso por e-mail pode sair agora (cargo, e-mail da conta, limite de 10 min)
  const [consultaAviso, setConsultaAviso] = useState<ConsultaAviso | null>(null)
  const [avisando, setAvisando] = useState(false)
  const [versaoHistorico, setVersaoHistorico] = useState(0)

  /** Cada edição começa do que está salvo; assim "Cancelar" descarta tudo. */
  const editar = () => {
    setRascunho(tarefa)
    setTela('editar')
  }

  const nome = (id: string | null) => pessoas.find((p) => p.id === id)?.nome ?? 'A definir'
  const acoes = acoesPermitidas(usuario, tarefa, pessoas)
  const revisores = revisoresDe(tarefa, pessoas)
  const candidatos = candidatosAResponsavel(tarefa, pessoas)
  const passaPorRevisao = vaiParaRevisao(tarefa)
  const paraRepasse = candidatosAoRepasse(usuario, tarefa, pessoas)
  const situacaoPrazo = situacaoDoPrazo(tarefa)
  const semAviso = motivoSemAviso(usuario, tarefa)
  const mostraAviso = semAviso === null
  const etapa =
    tarefa.status === 'recusada' ? 'Pedido recusado' : COLUNAS.find((c) => c.id === tarefa.status)?.titulo
  const status = tarefa.arquivada ? `Arquivada · ${etapa}` : etapa
  const semEdicao = motivoEdicao(usuario, tarefa, pessoas)
  const semRemocao = motivoRemocao(usuario, tarefa, pessoas)
  // Arquivada tem um aviso só: o de que precisa restaurar.
  const motivos = [
    ...motivosDoCartao(usuario, tarefa, pessoas),
    ...(semEdicao && !tarefa.arquivada ? [semEdicao] : []),
    ...(semRemocao ? [semRemocao] : []),
  ]

  const rotulo: Record<Acao, string> = {
    iniciar: 'Começar',
    voltar_a_fazer: 'Voltar para A fazer',
    finalizar: passaPorRevisao ? 'Enviar para revisão' : 'Concluir',
    aprovar_entrega: 'Aprovar entrega',
    devolver: 'Devolver para ajustes',
    reabrir: 'Reabrir',
    aprovar_pedido: 'Aprovar pedido',
    recusar_pedido: 'Recusar',
    reenviar: 'Enviar de novo',
  }
  const secundarias: Acao[] = ['voltar_a_fazer', 'devolver', 'recusar_pedido', 'reabrir']
  const feito: Record<Acao, string> = {
    iniciar: 'Tarefa em andamento.',
    voltar_a_fazer: 'Tarefa voltou para A fazer.',
    finalizar: passaPorRevisao ? 'Enviada para revisão.' : 'Tarefa concluída.',
    aprovar_entrega: 'Entrega aprovada.',
    devolver: 'Devolvida para ajustes.',
    reabrir: 'Tarefa reaberta.',
    aprovar_pedido: 'Pedido aprovado.',
    recusar_pedido: 'Pedido recusado.',
    reenviar: 'Pedido enviado de novo.',
  }

  useEffect(() => {
    if (!mostraAviso) return
    let vivo = true
    consultarAviso(tarefa.id)
      .then((c) => vivo && setConsultaAviso(c))
      .catch(() => vivo && setConsultaAviso(null))
    return () => {
      vivo = false
    }
  }, [mostraAviso, tarefa.id, tarefa.responsavelId])

  const avisarAgora = async () => {
    setAvisando(true)
    try {
      await avisarPorEmail(tarefa.id)
      toast.success(`${nome(tarefa.responsavelId)} foi avisada por e-mail.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível enviar o aviso por e-mail.')
    } finally {
      // o histórico e o limite de 10 minutos mudaram
      setConsultaAviso(await consultarAviso(tarefa.id).catch(() => null))
      setVersaoHistorico((v) => v + 1)
      setAvisando(false)
    }
  }

  /** Depois de repassar: avisa a nova pessoa se a opção estava marcada. Falha no aviso não desfaz o repasse. */
  const repassar = () =>
    fecharSeDeuCerto(async () => {
      await repassarTarefa(tarefa.id, novoResponsavel, texto)
      if (!avisarRepasse) return
      try {
        await avisarPorEmail(tarefa.id)
        toast.success(`${nome(novoResponsavel)} foi avisada por e-mail.`)
      } catch (e) {
        toast.warning('A tarefa foi repassada, mas o aviso por e-mail não saiu.', {
          description: e instanceof Error ? e.message : undefined,
        })
      }
    }, 'Tarefa repassada.')

  const fecharSeDeuCerto = async (operacao: () => Promise<unknown>, sucesso: string) => {
    if (await executar(operacao, sucesso)) onFechar()
  }

  const arquivar = (restaurar: boolean) =>
    fecharSeDeuCerto(
      () => (restaurar ? restaurarTarefa : arquivarTarefa)(tarefa.id),
      restaurar ? 'Tarefa restaurada.' : 'Tarefa arquivada.',
    )

  const mover = (acao: Acao) =>
    fecharSeDeuCerto(
      () =>
        moverTarefa(tarefa.id, acao, {
          responsavelId: acao === 'aprovar_pedido' ? responsavelEscolhido : undefined,
          texto,
        }),
      feito[acao],
    )

  const clicar = (acao: Acao) => {
    if (acao === 'recusar_pedido') setTela('recusar')
    else if (acao === 'devolver') setTela('devolver')
    else mover(acao)
  }

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    if (await executar(() => editarTarefa(tarefa.id, rascunho), 'Tarefa atualizada.')) {
      setResponsavelEscolhido(rascunho.responsavelId ?? '')
      setTela('ver')
    }
  }

  const campo = (titulo: string, valor: string, destaque = false) => (
    <div>
      <dt className="text-xs text-muted-foreground">{titulo}</dt>
      <dd className={cn('text-sm font-medium text-navy', destaque && 'text-red-700')}>{valor}</dd>
    </div>
  )

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl p-5 sm:p-6">
        <DialogHeader className="pr-6 text-left">
          <DialogDescription className="text-xs font-bold uppercase tracking-wider text-gold-dark">
            {status}
          </DialogDescription>
          <DialogTitle className="leading-snug text-navy">
            {tela === 'editar' ? 'Editar tarefa' : tarefa.titulo}
          </DialogTitle>
        </DialogHeader>

        {tela === 'editar' ? (
          <form onSubmit={salvar} className="space-y-4">
            <CamposTarefa valor={rascunho} onMudar={(v) => setRascunho({ ...rascunho, ...v })} />
            <p className="text-xs text-muted-foreground">Para trocar o responsável, use "Repassar" no cartão.</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setTela('ver')}>
                Cancelar
              </Button>
              <Button type="submit" variant="hero" disabled={ocupado}>
                Salvar
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {tarefa.descricao && <p className="whitespace-pre-wrap text-sm text-navy-light">{tarefa.descricao}</p>}

            {tarefa.motivoRecusa && (
              <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
                <strong>Motivo da recusa:</strong> {tarefa.motivoRecusa}
              </p>
            )}
            {tarefa.comentarioRevisao && (
              <p className="rounded-xl bg-gold/15 p-3 text-sm text-navy">
                <strong>Devolvida para ajustes:</strong> {tarefa.comentarioRevisao}
              </p>
            )}

            <dl className="grid grid-cols-2 gap-3 rounded-xl bg-cream p-4">
              {campo('Responsável', nome(tarefa.responsavelId))}
              {campo('Área', nomeArea(tarefa.area))}
              {campo('Criada por', nome(tarefa.criadorId))}
              {tarefa.repassadaPorId &&
                campo(
                  'Repassada por',
                  `${nome(tarefa.repassadaPorId)}${tarefa.repassadaEm ? ` · ${formatDateBR(tarefa.repassadaEm)}` : ''}`,
                )}
              {campo(
                'Prazo',
                tarefa.prazo
                  ? `${formatDateBR(tarefa.prazo)}${situacaoPrazo === 'ok' ? '' : ` · ${rotuloDoPrazo(tarefa)}`}`
                  : 'Sem prazo',
                situacaoPrazo === 'vencida' || situacaoPrazo === 'hoje',
              )}
              {campo('Prioridade', NOME_PRIORIDADE[tarefa.prioridade])}
              {campo(
                'Quem aprova a entrega',
                !tarefa.responsavelId
                  ? 'Definido na aprovação'
                  : passaPorRevisao
                    ? revisores.map(nome).join(', ') || 'Presidência ou admin'
                    : 'Sem revisão',
              )}
            </dl>

            {tela === 'ver' && acoes.includes('aprovar_pedido') && (
              <div className="space-y-1.5">
                <Label htmlFor="aprovar-responsavel">Quem vai fazer?</Label>
                <Select value={responsavelEscolhido} onValueChange={setResponsavelEscolhido}>
                  <SelectTrigger id="aprovar-responsavel">
                    <SelectValue placeholder={`Escolha alguém de ${nomeArea(tarefa.area)}`} />
                  </SelectTrigger>
                  <SelectContent>
                    {candidatos.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {(tela === 'recusar' || tela === 'devolver') && (
              <div className="space-y-1.5">
                <Label htmlFor="texto">
                  {tela === 'recusar' ? 'Motivo da recusa' : 'O que precisa ajustar? (opcional)'}
                </Label>
                <Textarea id="texto" autoFocus maxLength={2000} value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} />
                <div className="flex justify-end gap-2 pt-1">
                  <Button variant="outline" onClick={() => setTela('ver')}>
                    Cancelar
                  </Button>
                  <Button disabled={ocupado} onClick={() => mover(tela === 'recusar' ? 'recusar_pedido' : 'devolver')}>
                    {tela === 'recusar' ? 'Recusar pedido' : 'Devolver'}
                  </Button>
                </div>
              </div>
            )}

            {tela === 'repassar' && (
              <div className="space-y-3 rounded-xl border border-navy/10 p-3">
                <div className="space-y-1.5">
                  <Label htmlFor="repassar-para">Repassar para</Label>
                  <Select value={novoResponsavel} onValueChange={setNovoResponsavel}>
                    <SelectTrigger id="repassar-para">
                      <SelectValue placeholder="Escolha a pessoa" />
                    </SelectTrigger>
                    <SelectContent>
                      {paraRepasse.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="repassar-texto">Recado (opcional)</Label>
                  <Textarea id="repassar-texto" maxLength={2000} value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} />
                </div>
                <Label className="flex items-center gap-2 font-normal">
                  <Checkbox checked={avisarRepasse} onCheckedChange={(v) => setAvisarRepasse(v === true)} />
                  Avisar a pessoa por e-mail
                </Label>
                {tarefa.status === 'revisao' && (
                  <p className="text-xs text-muted-foreground">
                    A entrega em revisão era de outra pessoa: a tarefa volta para "A fazer".
                  </p>
                )}
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setTela('ver')}>
                    Cancelar
                  </Button>
                  <Button
                    variant="hero"
                    disabled={ocupado || !novoResponsavel}
                    onClick={repassar}
                  >
                    Repassar
                  </Button>
                </div>
              </div>
            )}

            {tela === 'excluir' && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 p-3">
                <p className="text-sm text-red-800">Excluir de vez? Para só tirar do quadro, use Arquivar.</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setTela('ver')}>
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={ocupado}
                    onClick={() => fecharSeDeuCerto(() => excluirTarefa(tarefa.id), 'Tarefa excluída.')}
                  >
                    Excluir
                  </Button>
                </div>
              </div>
            )}

            {tela === 'ver' && (
              <>
                {acoes.length > 0 && (
                  <div className="flex flex-col gap-2 sm:flex-row-reverse">
                    {acoes.map((acao) => (
                      <Button
                        key={acao}
                        variant={secundarias.includes(acao) ? 'outline' : 'hero'}
                        disabled={ocupado}
                        onClick={() => clicar(acao)}
                      >
                        {rotulo[acao]}
                      </Button>
                    ))}
                  </div>
                )}
                {tarefa.status === 'pendente' && acoes.length > 0 && tarefa.criadorId === usuario.id && (
                  <p className="text-sm text-muted-foreground">
                    Aguardando {quemAprovaPedido(tarefa.area, tarefa.criadorId, pessoas)} aprovar.
                  </p>
                )}
                {motivos.length > 0 && (
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {motivos.map((motivo) => (
                      <li key={motivo}>{motivo}</li>
                    ))}
                  </ul>
                )}
                {(!semEdicao || !semRemocao || paraRepasse.length > 0 || mostraAviso) && (
                  <div className="flex flex-wrap items-center gap-1 border-t border-navy/10 pt-3">
                    {!semEdicao && (
                      <Button size="sm" variant="ghost" onClick={editar}>
                        <Pencil /> Editar
                      </Button>
                    )}
                    {paraRepasse.length > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setNovoResponsavel('')
                          setTexto('')
                          setTela('repassar')
                        }}
                      >
                        <Repeat /> Repassar
                      </Button>
                    )}
                    {mostraAviso && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={ocupado || avisando || !consultaAviso?.pode}
                        aria-describedby={consultaAviso && !consultaAviso.pode ? 'motivo-aviso' : undefined}
                        onClick={avisarAgora}
                      >
                        <Mail /> {avisando ? 'Enviando...' : 'Avisar por e-mail'}
                      </Button>
                    )}
                    {!semRemocao && (
                      <>
                        <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => arquivar(Boolean(tarefa.arquivada))}>
                          {tarefa.arquivada ? <ArchiveRestore /> : <Archive />}
                          {tarefa.arquivada ? 'Restaurar' : 'Arquivar'}
                        </Button>
                        <Button size="sm" variant="ghost" className="ml-auto text-red-700" onClick={() => setTela('excluir')}>
                          <Trash2 /> Excluir
                        </Button>
                      </>
                    )}
                  </div>
                )}
                {mostraAviso && consultaAviso && !consultaAviso.pode && consultaAviso.motivo && (
                  <p id="motivo-aviso" className="text-xs text-muted-foreground">
                    Aviso por e-mail indisponível: {consultaAviso.motivo}.
                  </p>
                )}
                <HistoricoTarefa key={versaoHistorico} tarefaId={tarefa.id} pessoas={pessoas} />
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

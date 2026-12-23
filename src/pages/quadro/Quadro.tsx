/**
 * Quadro de tarefas (/quadro). Lê do banco novo e grava pelas funções dele.
 */
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Archive, CalendarClock, Plus, UserCog } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  acaoParaColuna,
  acessaQuadro,
  ehDiretor,
  ehGestorGeral,
  esperandoPor,
  filtroInicial,
  meuTime,
  motivoColuna,
  pessoasDaArea,
  podeCriar,
  tarefasDoQuadro,
  veColunaPendentes,
  AREAS,
  COLUNAS,
  NOME_AREA,
  type Area,
  type ColunaId,
  type Destino,
  type Filtro,
  type Pessoa,
  type Tarefa,
} from '@/lib/permissoesTarefas'
import { avisarPorEmail, criarTarefas, moverTarefa, podeGerenciarCargos, type DadosDaTarefa } from '@/lib/quadro'
import { meusPrazosProximos, ordenar, passaNoPrazo, type FiltroDePrazo, type OrdemDoQuadro } from '@/lib/prazos'
import { useAuth } from '@/hooks/useAuth'
import { useQuadro, type Executar } from '@/hooks/useQuadro'
import { cn } from '@/lib/utils'
import { Aviso, Carregando } from './Aviso'
import { CabecalhoInterno } from './CabecalhoInterno'
import { CartaoTarefa } from './CartaoTarefa'
import { ModalNovaTarefa } from './ModalNovaTarefa'
import { ModalTarefa } from './ModalTarefa'

const colunaDe = (t: Tarefa): ColunaId => (t.status === 'recusada' ? 'pendente' : t.status)

export default function Quadro() {
  const { user, profile } = useAuth()
  const { dados, error, ocupado, executar, refetch } = useQuadro()
  const usuario = dados?.pessoas.find((p) => p.id === user?.id)
  const gerenciaCargos = podeGerenciarCargos(
    profile?.is_admin ?? false,
    dados?.cargos.filter((c) => c.pessoa_id === user?.id) ?? [],
  )

  useEffect(() => {
    document.title = 'Tarefas · LIDA'
  }, [])

  return (
    <div className="min-h-screen bg-cream pb-24">
      <CabecalhoInterno titulo="Tarefas" subtitulo={usuario?.nome}>
        {gerenciaCargos && (
          <Button asChild variant="ghost" size="sm" className="text-cream hover:bg-white/10 hover:text-cream">
            <Link to="/quadro/pessoas">
              <UserCog /> Pessoas e cargos
            </Link>
          </Button>
        )}
      </CabecalhoInterno>

      {error && (
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-2 px-4 pt-4 lg:px-6" role="alert">
          <p className="text-sm text-red-800">{error}</p>
          <Button size="sm" variant="outline" onClick={refetch}>
            Tentar de novo
          </Button>
        </div>
      )}

      {!dados || !user ? (
        !error && <Carregando />
      ) : !usuario || !acessaQuadro(usuario) ? (
        <Aviso titulo="Sem acesso ao quadro" texto="O quadro de tarefas é da diretoria e dos colaboradores.">
          {gerenciaCargos && (
            <Button asChild variant="hero">
              <Link to="/quadro/pessoas">Cadastrar cargos</Link>
            </Button>
          )}
        </Aviso>
      ) : (
        <Painel usuario={usuario} pessoas={dados.pessoas} tarefas={dados.tarefas} executar={executar} ocupado={ocupado} />
      )}
    </div>
  )
}

interface PainelProps {
  usuario: Pessoa
  pessoas: Pessoa[]
  tarefas: Tarefa[]
  executar: Executar
  ocupado: boolean
}

function Painel({ usuario, pessoas, tarefas, executar, ocupado }: PainelProps) {
  const [filtro, setFiltro] = useState<Filtro>(() => filtroInicial(usuario))
  const [soEsperando, setSoEsperando] = useState(false)
  const [verArquivadas, setVerArquivadas] = useState(false)
  const [soPrazos, setSoPrazos] = useState(false)
  const [prazo, setPrazo] = useState<FiltroDePrazo>('todos')
  const [ordem, setOrdem] = useState<OrdemDoQuadro>('recentes')
  const [colunaAtiva, setColunaAtiva] = useState<ColunaId>('a_fazer')
  // TAR-07: o link do e-mail abre o cartão (/quadro?tarefa=ID)
  const [parametros, setParametros] = useSearchParams()
  const [abertaId, setAbertaId] = useState<string | null>(() => parametros.get('tarefa'))
  const [criando, setCriando] = useState(false)
  const [arrastandoId, setArrastandoId] = useState<string | null>(null)
  const abas = useRef<HTMLElement>(null)

  // No celular, mantém a aba da coluna atual à vista.
  useEffect(() => {
    const barra = abas.current
    const ativa = barra?.querySelector('[aria-pressed="true"]')
    if (!barra || !ativa) return
    const a = ativa.getBoundingClientRect()
    const b = barra.getBoundingClientRect()
    if (a.left < b.left || a.right > b.right) barra.scrollLeft += a.left - b.left - 16
  }, [colunaAtiva])

  const esperando = esperandoPor(usuario, tarefas, pessoas)
  const mostrandoEsperando = soEsperando && esperando.length > 0
  // O que a pessoa mesma precisa entregar logo: vale para qualquer cargo, independe do filtro.
  const meusPrazos = meusPrazosProximos(usuario.id, tarefasDoQuadro(usuario, tarefas, { tipo: 'minhas' }, pessoas))
  const mostrandoPrazos = soPrazos && meusPrazos.length > 0
  const arquivadas = tarefasDoQuadro(usuario, tarefas, filtro, pessoas, { arquivadas: true })
  const base = mostrandoEsperando
    ? esperando
    : mostrandoPrazos
      ? meusPrazos
      : verArquivadas
        ? arquivadas
        : tarefasDoQuadro(usuario, tarefas, filtro, pessoas)
  const visiveis = ordenar(
    base.filter((t) => passaNoPrazo(t, prazo)),
    mostrandoPrazos ? 'prazo' : ordem,
  )
  const colunas = COLUNAS.filter((c) => c.id !== 'pendente' || veColunaPendentes(usuario))
  const daColuna = (id: ColunaId) => visiveis.filter((t) => colunaDe(t) === id)
  const aberta = tarefas.find((t) => t.id === abertaId)
  const arrastando = tarefas.find((t) => t.id === arrastandoId)

  const alternarEsperando = () => {
    if (!mostrandoEsperando) {
      const primeira = colunas.find((c) => esperando.some((t) => colunaDe(t) === c.id))
      if (primeira) setColunaAtiva(primeira.id)
    }
    setSoEsperando(!mostrandoEsperando)
    setVerArquivadas(false)
    setSoPrazos(false)
  }

  const alternarPrazos = () => {
    if (!mostrandoPrazos) {
      const primeira = colunas.find((c) => meusPrazos.some((t) => colunaDe(t) === c.id))
      if (primeira) setColunaAtiva(primeira.id)
    }
    setSoPrazos(!mostrandoPrazos)
    setSoEsperando(false)
    setVerArquivadas(false)
  }

  const alternarArquivadas = () => {
    if (!verArquivadas) {
      const primeira = colunas.find((c) => arquivadas.some((t) => colunaDe(t) === c.id))
      if (primeira) setColunaAtiva(primeira.id)
    }
    setVerArquivadas(!verArquivadas)
    setSoPrazos(false)
  }

  /** TAR-07: avisa por e-mail quem recebeu cartão novo (um por vez). Falha no aviso não desfaz a criação. */
  const avisarNovas = async (novas: Tarefa[]) => {
    const alvo = novas.filter((t) => t.status !== 'pendente' && t.responsavelId && t.responsavelId !== usuario.id)
    let enviados = 0
    let primeiroErro = ''
    for (const t of alvo) {
      try {
        await avisarPorEmail(t.id)
        enviados++
      } catch (e) {
        primeiroErro ||= e instanceof Error ? e.message : 'Erro ao enviar.'
      }
    }
    if (enviados) toast.success(enviados === 1 ? 'Aviso enviado por e-mail.' : `${enviados} avisos enviados por e-mail.`)
    if (primeiroErro) {
      toast.warning(`${alvo.length - enviados} aviso(s) por e-mail não saíram.`, { description: primeiroErro })
    }
  }

  const criar = async (destino: Destino, dadosNovos: DadosDaTarefa, pedirAprovacao: boolean, avisar = false) => {
    let novas: Tarefa[] = []
    const deuCerto = await executar(async () => {
      novas = await criarTarefas(destino, dadosNovos, pedirAprovacao)
    })
    if (!deuCerto || !novas.length) return
    setCriando(false)
    setSoEsperando(false)
    setVerArquivadas(false)
    setSoPrazos(false)
    setPrazo('todos')
    setColunaAtiva(colunaDe(novas[0]))
    const foraDoFiltro = tarefasDoQuadro(usuario, novas, filtro, pessoas).length < novas.length
    const confirmacao =
      novas[0].status === 'pendente'
        ? 'Pedido enviado.'
        : novas.length > 1
          ? `${novas.length} cartões criados.`
          : 'Tarefa criada.'
    toast.success(confirmacao, {
      description: foraDoFiltro ? 'Há cartão fora do filtro atual. Troque o filtro para ver.' : undefined,
    })
    if (avisar) void avisarNovas(novas)
  }

  const soltar = (e: DragEvent, coluna: ColunaId) => {
    e.preventDefault()
    setArrastandoId(null)
    if (!arrastando || colunaDe(arrastando) === coluna) return
    const acao = acaoParaColuna(usuario, arrastando, coluna, pessoas)
    if (!acao) {
      toast.error(motivoColuna(usuario, arrastando, coluna, pessoas))
      return
    }
    // Aprovar pedido pede o responsável: abre o cartão.
    if (acao === 'aprovar_pedido') {
      setAbertaId(arrastando.id)
      return
    }
    executar(() => moverTarefa(arrastando.id, acao))
  }

  return (
    <>
      <main className="mx-auto max-w-[1500px] px-4 py-5 lg:px-6">
        <div className="flex flex-wrap items-center gap-2">
          {mostrandoEsperando ? (
            <p className="text-sm font-semibold text-navy">Mostrando só o que depende de você.</p>
          ) : mostrandoPrazos ? (
            <p className="text-sm font-semibold text-navy">Suas tarefas vencidas ou que vencem em até 7 dias.</p>
          ) : (
            <Filtros usuario={usuario} pessoas={pessoas} filtro={filtro} onMudar={setFiltro} />
          )}
          {esperando.length > 0 && (
            <button
              type="button"
              onClick={alternarEsperando}
              aria-pressed={mostrandoEsperando}
              className={cn(
                'h-10 rounded-full border border-gold-dark px-4 text-sm font-semibold transition',
                mostrandoEsperando ? 'bg-navy text-cream' : 'bg-gold/15 text-navy hover:bg-gold/30',
              )}
            >
              {mostrandoEsperando ? 'Voltar ao quadro' : `Esperando você: ${esperando.length}`}
            </button>
          )}
          {meusPrazos.length > 0 && !mostrandoEsperando && (
            <button
              type="button"
              onClick={alternarPrazos}
              aria-pressed={mostrandoPrazos}
              className={cn(
                'flex h-10 items-center gap-2 rounded-full border border-navy/20 px-4 text-sm font-semibold transition',
                mostrandoPrazos ? 'bg-navy text-cream' : 'bg-white text-navy hover:bg-navy/5',
              )}
            >
              <CalendarClock className="h-4 w-4" />
              {mostrandoPrazos ? 'Voltar ao quadro' : `Meus prazos: ${meusPrazos.length}`}
            </button>
          )}
          {(verArquivadas || arquivadas.length > 0) && !mostrandoEsperando && !mostrandoPrazos && (
            <button
              type="button"
              onClick={alternarArquivadas}
              aria-pressed={verArquivadas}
              className={cn(
                'flex h-10 items-center gap-2 rounded-full border border-navy/20 px-4 text-sm font-semibold transition',
                verArquivadas ? 'bg-navy text-cream' : 'bg-white text-navy hover:bg-navy/5',
              )}
            >
              <Archive className="h-4 w-4" />
              {verArquivadas ? 'Voltar ao quadro' : `Arquivadas: ${arquivadas.length}`}
            </button>
          )}
          {podeCriar(usuario) && (
            <Button variant="hero" onClick={() => setCriando(true)} className="ml-auto">
              <Plus /> Nova tarefa
            </Button>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Select value={prazo} onValueChange={(v) => setPrazo(v as FiltroDePrazo)}>
            <SelectTrigger aria-label="Filtrar por prazo" className="h-9 w-[calc(50%-0.25rem)] bg-white text-sm sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Qualquer prazo</SelectItem>
              <SelectItem value="vencidas">Vencidas</SelectItem>
              <SelectItem value="semana">Vencidas e próximos 7 dias</SelectItem>
              <SelectItem value="sem_prazo">Sem prazo</SelectItem>
            </SelectContent>
          </Select>
          <Select value={ordem} onValueChange={(v) => setOrdem(v as OrdemDoQuadro)} disabled={mostrandoPrazos}>
            <SelectTrigger aria-label="Ordenar cartões" className="h-9 w-[calc(50%-0.25rem)] bg-white text-sm sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recentes">Mais recentes</SelectItem>
              <SelectItem value="prazo">Prazo mais próximo</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* No celular: uma coluna por vez */}
        <nav
          ref={abas}
          className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden"
          aria-label="Colunas"
        >
          {colunas.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setColunaAtiva(c.id)}
              aria-pressed={colunaAtiva === c.id}
              className={cn(
                'shrink-0 rounded-full border px-3.5 py-2 text-sm font-medium',
                colunaAtiva === c.id ? 'border-navy bg-navy text-cream' : 'border-navy/15 bg-white text-navy',
              )}
            >
              {c.curto} <span className="opacity-60">{daColuna(c.id).length}</span>
            </button>
          ))}
        </nav>

        <div className="mt-3 md:mt-5 md:flex md:gap-3 md:overflow-x-auto md:pb-3 lg:gap-2.5">
          {colunas.map((c) => {
            const lista = daColuna(c.id)
            const aceita = arrastando ? Boolean(acaoParaColuna(usuario, arrastando, c.id, pessoas)) : false
            return (
              <section
                key={c.id}
                aria-label={c.titulo}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => soltar(e, c.id)}
                className={cn(
                  // A partir de 1024px as cinco colunas dividem a largura, sem rolagem lateral.
                  'rounded-2xl md:block md:min-w-[200px] md:flex-1 md:bg-navy/[0.04] md:p-2.5 lg:min-w-0 lg:basis-0',
                  colunaAtiva !== c.id && 'hidden',
                  aceita && 'md:bg-gold/20 md:ring-2 md:ring-gold',
                )}
              >
                <h2 className="mb-2.5 hidden min-h-[2.5rem] items-start justify-between gap-2 px-1 text-sm font-bold text-navy md:flex">
                  {c.titulo}
                  <span className="font-medium text-muted-foreground">{lista.length}</span>
                </h2>
                <div className="space-y-2.5">
                  {lista.map((t) => (
                    <CartaoTarefa
                      key={t.id}
                      tarefa={t}
                      responsavel={pessoas.find((p) => p.id === t.responsavelId)}
                      criador={pessoas.find((p) => p.id === t.criadorId)}
                      repassou={pessoas.find((p) => p.id === t.repassadaPorId)}
                      esperaPorMim={esperando.some((e) => e.id === t.id)}
                      onAbrir={() => setAbertaId(t.id)}
                      onArrastar={() => setArrastandoId(t.id)}
                      onSoltar={() => setArrastandoId(null)}
                    />
                  ))}
                  {!lista.length && <p className="py-6 text-center text-sm text-muted-foreground">Nada aqui.</p>}
                </div>
              </section>
            )
          })}
        </div>
      </main>

      {aberta && (
        <ModalTarefa
          key={aberta.id}
          tarefa={aberta}
          usuario={usuario}
          pessoas={pessoas}
          executar={executar}
          ocupado={ocupado}
          onFechar={() => {
            setAbertaId(null)
            if (parametros.has('tarefa')) setParametros({}, { replace: true })
          }}
        />
      )}
      {criando && (
        <ModalNovaTarefa
          usuario={usuario}
          pessoas={pessoas}
          onCriar={criar}
          ocupado={ocupado}
          onFechar={() => setCriando(false)}
        />
      )}
    </>
  )
}

interface FiltrosProps {
  usuario: Pessoa
  pessoas: Pessoa[]
  filtro: Filtro
  onMudar: (filtro: Filtro) => void
}

const TODOS = 'todos'

function Filtros({ usuario, pessoas, filtro, onMudar }: FiltrosProps) {
  if (ehGestorGeral(usuario) && filtro.tipo === 'geral') {
    const comTarefa = filtro.area ? pessoasDaArea(pessoas, filtro.area) : pessoas.filter(acessaQuadro)
    return (
      <>
        <Select
          value={filtro.area ?? TODOS}
          onValueChange={(v) => onMudar({ tipo: 'geral', area: v === TODOS ? null : (v as Area), pessoaId: null })}
        >
          <SelectTrigger aria-label="Filtrar por área" className="w-[calc(50%-0.25rem)] bg-white sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todas as áreas</SelectItem>
            {AREAS.map((a) => (
              <SelectItem key={a} value={a}>
                {NOME_AREA[a]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filtro.pessoaId ?? TODOS}
          onValueChange={(v) => onMudar({ ...filtro, pessoaId: v === TODOS ? null : v })}
        >
          <SelectTrigger aria-label="Filtrar por pessoa" className="w-[calc(50%-0.25rem)] bg-white sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={TODOS}>Todas as pessoas</SelectItem>
            {comTarefa.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </>
    )
  }

  if (!ehDiretor(usuario)) {
    return (
      <p className="text-sm text-muted-foreground">
        <span className="font-semibold text-navy">Suas tarefas.</span> Quem cria é a direção, a presidência ou o admin.
      </p>
    )
  }

  const valor = filtro.tipo === 'pessoa_do_time' ? `pessoa:${filtro.pessoaId}` : filtro.tipo
  return (
    <Select
      value={valor}
      onValueChange={(v) =>
        onMudar(
          v.startsWith('pessoa:')
            ? { tipo: 'pessoa_do_time', pessoaId: v.slice('pessoa:'.length) }
            : ({ tipo: v } as Filtro),
        )
      }
    >
      <SelectTrigger aria-label="Filtrar tarefas" className="w-full bg-white sm:w-56">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="minha_area">Minha área</SelectItem>
        <SelectItem value="minhas">Só as minhas</SelectItem>
        <SelectItem value="meu_time">Meu time</SelectItem>
        {meuTime(usuario, pessoas).map((p) => (
          <SelectItem key={p.id} value={`pessoa:${p.id}`}>
            Só de {p.nome}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

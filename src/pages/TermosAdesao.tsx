/**
 * Termos de adesão (/termos-de-adesao): quem já entregou o termo assinado e quem falta, por turma.
 * O termo fica no Drive privado; o site guarda só o link e o estado.
 * Vê e edita: Administrativo, presidente e admin. Quem garante isso é a RLS (supabase/SISTEMA_NOVO_BANCO.md).
 */
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Check, ClipboardCopy, ExternalLink, Search, ShieldAlert, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/hooks/useAuth'
import { useCargos } from '@/hooks/useCargos'
import { useTermos } from '@/hooks/useTermos'
import {
  NOME_DO_ESTADO,
  contar,
  dataBR,
  dataHoraCurta,
  filtrar,
  podeGerirTermos,
  textoDePendentes,
  turmasDosTermos,
  validarLinkTermo,
  validarMotivo,
  type EstadoTermo,
  type Termo,
} from '@/lib/termos'
import { Aviso, Carregando } from './quadro/Aviso'
import { CabecalhoInterno } from './quadro/CabecalhoInterno'

const COR: Record<EstadoTermo, string> = {
  pendente: 'bg-gold/15 text-gold-dark',
  entregue: 'bg-navy/10 text-navy',
  dispensado: 'bg-navy-light/10 text-navy-light',
}

function Linha({ termo, onRegistrar }: { termo: Termo; onRegistrar: (n: EstadoTermo, c?: { link?: string; motivo?: string }) => Promise<string | null> }) {
  const [modo, setModo] = useState<null | 'entregar' | 'dispensar'>(null)
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  const abrir = (m: 'entregar' | 'dispensar') => {
    setModo(m)
    setTexto('')
    setErro(null)
  }
  const gravar = async (novo: EstadoTermo, campos?: { link?: string; motivo?: string }) => {
    setSalvando(true)
    const msg = await onRegistrar(novo, campos)
    setSalvando(false)
    if (msg) {
      setErro(msg)
      toast.error(msg)
    } else {
      setModo(null)
    }
  }
  const confirmar = () => {
    const r = modo === 'entregar' ? validarLinkTermo(texto) : validarMotivo(texto)
    if (r.ok === false) return setErro(r.motivo)
    setErro(null)
    void gravar(modo === 'entregar' ? 'entregue' : 'dispensado', modo === 'entregar' ? { link: r.valor } : { motivo: r.valor })
  }

  const rodape = [
    termo.estado === 'entregue' && termo.entregue_em ? `Entregue em ${dataBR(termo.entregue_em)}` : null,
    termo.estado === 'dispensado' && termo.dispensa_motivo ? `Motivo: ${termo.dispensa_motivo}` : null,
    termo.atualizado_em ? `Alterado${termo.atualizado_por ? ` por ${termo.atualizado_por}` : ''} em ${dataHoraCurta(termo.atualizado_em)}` : null,
  ].filter(Boolean)

  return (
    <li className="rounded-lg border border-gold/20 bg-white p-3 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 break-words font-medium text-navy">{termo.nome}</p>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${COR[termo.estado]}`}>{NOME_DO_ESTADO[termo.estado]}</span>
      </div>
      {rodape.length > 0 && <p className="mt-1 text-xs text-navy-light">{rodape.join(' · ')}</p>}
      {termo.estado === 'entregue' && !termo.link_termo && <p className="mt-1 text-xs text-navy-light">Sem link registrado.</p>}

      {modo === null && (
        <div className="mt-2 flex flex-wrap gap-2">
          {termo.estado === 'entregue' && termo.link_termo && (
            <Button asChild size="sm" variant="outline" className="h-10">
              <a href={termo.link_termo} target="_blank" rel="noopener noreferrer" aria-label={`Abrir o termo de ${termo.nome}`}>
                <ExternalLink /> Abrir
              </a>
            </Button>
          )}
          {termo.estado !== 'entregue' && (
            <Button size="sm" className="h-10" onClick={() => abrir('entregar')} aria-label={`Marcar entregue: ${termo.nome}`}>
              <Check /> Marcar entregue
            </Button>
          )}
          {termo.estado === 'entregue' && (
            <Button size="sm" variant="ghost" className="h-10" onClick={() => abrir('entregar')} aria-label={`Trocar o link: ${termo.nome}`}>
              Trocar link
            </Button>
          )}
          {termo.estado !== 'dispensado' && (
            <Button size="sm" variant="ghost" className="h-10" onClick={() => abrir('dispensar')} aria-label={`Dispensar: ${termo.nome}`}>
              Dispensar
            </Button>
          )}
          {termo.estado !== 'pendente' && (
            <Button size="sm" variant="ghost" className="h-10" disabled={salvando} onClick={() => void gravar('pendente')} aria-label={`Voltar para pendente: ${termo.nome}`}>
              <Undo2 /> Voltar a pendente
            </Button>
          )}
        </div>
      )}

      {modo !== null && (
        <div className="mt-2 space-y-2">
          <label className="block text-xs font-medium text-navy-light">
            {modo === 'entregar' ? 'Link do termo no Drive (pasta restrita)' : 'Motivo da dispensa'}
            <Input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={modo === 'entregar' ? 'https://drive.google.com/...' : 'Ex.: veterano com termo de 2026.1'}
              inputMode={modo === 'entregar' ? 'url' : 'text'}
              className="mt-1 h-11"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && confirmar()}
            />
          </label>
          {erro && (
            <p className="text-xs text-navy" role="alert">
              {erro}
            </p>
          )}
          <div className="flex gap-2">
            <Button size="sm" className="h-10" disabled={salvando} onClick={confirmar}>
              Salvar
            </Button>
            <Button size="sm" variant="ghost" className="h-10" onClick={() => setModo(null)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

export default function TermosAdesao() {
  const { user, profile } = useAuth()
  const { cargos, loading: carregandoCargos } = useCargos(user?.id)
  const pode = podeGerirTermos(profile?.is_admin ?? false, cargos)
  const { termos, loading, error, registrar, refetch } = useTermos(pode)

  const [turma, setTurma] = useState<string>('')
  const [estado, setEstado] = useState<EstadoTermo | 'todos'>('todos')
  const [busca, setBusca] = useState('')

  useEffect(() => {
    document.title = 'Termos · LIDA'
  }, [])

  const turmas = useMemo(() => turmasDosTermos(termos), [termos])
  const turmaAtual = turma && turmas.some((t) => t.id === turma) ? turma : (turmas[0]?.id ?? 'todas')
  const daTurma = useMemo(() => filtrar(termos, { turma: turmaAtual, estado: 'todos', busca: '' }), [termos, turmaAtual])
  const c = contar(daTurma)
  const visiveis = useMemo(() => filtrar(termos, { turma: turmaAtual, estado, busca }), [termos, turmaAtual, estado, busca])
  const rotulo = turmas.find((t) => t.id === turmaAtual)?.rotulo ?? 'todas as turmas'

  const copiar = async () => {
    const texto = textoDePendentes(daTurma, rotulo)
    try {
      await navigator.clipboard.writeText(texto)
      toast.success('Lista de pendentes copiada.')
    } catch {
      toast.error('Não foi possível copiar. Tente de novo.')
    }
  }

  const FILTROS: { id: EstadoTermo | 'todos'; nome: string; n: number }[] = [
    { id: 'todos', nome: 'Todos', n: c.total },
    { id: 'pendente', nome: 'Pendentes', n: c.pendente },
    { id: 'entregue', nome: 'Entregues', n: c.entregue },
    { id: 'dispensado', nome: 'Dispensados', n: c.dispensado },
  ]

  return (
    <div className="min-h-screen bg-cream pb-28">
      <CabecalhoInterno titulo="Termos de adesão" subtitulo="Quem já entregou o termo assinado e quem falta." />

      <main className="mx-auto max-w-3xl px-3 py-4">
        {carregandoCargos || (pode && loading) ? (
          <Carregando />
        ) : !pode ? (
          <Aviso titulo="Acesso restrito" texto="Os termos são só do Administrativo, da presidência e do admin." />
        ) : error ? (
          <div className="space-y-2" role="alert">
            <p className="text-sm text-navy">Não foi possível carregar os termos. Se a atualização do banco (DOC-01a) ainda não foi aplicada, é por isso.</p>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              Tentar de novo
            </Button>
          </div>
        ) : termos.length === 0 ? (
          <Aviso titulo="Nenhuma pessoa ainda" texto="Quando houver aprovados no processo seletivo (turma publicada), eles aparecem aqui." />
        ) : (
          <>
            <div className="mb-3 flex gap-2 rounded-lg border border-gold/40 bg-gold/10 p-3 text-xs text-navy" role="note">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold-dark" />
              <p>
                <strong>O termo tem dados pessoais e assinatura.</strong> O site guarda só o link: o arquivo fica no Drive. Cole apenas links de uma{' '}
                <strong>pasta restrita</strong> (só pessoas autorizadas). Não use “Qualquer pessoa com o link”: o site não consegue conferir isso, então
                confira ao compartilhar.
              </p>
            </div>

            <div className="mb-3 flex flex-wrap items-end gap-3">
              <label className="text-xs font-medium text-navy-light">
                Turma
                <Select value={turmaAtual} onValueChange={setTurma}>
                  <SelectTrigger className="mt-1 h-11 w-full min-w-[14rem] bg-white" aria-label="Turma">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {turmas.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.rotulo} ({t.total})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <div className="relative min-w-[12rem] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-light" />
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome" aria-label="Buscar por nome" className="h-11 bg-white pl-9" />
              </div>
            </div>

            <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
              {FILTROS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={estado === f.id}
                  onClick={() => setEstado(f.id)}
                  className={`h-10 rounded-full border px-3 text-sm font-medium ${estado === f.id ? 'border-navy bg-navy text-cream' : 'border-gold/40 bg-white text-navy'}`}
                >
                  {f.nome} ({f.n})
                </button>
              ))}
            </div>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-navy" aria-live="polite">
                <strong>{c.entregue}</strong> {c.entregue === 1 ? 'entregue' : 'entregues'} · <strong>{c.pendente}</strong>{' '}
                {c.pendente === 1 ? 'pendente' : 'pendentes'}
                {c.dispensado > 0 && <> · {c.dispensado} {c.dispensado === 1 ? 'dispensado' : 'dispensados'}</>}
              </p>
              <Button size="sm" variant="outline" className="h-10" onClick={() => void copiar()} disabled={c.pendente === 0}>
                <ClipboardCopy /> Copiar pendentes
              </Button>
            </div>

            {visiveis.length === 0 ? (
              <p className="py-8 text-center text-sm text-navy-light">Ninguém com esse filtro.</p>
            ) : (
              <ul className="space-y-2">
                {visiveis.map((t) => (
                  <Linha key={t.aprovado_id} termo={t} onRegistrar={(n, campos) => registrar(t.aprovado_id, n, campos)} />
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  )
}

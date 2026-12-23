/** Uma reunião: pauta, ata, encaminhamentos, anexos e transcrição (/reunioes-internas/:id). */
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Archive, ArchiveRestore, ExternalLink, Lock, Pencil, Trash2 } from 'lucide-react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useAcessoReunioes } from '@/hooks/useAcessoReunioes'
import { usePessoasReuniao, useReunioesInternas } from '@/hooks/useReunioesInternas'
import { anexosValidos, apagarReuniao, arquivarReuniao, dataBR, encaminhamentosValidos, nomeDaPessoa } from '@/lib/reunioes'
import { Aviso, Carregando } from '../quadro/Aviso'
import { CabecalhoInterno } from '../quadro/CabecalhoInterno'
import { FormularioReuniao } from './FormularioReuniao'

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-navy/10 bg-white p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gold-dark">{titulo}</h2>
      <div className="mt-2">{children}</div>
    </section>
  )
}

const Texto = ({ valor }: { valor: string }) => (
  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-navy">{valor}</p>
)

export default function ReuniaoDetalhe() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { pode, loading: carregandoCargos } = useAcessoReunioes()
  const { reunioes, loading, error, refetch } = useReunioesInternas(pode.ver)
  const pessoas = usePessoasReuniao(pode.ver)
  const [editando, setEditando] = useState(false)
  const [apagando, setApagando] = useState(false)
  const r = reunioes?.find((x) => x.id === id)

  useEffect(() => {
    document.title = 'Reunião · LIDA'
  }, [])

  const arquivar = async (arquivar: boolean) => {
    if (!r) return
    try {
      await arquivarReuniao(r.id, arquivar)
      toast.success(arquivar ? 'Reunião arquivada.' : 'Reunião restaurada.')
      void refetch()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível concluir.')
    }
  }

  const apagar = async () => {
    if (!r) return
    try {
      await apagarReuniao(r.id)
      toast.success('Reunião apagada.')
      navegar('/reunioes-internas')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível apagar.')
    }
    setApagando(false)
  }

  const anexos = r ? anexosValidos(r.anexos) : []
  const encaminhamentos = r ? encaminhamentosValidos(r.encaminhamentos_lista) : []
  const nomes = r ? [...r.participantes_ids.map((id) => nomeDaPessoa(pessoas, id)), ...(r.participantes.trim() ? [r.participantes.trim()] : [])] : []

  return (
    <div className="min-h-screen bg-cream pb-24">
      <CabecalhoInterno titulo={r?.titulo ?? 'Reunião'} subtitulo={r ? dataBR(r.data) : undefined}>
        {r && pode.editar && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" className="text-cream hover:bg-white/10 hover:text-cream" onClick={() => setEditando(true)}>
              <Pencil /> Editar
            </Button>
            <Button variant="ghost" size="sm" className="text-cream hover:bg-white/10 hover:text-cream" onClick={() => arquivar(!r.arquivada_em)}>
              {r.arquivada_em ? <ArchiveRestore /> : <Archive />} {r.arquivada_em ? 'Restaurar' : 'Arquivar'}
            </Button>
            {pode.apagar && (
              <Button variant="ghost" size="sm" className="text-red-300 hover:bg-white/10 hover:text-red-200" onClick={() => setApagando(true)}>
                <Trash2 /> Apagar
              </Button>
            )}
          </div>
        )}
      </CabecalhoInterno>

      {carregandoCargos || loading ? (
        <Carregando />
      ) : !pode.ver ? (
        <Aviso titulo="Sem acesso às reuniões" texto="As atas e reuniões internas são da diretoria e dos colaboradores." />
      ) : error ? (
        <div className="mx-auto max-w-3xl px-4 pt-4" role="alert">
          <p className="text-sm text-red-800">{error}</p>
        </div>
      ) : !r ? (
        <Aviso titulo="Reunião não encontrada" texto="Ela não existe ou você não tem acesso a ela.">
          <Button asChild variant="outline"><Link to="/reunioes-internas">Voltar às reuniões</Link></Button>
        </Aviso>
      ) : (
        <main className="mx-auto max-w-3xl space-y-3 px-4 pt-5">
          <Link to="/reunioes-internas" className="text-sm text-navy-light hover:text-navy">← Todas as reuniões</Link>
          <div className="flex flex-wrap gap-2 text-xs">
            {r.restrita && (
              <span className="inline-flex items-center gap-1 rounded-full bg-navy/10 px-2 py-0.5 text-navy"><Lock className="h-3 w-3" /> Restrita à diretoria</span>
            )}
            {r.arquivada_em && <span className="rounded-full bg-gold/20 px-2 py-0.5 text-navy">Arquivada</span>}
          </div>
          {nomes.length > 0 && <Bloco titulo="Participantes"><Texto valor={nomes.join(', ')} /></Bloco>}
          {r.pauta && <Bloco titulo="Pauta"><Texto valor={r.pauta} /></Bloco>}
          {r.ata && <Bloco titulo="Ata"><Texto valor={r.ata} /></Bloco>}
          {(encaminhamentos.length > 0 || r.encaminhamentos.trim()) && (
            <Bloco titulo="Encaminhamentos">
              {encaminhamentos.length > 0 && (
                <ul className="space-y-2">
                  {encaminhamentos.map((e, i) => (
                    <li key={i} className="rounded-lg bg-cream p-3 text-sm text-navy">
                      <p className="font-medium">
                        {e.quem_id ? nomeDaPessoa(pessoas, e.quem_id) : e.quem_nome}
                        {e.ate_quando && <span className="ml-2 text-xs font-normal text-navy-light">até {dataBR(e.ate_quando)}</span>}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap break-words">{e.o_que}</p>
                    </li>
                  ))}
                </ul>
              )}
              {r.encaminhamentos.trim() && (
                <div className={encaminhamentos.length > 0 ? 'mt-3' : ''}>
                  {encaminhamentos.length > 0 && <p className="mb-1 text-xs text-navy-light">Texto antigo</p>}
                  <Texto valor={r.encaminhamentos} />
                </div>
              )}
            </Bloco>
          )}
          {anexos.length > 0 && (
            <Bloco titulo="Anexos">
              <ul className="space-y-1">
                {anexos.map((a, i) => (
                  <li key={`${a.url}-${i}`}>
                    <a href={a.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 break-all text-sm text-navy underline decoration-gold underline-offset-2 hover:text-gold-dark">
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" /> {a.titulo}
                    </a>
                  </li>
                ))}
              </ul>
            </Bloco>
          )}
          {r.transcricao && (
            <details className="rounded-xl border border-navy/10 bg-white p-4">
              <summary className="cursor-pointer text-sm font-semibold uppercase tracking-wide text-gold-dark">Transcrição</summary>
              <div className="mt-2"><Texto valor={r.transcricao} /></div>
            </details>
          )}
          {!nomes.length && !r.pauta && !r.ata && !r.encaminhamentos.trim() && !encaminhamentos.length && !r.transcricao && !anexos.length && (
            <p className="py-8 text-center text-sm text-navy-light">Esta reunião ainda não tem conteúdo.</p>
          )}
        </main>
      )}

      {editando && r && (
        <FormularioReuniao
          reuniao={r}
          onFechar={() => setEditando(false)}
          onSalvo={() => {
            setEditando(false)
            void refetch()
          }}
        />
      )}

      <AlertDialog open={apagando} onOpenChange={setApagando}>
        <AlertDialogContent className="w-[calc(100%-1.5rem)] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar esta reunião de vez?</AlertDialogTitle>
            <AlertDialogDescription>A ata, a transcrição e os links somem e não dá para desfazer. Para só tirar da lista, use Arquivar.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={apagar}>Apagar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

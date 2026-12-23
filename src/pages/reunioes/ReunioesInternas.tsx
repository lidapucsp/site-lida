/**
 * Reuniões internas e atas (/reunioes-internas). Lê direto da tabela; o banco decide o que cada cargo vê.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Archive, CalendarDays, Lock, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAcessoReunioes } from '@/hooks/useAcessoReunioes'
import { useReunioesInternas } from '@/hooks/useReunioesInternas'
import { dataBR, filtrarReunioes, trechoDaBusca } from '@/lib/reunioes'
import { Aviso, Carregando } from '../quadro/Aviso'
import { CabecalhoInterno } from '../quadro/CabecalhoInterno'
import { FormularioReuniao } from './FormularioReuniao'

export default function ReunioesInternas() {
  const { pode, loading: carregandoCargos } = useAcessoReunioes()
  const { reunioes, loading, error, refetch } = useReunioesInternas(pode.ver)
  const [busca, setBusca] = useState('')
  const [arquivadas, setArquivadas] = useState(false)
  const [criando, setCriando] = useState(false)

  useEffect(() => {
    document.title = 'Reuniões · LIDA'
  }, [])

  const lista = useMemo(() => filtrarReunioes(reunioes ?? [], busca, arquivadas), [reunioes, busca, arquivadas])
  const temArquivadas = (reunioes ?? []).some((r) => r.arquivada_em)

  return (
    <div className="min-h-screen bg-cream pb-24">
      <CabecalhoInterno titulo="Reuniões e atas">
        {pode.editar && (
          <Button variant="hero" size="sm" onClick={() => setCriando(true)}>
            <Plus /> Nova reunião
          </Button>
        )}
      </CabecalhoInterno>

      {carregandoCargos ? (
        <Carregando />
      ) : !pode.ver ? (
        <Aviso titulo="Sem acesso às reuniões" texto="As atas e reuniões internas são da diretoria e dos colaboradores." />
      ) : (
        <main className="mx-auto max-w-3xl px-4 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 basis-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-light" />
              <Input
                type="search"
                aria-label="Buscar reuniões"
                placeholder="Buscar por título ou texto"
                className="pl-9"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
            {(temArquivadas || arquivadas) && (
              <Button variant={arquivadas ? 'default' : 'outline'} size="sm" aria-pressed={arquivadas} onClick={() => setArquivadas((v) => !v)}>
                <Archive /> Arquivadas
              </Button>
            )}
          </div>

          {error && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2" role="alert">
              <p className="text-sm text-red-800">{error}</p>
              <Button size="sm" variant="outline" onClick={refetch}>Tentar de novo</Button>
            </div>
          )}

          {loading ? (
            <Carregando />
          ) : (
            <ul className="mt-4 space-y-2">
              {lista.map((r) => {
                const trecho = trechoDaBusca(r, busca)
                return (
                  <li key={r.id}>
                    <Link
                      to={`/reunioes-internas/${r.id}`}
                      className="block rounded-xl border border-navy/10 bg-white p-4 transition hover:border-gold/60 hover:shadow-sm"
                    >
                      <div className="flex items-center gap-2 text-xs text-navy-light">
                        <CalendarDays className="h-3.5 w-3.5" /> {dataBR(r.data)}
                        {r.restrita && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-navy/10 px-2 py-0.5 text-navy">
                            <Lock className="h-3 w-3" /> Diretoria
                          </span>
                        )}
                      </div>
                      <h2 className="mt-1 font-semibold text-navy">{r.titulo}</h2>
                      {trecho && <p className="mt-1 line-clamp-2 text-sm text-navy-light">{trecho}</p>}
                    </Link>
                  </li>
                )
              })}
              {!error && !lista.length && (
                <li className="py-12 text-center text-sm text-navy-light">
                  {busca ? 'Nenhuma reunião encontrada para essa busca.' : arquivadas ? 'Nenhuma reunião arquivada.' : 'Nenhuma reunião cadastrada ainda.'}
                </li>
              )}
            </ul>
          )}
        </main>
      )}

      {criando && (
        <FormularioReuniao
          onFechar={() => setCriando(false)}
          onSalvo={() => {
            setCriando(false)
            void refetch()
          }}
        />
      )}
    </div>
  )
}

/**
 * Pessoas e cargos (/quadro/pessoas): dar e tirar cargos das contas que já existem.
 * Só admin e presidência. Quem garante isso é a RLS de `pessoas_cargos`.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { KanbanSquare, X } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AREAS, NOME_AREA, type Area, type Pessoa } from '@/lib/permissoesTarefas'
import { darCargo, podeGerenciarAdmin, podeGerenciarCargos, tirarCargo, type Cargo, type TipoDeCargo } from '@/lib/quadro'
import { useAuth } from '@/hooks/useAuth'
import { useQuadro, type Executar } from '@/hooks/useQuadro'
import { Aviso, Carregando } from './Aviso'
import { CabecalhoInterno } from './CabecalhoInterno'

interface Opcao {
  valor: string
  rotulo: string
  cargo: TipoDeCargo
  area: Area | null
}

const OPCOES: Opcao[] = [
  { valor: 'admin', rotulo: 'Admin', cargo: 'admin', area: null },
  { valor: 'presidente', rotulo: 'Presidente', cargo: 'presidente', area: null },
  ...AREAS.map((area): Opcao => ({ valor: `diretor:${area}`, rotulo: `Direção de ${NOME_AREA[area]}`, cargo: 'diretor', area })),
  ...AREAS.map((area): Opcao => ({ valor: `colaborador:${area}`, rotulo: `Colaboração em ${NOME_AREA[area]}`, cargo: 'colaborador', area })),
]

const mesmoCargo = (o: Opcao, c: Cargo) => o.cargo === c.cargo && o.area === c.area_id
const ordem = (c: Cargo) => OPCOES.findIndex((o) => mesmoCargo(o, c))
const rotuloDe = (c: Cargo) => OPCOES[ordem(c)]?.rotulo ?? c.cargo

export default function Pessoas() {
  const { user, profile } = useAuth()
  const { dados, error, ocupado, executar, refetch } = useQuadro({ comTarefas: false })
  const meus = dados?.cargos.filter((c) => c.pessoa_id === user?.id) ?? []
  const adminDoPainel = profile?.is_admin ?? false

  useEffect(() => {
    document.title = 'Pessoas e cargos · LIDA'
  }, [])

  return (
    <div className="min-h-screen bg-cream pb-24">
      <CabecalhoInterno titulo="Pessoas e cargos" subtitulo="Quem tem cargo entra no quadro de tarefas.">
        {meus.length > 0 && (
          <Button asChild variant="ghost" size="sm" className="text-cream hover:bg-white/10 hover:text-cream">
            <Link to="/quadro">
              <KanbanSquare /> Tarefas
            </Link>
          </Button>
        )}
      </CabecalhoInterno>

      <main className="mx-auto max-w-3xl px-4 py-5">
        {error && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2" role="alert">
            <p className="text-sm text-red-800">{error}</p>
            <Button size="sm" variant="outline" onClick={refetch}>
              Tentar de novo
            </Button>
          </div>
        )}

        {!dados || !user ? (
          !error && <Carregando />
        ) : !podeGerenciarCargos(adminDoPainel, meus) ? (
          <Aviso titulo="Sem acesso" texto="Só admin e presidência dão e tiram cargos.">
            <Button asChild variant="outline">
              <Link to="/membros">Voltar</Link>
            </Button>
          </Aviso>
        ) : (
          <Lista
            pessoas={dados.pessoas}
            cargos={dados.cargos}
            euId={user.id}
            mexeEmAdmin={podeGerenciarAdmin(adminDoPainel, meus)}
            executar={executar}
            ocupado={ocupado}
          />
        )}
      </main>
    </div>
  )
}

interface ListaProps {
  pessoas: Pessoa[]
  cargos: Cargo[]
  euId: string
  /** A presidência mexe em todos os cargos, menos o de admin. */
  mexeEmAdmin: boolean
  executar: Executar
  ocupado: boolean
}

function Lista({ pessoas, cargos, euId, mexeEmAdmin, executar, ocupado }: ListaProps) {
  const [busca, setBusca] = useState('')
  const [soComCargo, setSoComCargo] = useState(false)
  const [tirando, setTirando] = useState<{ pessoa: Pessoa; cargo: Cargo } | null>(null)
  const [dando, setDando] = useState<{ pessoa: Pessoa; opcao: Opcao } | null>(null)

  const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const comCargo = new Set(cargos.map((c) => c.pessoa_id))
  const visiveis = pessoas.filter(
    (p) => semAcento(p.nome).includes(semAcento(busca.trim())) && (!soComCargo || comCargo.has(p.id)),
  )

  const pedirCargo = (pessoa: Pessoa, valor: string) => {
    const opcao = OPCOES.find((o) => o.valor === valor)
    if (opcao) setDando({ pessoa, opcao })
  }

  const dar = (pessoa: Pessoa, opcao: Opcao) => {
    executar(() => darCargo(pessoa.id, opcao.cargo, opcao.area), `${pessoa.nome}: ${opcao.rotulo} adicionado.`)
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nome"
          aria-label="Buscar por nome"
          className="min-w-0 flex-1 bg-white"
        />
        <Button variant={soComCargo ? 'default' : 'outline'} aria-pressed={soComCargo} onClick={() => setSoComCargo(!soComCargo)}>
          Só com cargo ({comCargo.size})
        </Button>
      </div>

      <ul className="mt-4 space-y-2.5">
        {visiveis.map((pessoa) => {
          const dele = cargos.filter((c) => c.pessoa_id === pessoa.id).sort((a, b) => ordem(a) - ordem(b))
          const faltam = OPCOES.filter((o) => (mexeEmAdmin || o.cargo !== 'admin') && !dele.some((c) => mesmoCargo(o, c)))
          return (
            <li key={pessoa.id} aria-label={pessoa.nome} className="rounded-2xl border border-navy/10 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 font-semibold text-navy">
                  {pessoa.nome}
                  {pessoa.id === euId && <span className="font-normal text-muted-foreground"> (você)</span>}
                </p>
                {faltam.length > 0 && (
                  // Valor sempre vazio: escolher abre a confirmação.
                  <Select value="" onValueChange={(v) => pedirCargo(pessoa, v)} disabled={ocupado}>
                    <SelectTrigger aria-label={`Adicionar cargo a ${pessoa.nome}`} className="w-full sm:w-52">
                      <SelectValue placeholder="+ Adicionar cargo" />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {faltam.map((o) => (
                        <SelectItem key={o.valor} value={o.valor}>
                          {o.rotulo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {dele.length === 0 && <span className="text-sm text-muted-foreground">Membro (sem cargo)</span>}
                {dele.map((c) => (
                  <span key={c.id} className="flex items-center gap-1 rounded-full bg-gold/15 py-1 pl-3 pr-1 text-sm text-navy">
                    {rotuloDe(c)}
                    {mexeEmAdmin || c.cargo !== 'admin' ? (
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => setTirando({ pessoa, cargo: c })}
                        aria-label={`Tirar ${rotuloDe(c)} de ${pessoa.nome}`}
                        className="rounded-full p-1.5 hover:bg-navy/10 disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <span className="pr-2" />
                    )}
                  </span>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
      {!visiveis.length && <p className="py-8 text-center text-sm text-muted-foreground">Ninguém encontrado.</p>}

      <AlertDialog open={Boolean(dando)} onOpenChange={(aberto) => !aberto && setDando(null)}>
        <AlertDialogContent className="w-[calc(100%-1.5rem)] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-navy">Dar cargo?</AlertDialogTitle>
            <AlertDialogDescription>
              {dando && `${dando.pessoa.nome} passa a ter o cargo "${dando.opcao.rotulo}".`}
              {dando && (dando.opcao.cargo === 'admin' || dando.opcao.cargo === 'presidente') &&
                ' Esse cargo dá permissões amplas no sistema.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (dando) dar(dando.pessoa, dando.opcao)
              }}
            >
              Dar cargo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(tirando)} onOpenChange={(aberto) => !aberto && setTirando(null)}>
        <AlertDialogContent className="w-[calc(100%-1.5rem)] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-navy">Tirar cargo?</AlertDialogTitle>
            <AlertDialogDescription>
              {tirando && `${tirando.pessoa.nome} deixa de ter o cargo "${rotuloDe(tirando.cargo)}". As tarefas continuam no quadro.`}
              {tirando && (tirando.cargo.cargo === 'admin' || tirando.cargo.cargo === 'presidente') &&
                ' Esse cargo dá permissões amplas; ela perde todas elas.'}
              {tirando?.pessoa.id === euId && ' É o seu próprio cargo: você pode perder o acesso a esta tela ou ao quadro.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!tirando) return
                const { pessoa, cargo } = tirando
                executar(() => tirarCargo(cargo.id), `${pessoa.nome}: ${rotuloDe(cargo)} removido.`)
              }}
            >
              Tirar cargo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

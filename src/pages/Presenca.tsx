/**
 * Presença (/presenca): quem esteve em cada aula e oficina, no lugar da planilha.
 * Vê quem tem cargo; marca quem é do Administrativo, do Acadêmico, presidente ou admin.
 * Quem garante isso é a RLS de `presencas` (supabase/SISTEMA_NOVO_BANCO.md).
 */
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Download, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/hooks/useAuth'
import { useCargos } from '@/hooks/useCargos'
import { usePresencaDaTurma, useTurmas } from '@/hooks/usePresenca'
import { chave, fimPadrao, inicioPadrao, montarCsv, normalizar, percentual, podeMarcarPresenca, podeVerPresenca } from '@/lib/presenca'
import { Aviso, Carregando } from './quadro/Aviso'
import { CabecalhoInterno } from './quadro/CabecalhoInterno'

const dataCurta = (iso: string) => iso.slice(0, 10).split('-').reverse().slice(0, 2).join('/')

export default function Presenca() {
  const { user, profile } = useAuth()
  const { cargos, loading: carregandoCargos } = useCargos(user?.id)
  const adminDoPainel = profile?.is_admin ?? false
  const pode = podeVerPresenca(adminDoPainel, cargos)
  const marca = podeMarcarPresenca(adminDoPainel, cargos)

  const { turmas, loading: carregandoTurmas, error: erroTurmas } = useTurmas()
  const [turmaId, setTurmaId] = useState<string>()
  const turma = turmas.find((t) => t.id === (turmaId ?? turmas[0]?.id))
  const [inicioEscolhido, setInicioEscolhido] = useState<{ turma?: string; valor: string }>()
  const inicioDaEpoca = inicioPadrao(turma?.periodo)
  const escolhido = inicioEscolhido && inicioEscolhido.turma === turma?.id ? inicioEscolhido.valor : inicioDaEpoca
  // nunca antes do começo da época da turma: o banco recusa presença fora dela
  const inicio = escolhido < inicioDaEpoca ? inicioDaEpoca : escolhido
  const fim = fimPadrao(turma?.periodo)
  const [busca, setBusca] = useState('')

  const { alunos, encontros, marcadas, loading, error, alternar, alternarTermo, refetch } = usePresencaDaTurma(
    pode ? turma?.id : undefined,
    inicio,
    fim,
  )

  useEffect(() => {
    document.title = 'Presença · LIDA'
  }, [])

  const visiveis = useMemo(() => {
    const q = normalizar(busca.trim())
    return alunos.filter((a) => !q || normalizar(a.nome).includes(q))
  }, [alunos, busca])

  const aviso = (msg: string | null) => msg && toast.error(msg)

  const exportar = () => {
    const blob = new Blob([montarCsv(alunos, encontros, marcadas)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `presenca-${(turma?.periodo || 'turma').replace(/[^\w.-]+/g, '-')}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const totalPorAluno = (id: string) => encontros.filter((e) => marcadas.has(chave(id, e.id))).length
  const totalPorEncontro = (id: string) => alunos.filter((a) => marcadas.has(chave(a.aprovado_id, id))).length

  return (
    <div className="min-h-screen bg-cream pb-24">
      <CabecalhoInterno
        titulo="Presença"
        subtitulo={marca ? 'Toque na caixa para marcar; salva na hora.' : 'Só visualização: marcam o Administrativo, o Acadêmico, a presidência e o admin.'}
      >
        {turma && encontros.length > 0 && (
          <Button size="sm" variant="ghost" className="text-cream hover:bg-white/10 hover:text-cream" onClick={exportar}>
            <Download /> Exportar CSV
          </Button>
        )}
      </CabecalhoInterno>

      <main className="mx-auto max-w-[1500px] px-3 py-4 lg:px-6">
        {carregandoCargos || carregandoTurmas ? (
          <Carregando />
        ) : !pode ? (
          <Aviso titulo="Acesso restrito" texto="A presença é só para quem tem cargo no LIDA." />
        ) : erroTurmas ? (
          <p className="text-sm text-red-800" role="alert">
            {erroTurmas}
          </p>
        ) : !turma ? (
          <Aviso titulo="Nenhuma turma" texto="Ainda não há aprovados cadastrados no processo seletivo." />
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-end gap-3">
              <label className="text-xs font-medium text-navy-light">
                Turma
                <Select value={turma.id} onValueChange={setTurmaId}>
                  <SelectTrigger className="mt-1 w-48 bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {turmas.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.periodo || t.titulo} ({t.total})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="text-xs font-medium text-navy-light">
                Encontros a partir de
                <Input
                  type="date"
                  value={inicio}
                  min={inicioDaEpoca}
                  max={fim ?? undefined}
                  onChange={(e) => e.target.value && setInicioEscolhido({ turma: turma.id, valor: e.target.value })}
                  className="mt-1 w-40 bg-white"
                />
              </label>
              <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-light" />
                <Input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar por nome"
                  aria-label="Buscar por nome"
                  className="bg-white pl-9"
                />
              </div>
            </div>

            {error && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2" role="alert">
                <p className="text-sm text-red-800">{error}</p>
                <Button size="sm" variant="outline" onClick={refetch}>
                  Tentar de novo
                </Button>
              </div>
            )}

            {loading && alunos.length === 0 ? (
              <Carregando />
            ) : encontros.length === 0 ? (
              <Aviso
                titulo="Sem aulas nem oficinas"
                texto="Não há aula ou oficina ativa no calendário a partir dessa data. Cadastre no calendário do painel ou mude a data."
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-gold/20 bg-white shadow-sm">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="bg-navy-deep text-cream">
                      <th className="sticky left-0 z-10 min-w-[9.5rem] bg-navy-deep px-3 py-2 text-left font-semibold">
                        Nome <span className="font-normal text-gold-light">({visiveis.length})</span>
                      </th>
                      {encontros.map((e) => (
                        <th key={e.id} className="min-w-[4.5rem] px-2 py-2 text-center text-xs font-semibold" title={e.titulo}>
                          <div>{dataCurta(e.data)}</div>
                          <div className="mx-auto max-w-[5rem] truncate font-normal text-gold-light">{e.titulo}</div>
                        </th>
                      ))}
                      <th className="px-3 py-2 text-center text-xs font-semibold">Total</th>
                      <th className="px-3 py-2 text-center text-xs font-semibold">Termo</th>
                    </tr>
                    <tr className="bg-cream text-xs text-navy-light">
                      <td className="sticky left-0 z-10 bg-cream px-3 py-1.5 font-medium">Presentes por encontro</td>
                      {encontros.map((e) => {
                        const n = totalPorEncontro(e.id)
                        return (
                          <td key={e.id} className="px-2 py-1.5 text-center">
                            {n}/{alunos.length} · {percentual(n, alunos.length)}%
                          </td>
                        )
                      })}
                      <td />
                      <td className="px-3 py-1.5 text-center">{alunos.filter((a) => a.termo_assinado).length}/{alunos.length}</td>
                    </tr>
                  </thead>
                  <tbody>
                    {visiveis.map((a) => {
                      const n = totalPorAluno(a.aprovado_id)
                      return (
                        <tr key={a.aprovado_id} className="border-t border-gold/10 odd:bg-white even:bg-cream/40">
                          <th scope="row" className="sticky left-0 z-10 bg-inherit px-3 py-1 text-left font-medium text-navy">
                            {a.nome}
                          </th>
                          {encontros.map((e) => (
                            <td key={e.id} className="text-center">
                              <label className="flex h-11 w-full items-center justify-center">
                                <input
                                  type="checkbox"
                                  className="h-6 w-6 accent-gold-dark disabled:opacity-60"
                                  checked={marcadas.has(chave(a.aprovado_id, e.id))}
                                  disabled={!marca}
                                  onChange={() => void alternar(a.aprovado_id, e.id).then(aviso)}
                                  aria-label={`${a.nome}, ${e.titulo} ${dataCurta(e.data)}`}
                                />
                              </label>
                            </td>
                          ))}
                          <td className="whitespace-nowrap px-3 text-center text-xs font-medium text-navy">
                            {n}/{encontros.length} · {percentual(n, encontros.length)}%
                          </td>
                          <td className="text-center">
                            <label className="flex h-11 items-center justify-center">
                              <input
                                type="checkbox"
                                className="h-6 w-6 accent-gold-dark disabled:opacity-60"
                                checked={a.termo_assinado}
                                disabled={!marca}
                                onChange={() => void alternarTermo(a.aprovado_id).then(aviso)}
                                aria-label={`Termo assinado: ${a.nome}`}
                              />
                            </label>
                          </td>
                        </tr>
                      )
                    })}
                    {visiveis.length === 0 && (
                      <tr>
                        <td colSpan={encontros.length + 3} className="px-3 py-6 text-center text-navy-light">
                          Ninguém com esse nome.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  )
}

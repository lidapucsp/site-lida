/**
 * Presença (/presenca): quem esteve em cada aula e oficina, no lugar da planilha.
 * Vê quem tem cargo; marca quem é do Administrativo, do Acadêmico, presidente ou admin.
 * Quem garante isso é a RLS de `presencas` (supabase/SISTEMA_NOVO_BANCO.md).
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Award, Download, FileSpreadsheet, Link2, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAuth } from '@/hooks/useAuth'
import { useCargos } from '@/hooks/useCargos'
import { usePresencaDaTurma, useTurmas } from '@/hooks/usePresenca'
import { podeGerirCertificados } from '@/lib/certificado'
import { chave, fimPadrao, inicioPadrao, montarCsv, montarXlsx, normalizar, validarLink, percentual, podeMarcarPresenca, podeVerPresenca } from '@/lib/presenca'
import { podeGerirTermos } from '@/lib/termos'
import { Aviso, Carregando } from './quadro/Aviso'
import { CabecalhoInterno } from './quadro/CabecalhoInterno'

// só baixa o gerador de certificados (e o pdf-lib) quando alguém abre a janela
const CertificadoDialog = lazy(() => import('@/components/certificados/CertificadoDialog'))

/** Link do documento do termo: ícone clicável se houver; quem marca presença também edita. */
function LinkDoTermo({ link, nome, pode, onSalvar }: { link: string | null; nome: string; pode: boolean; onSalvar: (v: string | null) => Promise<void> }) {
  const [aberto, setAberto] = useState(false)
  const [texto, setTexto] = useState('')
  const [invalido, setInvalido] = useState(false)
  const salvar = async () => {
    const r = validarLink(texto)
    if (!r.ok) return setInvalido(true)
    await onSalvar(r.valor)
    setAberto(false)
  }
  if (!pode) {
    return link ? (
      <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 w-8 items-center justify-center text-gold-dark" aria-label={`Abrir o termo de ${nome}`}>
        <Link2 className="h-4 w-4" />
      </a>
    ) : null
  }
  return (
    <Popover
      open={aberto}
      onOpenChange={(v) => {
        setAberto(v)
        if (v) {
          setTexto(link ?? '')
          setInvalido(false)
        }
      }}
    >
      <PopoverTrigger asChild>
        <button type="button" className={`inline-flex h-8 w-8 items-center justify-center rounded ${link ? 'text-gold-dark' : 'text-navy-light/50'} hover:bg-gold/10`} aria-label={`Link do termo de ${nome}`}>
          <Link2 className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-2 p-3">
        <label className="text-xs font-medium text-navy-light">
          Link do termo (opcional)
          <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="https://drive.google.com/..." inputMode="url" className="mt-1" />
        </label>
        {invalido && <p className="text-xs text-navy-light">Use um endereço que comece com https://, sem espaços.</p>}
        <div className="flex items-center justify-between gap-2">
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className="text-xs text-gold-dark underline">
              Abrir
            </a>
          ) : (
            <span />
          )}
          <Button size="sm" onClick={() => void salvar()}>
            Salvar
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

const dataCurta = (iso: string) => iso.slice(0, 10).split('-').reverse().slice(0, 2).join('/')

export default function Presenca() {
  const { user, profile } = useAuth()
  const { cargos, loading: carregandoCargos } = useCargos(user?.id)
  const adminDoPainel = profile?.is_admin ?? false
  const pode = podeVerPresenca(adminDoPainel, cargos)
  const marca = podeMarcarPresenca(adminDoPainel, cargos)
  // o termo tem dado pessoal: só o Administrativo, a presidência e o admin (o banco também esconde dos outros)
  const comTermo = podeGerirTermos(adminDoPainel, cargos)
  const gerirCertificados = podeGerirCertificados(adminDoPainel, cargos)
  const [certificado, setCertificado] = useState<{ encontroId: string; alunoId?: string } | null>(null)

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

  const { alunos, encontros, marcadas, loading, error, alternar, alternarTermo, gravarTermo, refetch } = usePresencaDaTurma(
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

  const baixar = (blob: Blob, extensao: string) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `presenca-${(turma?.periodo || 'turma').replace(/[^\w.-]+/g, '-')}.${extensao}`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const exportarCsv = () => baixar(new Blob([montarCsv(alunos, encontros, marcadas, comTermo)], { type: 'text/csv;charset=utf-8' }), 'csv')
  const exportarExcel = () =>
    montarXlsx(alunos, encontros, marcadas, `Presença ${turma?.periodo ?? ''}`.trim(), comTermo)
      .then((blob) => baixar(blob, 'xlsx'))
      .catch((e) => {
        console.error('[PRESENCA] Erro ao gerar o Excel:', e)
        toast.error('Não foi possível gerar o Excel. Tente o CSV.')
      })

  const totalPorAluno = (id: string) => encontros.filter((e) => marcadas.has(chave(id, e.id))).length
  const totalPorEncontro = (id: string) => alunos.filter((a) => marcadas.has(chave(a.aprovado_id, id))).length

  return (
    <div className="min-h-screen bg-cream pb-24">
      <CabecalhoInterno
        titulo="Presença"
        subtitulo={marca ? 'Toque na caixa para marcar; salva na hora.' : 'Só visualização: marcam o Administrativo, o Acadêmico, a presidência e o admin.'}
      >
        {turma && encontros.length > 0 && (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" className="text-cream hover:bg-white/10 hover:text-cream" onClick={exportarCsv}>
              <Download /> CSV
            </Button>
            <Button size="sm" variant="ghost" className="text-cream hover:bg-white/10 hover:text-cream" onClick={() => void exportarExcel()}>
              <FileSpreadsheet /> Excel
            </Button>
          </div>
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
            <p className="mb-3 text-xs text-navy-light">
              A presença não é obrigatória em todos os encontros: há quem participe só pelo online. Os percentuais servem de controle, não de cobrança.
            </p>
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
                          {marca && (
                            <button
                              type="button"
                              className="mx-auto mt-1 flex h-8 w-8 items-center justify-center rounded text-gold-light hover:bg-white/10 disabled:opacity-40"
                              aria-label={`Certificados de ${e.titulo} ${dataCurta(e.data)}`}
                              title="Certificados dos presentes"
                              disabled={totalPorEncontro(e.id) === 0}
                              onClick={() => setCertificado({ encontroId: e.id })}
                            >
                              <Award className="h-4 w-4" />
                            </button>
                          )}
                        </th>
                      ))}
                      <th className="px-3 py-2 text-center text-xs font-semibold">Total</th>
                      {comTermo && <th className="px-3 py-2 text-center text-xs font-semibold">Termo</th>}
                      {marca && <th className="px-3 py-2 text-center text-xs font-semibold">Cert.</th>}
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
                      {comTermo && <td className="px-3 py-1.5 text-center">{alunos.filter((a) => a.termo_assinado).length}/{alunos.length}</td>}
                      {marca && <td />}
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
                          {comTermo && (
                            <td className="whitespace-nowrap text-center">
                              <div className="flex h-11 items-center justify-center gap-1">
                                <input
                                  type="checkbox"
                                  className="h-6 w-6 accent-gold-dark disabled:opacity-60"
                                  checked={a.termo_assinado}
                                  disabled={!marca || a.termo_dispensado}
                                  onChange={() => void alternarTermo(a.aprovado_id).then(aviso)}
                                  aria-label={`Termo assinado: ${a.nome}`}
                                />
                                {a.termo_dispensado ? (
                                  <Link to="/termos-de-adesao" className="max-w-[8rem] whitespace-normal text-left text-[11px] leading-tight text-gold-dark underline">
                                    Dispensado: veja em Termos de adesão
                                  </Link>
                                ) : (
                                  <LinkDoTermo
                                    link={a.link_termo}
                                    nome={a.nome}
                                    pode={marca}
                                    onSalvar={async (v) => void aviso(await gravarTermo(a.aprovado_id, { link_termo: v }))}
                                  />
                                )}
                              </div>
                            </td>
                          )}
                          {marca && (
                            <td className="text-center">
                              <button
                                type="button"
                                className="inline-flex h-11 w-11 items-center justify-center rounded text-gold-dark hover:bg-gold/10 disabled:text-navy-light/30"
                                aria-label={`Certificado de ${a.nome}`}
                                title={n === 0 ? 'Sem presença marcada' : 'Gerar certificado'}
                                disabled={n === 0}
                                onClick={() => {
                                  const primeiro = encontros.find((e) => marcadas.has(chave(a.aprovado_id, e.id)))
                                  if (primeiro) setCertificado({ encontroId: primeiro.id, alunoId: a.aprovado_id })
                                }}
                              >
                                <Award className="h-5 w-5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      )
                    })}
                    {visiveis.length === 0 && (
                      <tr>
                        <td colSpan={encontros.length + 3 + (marca ? 1 : 0)} className="px-3 py-6 text-center text-navy-light">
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

      {certificado && marca && (
        <Suspense fallback={null}>
          <CertificadoDialog
            key={`${certificado.encontroId}|${certificado.alunoId ?? ''}`}
            aberto
            onFechar={() => setCertificado(null)}
            encontros={encontros}
            alunos={alunos}
            marcadas={marcadas}
            inicial={certificado}
            podeGerir={gerirCertificados}
          />
        </Suspense>
      )}
    </div>
  )
}

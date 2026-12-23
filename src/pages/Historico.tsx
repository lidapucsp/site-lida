/**
 * Histórico por semestre (/membros/historico), HIST-02.
 * Cada semestre é uma "pasta" (turma) com aulas, materiais, membros e diretoria. Mostra só o que a RLS entrega a quem está logado:
 * membro vê a(s) turma(s) dele e o geral; quem tem cargo, presidente e admin veem todas (supabase/SISTEMA_NOVO_BANCO.md).
 */
import { useEffect, useState } from 'react'
import { BookOpen, ChevronDown, ExternalLink, FileText, FolderOpen, Search, Video } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useHistorico } from '@/hooks/useHistorico'
import { filtrarPastas, rotuloContagem, textoPastaVazia, type ItemHistorico, type PastaFiltrada, type PessoaHistorico } from '@/lib/historico'
import { rotuloSituacao } from '@/lib/turmas'
import { formatDateBR } from '@/lib/utils'
import { Aviso, Carregando } from './quadro/Aviso'
import { CabecalhoInterno } from './quadro/CabecalhoInterno'

function Vazio({ texto }: { texto: string }) {
  return <p className="rounded-lg border border-dashed border-gold/30 bg-cream/60 px-4 py-6 text-center text-sm text-navy-light">{texto}</p>
}

function ListaItens({ itens, tipo, vazio }: { itens: ItemHistorico[]; tipo: 'aula' | 'material'; vazio: string }) {
  if (itens.length === 0) return <Vazio texto={vazio} />
  const Icone = tipo === 'aula' ? Video : FileText
  return (
    <ul className="divide-y divide-gold/10">
      {itens.map((i) => (
        <li key={i.id} className="flex items-start gap-3 py-3">
          <Icone className="mt-0.5 h-4 w-4 shrink-0 text-gold-dark" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-semibold text-navy">{i.titulo}</p>
            <p className="text-xs text-navy-light">
              {formatDateBR(i.data)}
              {i.autor ? ` · ${i.autor}` : ''}
            </p>
            {i.descricao && <p className="mt-1 line-clamp-2 text-xs text-navy-light">{i.descricao}</p>}
          </div>
          {i.link && (
            <Button asChild variant="outline" size="sm" className="shrink-0 border-gold/40">
              <a href={i.link} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${tipo === 'aula' ? 'a aula' : 'o material'} ${i.titulo}`}>
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="ml-1.5 hidden sm:inline">Abrir</span>
              </a>
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}

function ListaPessoas({ pessoas, vazio }: { pessoas: PessoaHistorico[]; vazio: string }) {
  if (pessoas.length === 0) return <Vazio texto={vazio} />
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {pessoas.map((p, i) => (
        <li key={`${p.id}-${i}`} className="flex items-center gap-3 rounded-lg border border-gold/15 bg-white px-3 py-2">
          <Avatar className="h-9 w-9 border border-gold/30">
            <AvatarImage src={p.avatar ?? ''} alt="" />
            <AvatarFallback className="bg-navy text-xs font-bold text-cream">
              {p.nome.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-navy">{p.nome}</p>
            {p.detalhe && <p className="truncate text-xs text-navy-light">{p.detalhe}</p>}
          </div>
        </li>
      ))}
    </ul>
  )
}

function CartaoPasta({ pasta, aberta, onAlternar, buscando }: { pasta: PastaFiltrada; aberta: boolean; onAlternar: () => void; buscando: boolean }) {
  const t = pasta.total
  const vazia = textoPastaVazia(pasta)
  const idPainel = `pasta-${pasta.id}`
  const [escolhida, setAba] = useState<string>()
  // com busca, abre na primeira aba que tem resultado
  const comResultado = [
    ['aulas', pasta.aulas.length],
    ['materiais', pasta.materiais.length],
    ['membros', pasta.membros?.length ?? 0],
    ['diretoria', pasta.diretoria.length],
  ] as const
  const aba = escolhida ?? (buscando ? (comResultado.find(([, n]) => n > 0)?.[0] ?? 'aulas') : 'aulas')
  return (
    <Card className={pasta.atual ? 'border-gold bg-white shadow-md ring-1 ring-gold/40' : 'border-gold/20'}>
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={aberta}
        aria-controls={idPainel}
        className="flex w-full items-start gap-3 rounded-lg p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
      >
        <FolderOpen className={`mt-0.5 h-6 w-6 shrink-0 ${pasta.atual ? 'text-gold' : 'text-gold-dark'}`} aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold text-navy">{pasta.geral ? pasta.titulo : `Turma ${pasta.codigo}`}</h2>
            {pasta.atual && <Badge className="bg-gold text-navy hover:bg-gold">Turma atual</Badge>}
            {pasta.situacao && !pasta.atual && <Badge variant="outline" className="border-navy/20 text-navy-light">{rotuloSituacao(pasta.situacao)}</Badge>}
          </div>
          <p className="mt-1 text-xs text-navy-light">
            {rotuloContagem(t.aulas, 'aula', 'aulas')} · {rotuloContagem(t.materiais, 'material', 'materiais')}
            {!pasta.geral && (
              <>
                {' · '}
                {rotuloContagem(t.membros, 'membro', 'membros')} · {rotuloContagem(t.diretoria, 'na diretoria', 'na diretoria')}
              </>
            )}
          </p>
          {buscando && <p className="mt-1 text-xs font-medium text-gold-dark">{pasta.achados} {pasta.achados === 1 ? 'resultado' : 'resultados'}</p>}
        </div>
        <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-navy-light transition-transform ${aberta ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {aberta && (
        <CardContent id={idPainel} className="pt-0">
          {vazia ? (
            <Vazio texto={vazia} />
          ) : (
            <Tabs value={aba} onValueChange={setAba}>
              <TabsList className="grid h-auto w-full grid-cols-2 sm:flex sm:w-auto">
                <TabsTrigger value="aulas" className="data-[state=active]:bg-navy data-[state=active]:text-cream">Aulas ({pasta.aulas.length})</TabsTrigger>
                <TabsTrigger value="materiais" className="data-[state=active]:bg-navy data-[state=active]:text-cream">Materiais ({pasta.materiais.length})</TabsTrigger>
                {!pasta.geral && (
                  <>
                    <TabsTrigger value="membros" className="data-[state=active]:bg-navy data-[state=active]:text-cream">Membros{pasta.membros ? ` (${pasta.membros.length})` : ''}</TabsTrigger>
                    <TabsTrigger value="diretoria" className="data-[state=active]:bg-navy data-[state=active]:text-cream">Diretoria ({pasta.diretoria.length})</TabsTrigger>
                  </>
                )}
              </TabsList>
              <TabsContent value="aulas">
                <ListaItens itens={pasta.aulas} tipo="aula" vazio={buscando ? 'Nenhuma aula com essa busca.' : 'Nenhuma aula neste semestre.'} />
              </TabsContent>
              <TabsContent value="materiais">
                <ListaItens itens={pasta.materiais} tipo="material" vazio={buscando ? 'Nenhum material com essa busca.' : 'Nenhum material neste semestre.'} />
              </TabsContent>
              {!pasta.geral && (
                <>
                  <TabsContent value="membros">
                    {pasta.membros ? (
                      <ListaPessoas pessoas={pasta.membros} vazio={buscando ? 'Ninguém com essa busca.' : 'Nenhum membro registrado nesta turma.'} />
                    ) : (
                      <Vazio texto="Você tem acesso ao conteúdo desta turma, mas a lista de membros é só de quem é da turma e da diretoria." />
                    )}
                  </TabsContent>
                  <TabsContent value="diretoria">
                    <ListaPessoas pessoas={pasta.diretoria} vazio={buscando ? 'Ninguém com essa busca.' : 'Nenhum cargo registrado.'} />
                  </TabsContent>
                </>
              )}
            </Tabs>
          )}
        </CardContent>
      )}
    </Card>
  )
}

export default function Historico() {
  const { pastas, loading, error, refetch } = useHistorico()
  const [busca, setBusca] = useState('')
  const [abertas, setAbertas] = useState<Record<string, boolean>>({})

  useEffect(() => {
    document.title = 'Histórico por semestre · LIDA'
  }, [])

  const resultado = filtrarPastas(pastas, busca)
  const buscando = busca.trim().length > 0
  // a turma atual abre sozinha; durante a busca tudo que casou fica aberto
  const estaAberta = (p: PastaFiltrada) => (buscando ? abertas[p.id] !== false : (abertas[p.id] ?? p.atual))

  return (
    <div className="min-h-screen bg-cream pb-24">
      <CabecalhoInterno titulo="Histórico por semestre" subtitulo="Aulas, materiais e pessoas de cada turma" />
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-6">
        {loading ? (
          <Carregando />
        ) : error ? (
          <Aviso titulo="Histórico indisponível" texto={error}>
            <Button variant="outline" className="border-gold/40" onClick={() => void refetch()}>
              Tentar de novo
            </Button>
          </Aviso>
        ) : pastas.length === 0 ? (
          <Aviso
            titulo="Nada no seu histórico ainda"
            texto="Quando houver aulas, materiais ou uma turma ligada à sua conta, eles aparecem aqui. Se você participou de um semestre e ele não aparece, fale com a diretoria."
          />
        ) : (
          <>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-light" aria-hidden />
              <Input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar aula, material ou pessoa nos semestres"
                aria-label="Buscar nos semestres"
                className="border-gold/30 bg-white pl-10"
              />
            </div>
            <p className="flex items-start gap-1.5 text-xs text-navy-light" aria-live="polite">
              <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                {buscando
                  ? `${resultado.length} ${resultado.length === 1 ? 'semestre com resultado' : 'semestres com resultado'}`
                  : `${pastas.length} ${pastas.length === 1 ? 'pasta' : 'pastas'}, da turma mais nova para a mais antiga`}
                . Só aparece o que a sua conta pode ver.
              </span>
            </p>
            {resultado.length === 0 ? (
              <Vazio texto={`Nada encontrado para "${busca.trim()}".`} />
            ) : (
              resultado.map((p) => (
                <CartaoPasta
                  key={p.id}
                  pasta={p}
                  buscando={buscando}
                  aberta={estaAberta(p)}
                  onAlternar={() => setAbertas((a) => ({ ...a, [p.id]: !estaAberta(p) }))}
                />
              ))
            )}
          </>
        )}
      </main>
    </div>
  )
}

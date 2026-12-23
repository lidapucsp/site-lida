import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useVinculos, type PessoaResumo } from '@/hooks/useTurmas'
import { mensagemDeErro, type Turma } from '@/lib/turmas'
import { normalizar } from '@/lib/presenca'

interface Sugestao {
  pessoa_id: string
  pessoa_nome: string
  pessoa_usuario: string
  aprovado_id: string
  aprovado_nome: string
  semelhanca: number
}
interface Aprovado {
  id: string
  nome: string
}

export function AbaLigarContas({ turmas, pessoas }: { turmas: Turma[]; pessoas: PessoaResumo[] }) {
  const [turmaId, setTurmaId] = useState<string>()
  const turma = turmas.find((t) => t.id === (turmaId ?? turmas[0]?.id))
  const { vinculos, loading, refetch } = useVinculos(turma?.id)
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([])
  const [aprovados, setAprovados] = useState<Aprovado[]>([])
  const [comCargo, setComCargo] = useState<Set<string>>(new Set())
  const [ocultarCargo, setOcultarCargo] = useState(true)
  const [busca, setBusca] = useState('')
  const [escolhaAprovado, setEscolhaAprovado] = useState<Record<string, string>>({})

  const carregarApoio = async () => {
    if (!turma) return
    const [sug, apr, car] = await Promise.all([
      supabase.rpc('sugerir_vinculos', { p_turma: turma.id }),
      turma.processo_id
        ? supabase.from('processo_seletivo_aprovados').select('id, nome').eq('processo_id', turma.processo_id).order('nome')
        : Promise.resolve({ data: [] as Aprovado[], error: null }),
      supabase.from('pessoas_cargos').select('pessoa_id'),
    ])
    if (sug.error) console.error('[TURMAS] Erro nas sugestões:', sug.error)
    setSugestoes((sug.data as Sugestao[]) ?? [])
    setAprovados((apr.data as Aprovado[]) ?? [])
    setComCargo(new Set((car.data ?? []).map((c) => c.pessoa_id)))
  }
  useEffect(() => {
    void carregarApoio()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turma?.id, turma?.processo_id])

  const nomeDe = (id: string) => pessoas.find((p) => p.id === id)?.nome ?? 'Conta removida'
  const aprovadosLivres = aprovados.filter((a) => !vinculos.some((v) => v.aprovado_id === a.id))
  const semTurma = useMemo(() => {
    const q = normalizar(busca.trim())
    const ligadas = new Set(vinculos.map((v) => v.pessoa_id))
    return pessoas.filter(
      (p) => !ligadas.has(p.id) && (!ocultarCargo || !comCargo.has(p.id)) && (!q || normalizar(`${p.nome} ${p.usuario}`).includes(q)),
    )
  }, [pessoas, vinculos, comCargo, ocultarCargo, busca])

  const ligar = async (pessoaId: string, aprovadoId?: string) => {
    if (!turma) return
    const { error } = await supabase
      .from('turma_membros')
      .insert({ turma_id: turma.id, pessoa_id: pessoaId, aprovado_id: aprovadoId || null })
    if (error) {
      console.error('[TURMAS] Erro ao ligar conta:', error)
      return toast.error(mensagemDeErro(error.code, error.message))
    }
    toast.success('Conta ligada à turma.')
    await Promise.all([refetch(), carregarApoio()])
  }

  const mudarSituacao = async (id: string, situacao: 'ativo' | 'desligado') => {
    const { error } = await supabase.from('turma_membros').update({ situacao }).eq('id', id)
    if (error) return toast.error(mensagemDeErro(error.code, error.message))
    await refetch()
  }

  const remover = async (id: string) => {
    if (!window.confirm('Remover esta pessoa da turma? A conta continua existindo.')) return
    const { error } = await supabase.from('turma_membros').delete().eq('id', id)
    if (error) return toast.error(mensagemDeErro(error.code, error.message))
    await Promise.all([refetch(), carregarApoio()])
  }

  if (!turma) return <p className="text-sm text-navy-light">Nenhuma turma cadastrada ainda.</p>

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-navy">Turma:</span>
        <Select value={turma.id} onValueChange={setTurmaId}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {turmas.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.codigo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-xs text-navy-light">{vinculos.filter((v) => v.situacao === 'ativo').length} pessoa(s) ligada(s)</span>
      </div>

      {turma.processo_id && (
        <Card className="border-gold/30">
          <CardHeader>
            <CardTitle className="text-navy">Sugestões pelo nome</CardTitle>
            <CardDescription>
              O nome da conta parecido com o de um aprovado. Confira antes de confirmar: nada é ligado sozinho, e um erro daria a uma pessoa o conteúdo de outra turma.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {sugestoes.length === 0 && <p className="text-sm text-navy-light">Sem sugestões no momento.</p>}
            {sugestoes.map((s) => (
              <div key={`${s.pessoa_id}|${s.aprovado_id}`} className="flex flex-wrap items-center justify-between gap-2 rounded border border-gold/20 bg-white p-2 text-sm">
                <span>
                  <strong className="text-navy">{s.pessoa_nome}</strong> <span className="text-navy-light">({s.pessoa_usuario})</span> ↔{' '}
                  <strong className="text-navy">{s.aprovado_nome}</strong>{' '}
                  <Badge variant="secondary">{Math.round(s.semelhanca * 100)}% parecido</Badge>
                </span>
                <Button size="sm" onClick={() => void ligar(s.pessoa_id, s.aprovado_id)}>
                  Confirmar
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="border-gold/20">
        <CardHeader>
          <CardTitle className="text-navy">Contas fora desta turma</CardTitle>
          <CardDescription>Ligue à mão. Quem tem cargo vê tudo e não precisa de turma (some da lista, se marcado).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome ou usuário" className="max-w-xs" />
            <label className="flex items-center gap-2 text-sm text-navy">
              <input type="checkbox" checked={ocultarCargo} onChange={(e) => setOcultarCargo(e.target.checked)} /> Esconder quem tem cargo
            </label>
            <span className="text-xs text-navy-light">{semTurma.length} conta(s)</span>
          </div>
          <div className="max-h-[420px] space-y-1 overflow-y-auto">
            {semTurma.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-gold/10 bg-white p-2 text-sm">
                <span className="text-navy">
                  {p.nome} <span className="text-xs text-navy-light">({p.usuario})</span>{' '}
                  {comCargo.has(p.id) && <Badge variant="secondary">cargo</Badge>}
                </span>
                <span className="flex items-center gap-2">
                  {aprovadosLivres.length > 0 && (
                    <Select value={escolhaAprovado[p.id] ?? 'nenhum'} onValueChange={(v) => setEscolhaAprovado({ ...escolhaAprovado, [p.id]: v })}>
                      <SelectTrigger className="h-8 w-52 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="nenhum">Sem aprovado</SelectItem>
                        {aprovadosLivres.map((a) => (
                          <SelectItem key={a.id} value={a.id}>
                            {a.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Button size="sm" variant="outline" onClick={() => void ligar(p.id, escolhaAprovado[p.id] === 'nenhum' ? undefined : escolhaAprovado[p.id])}>
                    Ligar
                  </Button>
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-gold/20">
        <CardHeader>
          <CardTitle className="text-navy">Já ligadas a {turma.codigo}</CardTitle>
          <CardDescription>
            Desligar tira o acesso ao conteúdo desta turma e mantém a conta. Quem fica para o semestre seguinte ganha um segundo vínculo, e vê as duas turmas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1">
          {loading && <p className="text-sm text-navy-light">Carregando…</p>}
          {vinculos
            .map((v) => ({ v, nome: nomeDe(v.pessoa_id) }))
            .sort((a, b) => a.nome.localeCompare(b.nome))
            .map(({ v, nome }) => (
              <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-gold/10 bg-white p-2 text-sm">
                <span className="text-navy">
                  {nome} {v.aprovado_id && <Badge variant="secondary">ligada a aprovado</Badge>}{' '}
                  {v.situacao === 'desligado' && <Badge variant="destructive">desligado</Badge>}
                </span>
                <span className="space-x-1">
                  <Button size="sm" variant="outline" onClick={() => void mudarSituacao(v.id, v.situacao === 'ativo' ? 'desligado' : 'ativo')}>
                    {v.situacao === 'ativo' ? 'Desligar' : 'Religar'}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void remover(v.id)}>
                    Remover
                  </Button>
                </span>
              </div>
            ))}
          {!loading && vinculos.length === 0 && <p className="text-sm text-navy-light">Ninguém ligado a esta turma ainda.</p>}
        </CardContent>
      </Card>
    </div>
  )
}

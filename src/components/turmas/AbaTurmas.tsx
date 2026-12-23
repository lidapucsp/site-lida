import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useFiltroAtivo, type Vinculo } from '@/hooks/useTurmas'
import { mensagemDeErro, rotuloSituacao, type Turma } from '@/lib/turmas'

interface Seletivo {
  id: string
  titulo: string
  periodo: string
}

const VAZIO = { codigo: '', titulo: '', inicio: '', fim: '', situacao: 'planejada' as Turma['situacao'], processo_id: '' }

interface Props {
  turmas: Turma[]
  refetch: () => Promise<void>
  alteraFiltro: boolean
}

export function AbaTurmas({ turmas, refetch, alteraFiltro }: Props) {
  const [seletivos, setSeletivos] = useState<Seletivo[]>([])
  const [contagem, setContagem] = useState<Record<string, number>>({})
  const [semTurma, setSemTurma] = useState<{ aulas: number; materiais: number } | null>(null)
  const [contasSemTurma, setContasSemTurma] = useState<number | null>(null)
  const [form, setForm] = useState(VAZIO)
  const [editando, setEditando] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const filtro = useFiltroAtivo()

  // classificação do conteúdo antigo
  const [tipo, setTipo] = useState<'aula' | 'material'>('aula')
  const [turmaDestino, setTurmaDestino] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')

  useEffect(() => {
    supabase
      .from('processos_seletivos')
      .select('id, titulo, periodo')
      .order('created_at', { ascending: false })
      .then(({ data }) => setSeletivos((data as Seletivo[]) ?? []))
  }, [])

  const carregarNumeros = async () => {
    const [vinc, aulas, mats, perfis, cargos] = await Promise.all([
      supabase.from('turma_membros').select('turma_id, pessoa_id, situacao'),
      supabase.from('aulas').select('id', { count: 'exact', head: true }).is('turma_id', null),
      supabase.from('materiais').select('id', { count: 'exact', head: true }).is('turma_id', null),
      supabase.from('profiles').select('id, is_admin'),
      supabase.from('pessoas_cargos').select('pessoa_id'),
    ])
    const v = (vinc.data ?? []) as Pick<Vinculo, 'turma_id' | 'pessoa_id' | 'situacao'>[]
    const porTurma: Record<string, number> = {}
    v.filter((x) => x.situacao === 'ativo').forEach((x) => (porTurma[x.turma_id] = (porTurma[x.turma_id] ?? 0) + 1))
    setContagem(porTurma)
    setSemTurma({ aulas: aulas.count ?? 0, materiais: mats.count ?? 0 })
    if (perfis.data) {
      const ligadas = new Set(v.filter((x) => x.situacao === 'ativo').map((x) => x.pessoa_id))
      const comCargo = new Set((cargos.data ?? []).map((c) => c.pessoa_id))
      setContasSemTurma(perfis.data.filter((p) => !p.is_admin && !ligadas.has(p.id) && !comCargo.has(p.id)).length)
    }
  }
  useEffect(() => {
    void carregarNumeros()
  }, [turmas])

  const salvar = async () => {
    setSalvando(true)
    const dados = {
      codigo: form.codigo.trim(),
      titulo: form.titulo.trim() || `Turma ${form.codigo.trim()}`,
      inicio: form.inicio,
      fim: form.fim,
      situacao: form.situacao,
      processo_id: form.processo_id || null,
    }
    const { error } = editando
      ? await supabase.from('turmas').update(dados).eq('id', editando)
      : await supabase.from('turmas').insert(dados)
    setSalvando(false)
    if (error) {
      console.error('[TURMAS] Erro ao salvar turma:', error)
      return toast.error(mensagemDeErro(error.code, error.message))
    }
    toast.success(editando ? 'Turma atualizada.' : 'Turma criada.')
    setForm(VAZIO)
    setEditando(null)
    await refetch()
  }

  const mudarSituacao = async (t: Turma, situacao: Turma['situacao']) => {
    const { error } = await supabase.from('turmas').update({ situacao }).eq('id', t.id)
    if (error) return toast.error(mensagemDeErro(error.code, error.message))
    toast.success(`Turma ${t.codigo}: ${rotuloSituacao(situacao).toLowerCase()}.`)
    await refetch()
  }

  const classificar = async () => {
    const { data, error } = await supabase.rpc('classificar_conteudo', { p_tipo: tipo, p_turma: turmaDestino, p_de: de, p_ate: ate })
    if (error) {
      console.error('[TURMAS] Erro ao classificar:', error)
      return toast.error(mensagemDeErro(error.code, error.message))
    }
    toast.success(`${data ?? 0} ${tipo === 'aula' ? 'aula(s)' : 'material(is)'} colocado(s) na turma.`)
    await carregarNumeros()
  }

  const alternarFiltro = async (ligar: boolean) => {
    if (ligar) {
      const aviso =
        contasSemTurma && contasSemTurma > 0
          ? `Ainda há ${contasSemTurma} conta(s) sem cargo e sem turma: elas só verão o conteúdo geral. Ligar assim mesmo?`
          : 'Ao ligar, cada pessoa passa a ver só as aulas, materiais e membros da própria turma. Dá para desligar a qualquer momento. Ligar?'
      if (!window.confirm(aviso)) return
    }
    const erro = await filtro.alterar(ligar)
    if (erro) return toast.error(mensagemDeErro(erro.code, erro.message))
    toast.success(ligar ? 'Filtro por turma ligado.' : 'Filtro por turma desligado: todos voltam a ver tudo.')
  }

  const podeSalvar = useMemo(() => /^\d{4}\.[12]$/.test(form.codigo.trim()) && form.inicio && form.fim && form.fim >= form.inicio, [form])

  return (
    <div className="space-y-6">
      <Card className="border-gold/30">
        <CardHeader>
          <CardTitle className="text-navy">Filtro por turma</CardTitle>
          <CardDescription>
            Desligado, todo mundo vê tudo, como sempre foi. Ligado, cada pessoa vê só o conteúdo geral e o da(s) turma(s) dela.
            Ligue só depois de ligar as contas às turmas.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-4">
          {filtro.ativo === null ? (
            <p className="text-sm text-navy-light">
              {filtro.erro ? 'Não foi possível ler o interruptor (a migration HIST-03 foi aplicada?).' : 'Carregando…'}
            </p>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <Switch
                  checked={filtro.ativo}
                  onCheckedChange={(v) => void alternarFiltro(v)}
                  disabled={!alteraFiltro}
                  aria-label="Filtro por turma"
                />
                <span className="text-sm font-medium text-navy">{filtro.ativo ? 'Ligado' : 'Desligado'}</span>
              </div>
              {!alteraFiltro && <span className="text-xs text-navy-light">Só admin e presidente ligam e desligam.</span>}
              {contasSemTurma !== null && (
                <Badge variant={contasSemTurma === 0 ? 'secondary' : 'destructive'}>
                  {contasSemTurma === 0 ? 'Todas as contas estão ligadas' : `${contasSemTurma} conta(s) sem cargo e sem turma`}
                </Badge>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Card className="border-gold/20">
        <CardHeader>
          <CardTitle className="text-navy">Turmas</CardTitle>
          <CardDescription>A turma atual é sempre a mais nova (a de início mais recente).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-navy-light">
                  <th className="py-2 pr-3">Turma</th>
                  <th className="pr-3">Período</th>
                  <th className="pr-3">Situação</th>
                  <th className="pr-3">Pessoas</th>
                  <th className="pr-3">Seletivo</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {turmas.map((t, i) => (
                  <tr key={t.id} className="border-b last:border-0">
                    <td className="py-2 pr-3 font-medium text-navy">
                      {t.codigo} {i === 0 && <Badge className="ml-1 bg-gold text-navy">atual</Badge>}
                    </td>
                    <td className="pr-3 text-navy-light">
                      {t.inicio.split('-').reverse().join('/')} a {t.fim.split('-').reverse().join('/')}
                    </td>
                    <td className="pr-3">{rotuloSituacao(t.situacao)}</td>
                    <td className="pr-3">{contagem[t.id] ?? 0}</td>
                    <td className="pr-3 text-navy-light">{seletivos.find((s) => s.id === t.processo_id)?.titulo ?? '—'}</td>
                    <td className="space-x-1 whitespace-nowrap py-1 text-right">
                      {t.situacao !== 'em_andamento' && (
                        <Button size="sm" variant="outline" onClick={() => void mudarSituacao(t, 'em_andamento')}>
                          Em andamento
                        </Button>
                      )}
                      {t.situacao !== 'encerrada' && (
                        <Button size="sm" variant="outline" onClick={() => void mudarSituacao(t, 'encerrada')}>
                          Encerrar
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditando(t.id)
                          setForm({ codigo: t.codigo, titulo: t.titulo, inicio: t.inicio, fim: t.fim, situacao: t.situacao, processo_id: t.processo_id ?? '' })
                        }}
                      >
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-navy-light">
            Encerrar uma turma não tira o acesso de ninguém: cada pessoa continua vendo o conteúdo do semestre dela.
          </p>

          <div className="grid gap-3 rounded-lg border border-gold/20 bg-white p-3 sm:grid-cols-3">
            <h3 className="text-sm font-semibold text-navy sm:col-span-3">{editando ? 'Editar turma' : 'Nova turma'}</h3>
            <div>
              <Label htmlFor="t-codigo">Código (ex.: 2027.1)</Label>
              <Input id="t-codigo" value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} placeholder="2027.1" />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="t-titulo">Título</Label>
              <Input id="t-titulo" value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} placeholder="Turma 2027.1" />
            </div>
            <div>
              <Label htmlFor="t-inicio">Início</Label>
              <Input id="t-inicio" type="date" value={form.inicio} onChange={(e) => setForm({ ...form, inicio: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="t-fim">Fim</Label>
              <Input id="t-fim" type="date" value={form.fim} onChange={(e) => setForm({ ...form, fim: e.target.value })} />
            </div>
            <div>
              <Label>Situação</Label>
              <Select value={form.situacao} onValueChange={(v) => setForm({ ...form, situacao: v as Turma['situacao'] })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="planejada">Planejada</SelectItem>
                  <SelectItem value="em_andamento">Em andamento</SelectItem>
                  <SelectItem value="encerrada">Encerrada</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-3">
              <Label>Processo seletivo da turma (opcional, serve para sugerir contas pelos aprovados)</Label>
              <Select value={form.processo_id || 'nenhum'} onValueChange={(v) => setForm({ ...form, processo_id: v === 'nenhum' ? '' : v })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nenhum">Nenhum</SelectItem>
                  {seletivos.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.titulo} ({s.periodo})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex gap-2 sm:col-span-3">
              <Button disabled={!podeSalvar || salvando} onClick={() => void salvar()}>
                {editando ? 'Salvar' : 'Criar turma'}
              </Button>
              {editando && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setEditando(null)
                    setForm(VAZIO)
                  }}
                >
                  Cancelar
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-gold/20">
        <CardHeader>
          <CardTitle className="text-navy">Conteúdo antigo sem turma</CardTitle>
          <CardDescription>
            Aula ou material sem turma é <strong>geral</strong>: todo membro vê. Para colocar o conteúdo de um semestre na turma dele, escolha o período (pela data do conteúdo).
            {semTurma && (
              <>
                {' '}Hoje: {semTurma.aulas} aula(s) e {semTurma.materiais} material(is) sem turma.
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-5">
          <div>
            <Label>Tipo</Label>
            <Select value={tipo} onValueChange={(v) => setTipo(v as 'aula' | 'material')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="aula">Aulas</SelectItem>
                <SelectItem value="material">Materiais</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Turma</Label>
            <Select value={turmaDestino} onValueChange={setTurmaDestino}>
              <SelectTrigger>
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent>
                {turmas.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.codigo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor="c-de">De</Label>
            <Input id="c-de" type="date" value={de} onChange={(e) => setDe(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="c-ate">Até</Label>
            <Input id="c-ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)} />
          </div>
          <div className="flex items-end">
            <Button disabled={!turmaDestino || !de || !ate || ate < de} onClick={() => void classificar()}>
              Classificar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

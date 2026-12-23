import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAcessosExtras, type PessoaResumo } from '@/hooks/useTurmas'
import { fimDoDia, mensagemDeErro, situacaoDoAcesso, type Turma } from '@/lib/turmas'

type Alvo = 'turma' | 'aula' | 'material'
interface Item {
  id: string
  titulo: string
  turma_id: string | null
}

const dataBR = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')

export function AbaAcessosExtras({ turmas, pessoas }: { turmas: Turma[]; pessoas: PessoaResumo[] }) {
  const { acessos, loading, error, refetch } = useAcessosExtras(true)
  const [aulas, setAulas] = useState<Item[]>([])
  const [materiais, setMateriais] = useState<Item[]>([])
  const [pessoaId, setPessoaId] = useState('')
  const [alvo, setAlvo] = useState<Alvo>('turma')
  const [alvoId, setAlvoId] = useState('')
  const [motivo, setMotivo] = useState('')
  const [validade, setValidade] = useState('')
  const [busca, setBusca] = useState('')

  useEffect(() => {
    // só conteúdo com turma precisa de acesso extra: o geral já é de todos
    supabase.from('aulas').select('id, titulo, turma_id').not('turma_id', 'is', null).order('data_aula', { ascending: false })
      .then(({ data }) => setAulas((data as Item[]) ?? []))
    supabase.from('materiais').select('id, titulo, turma_id').not('turma_id', 'is', null).order('data_material', { ascending: false })
      .then(({ data }) => setMateriais((data as Item[]) ?? []))
  }, [])

  const nomeDe = (id: string | null) => pessoas.find((p) => p.id === id)?.nome ?? '—'
  const codigoTurma = (id: string | null) => turmas.find((t) => t.id === id)?.codigo ?? ''
  const descreverAlvo = (a: { turma_id: string | null; aula_id: string | null; material_id: string | null }) => {
    if (a.turma_id) return `Turma ${codigoTurma(a.turma_id)} inteira`
    if (a.aula_id) return `Aula: ${aulas.find((x) => x.id === a.aula_id)?.titulo ?? '(fora da lista)'}`
    return `Material: ${materiais.find((x) => x.id === a.material_id)?.titulo ?? '(fora da lista)'}`
  }

  const opcoes: { id: string; rotulo: string }[] =
    alvo === 'turma'
      ? turmas.map((t) => ({ id: t.id, rotulo: t.codigo }))
      : (alvo === 'aula' ? aulas : materiais).map((i) => ({ id: i.id, rotulo: `${i.titulo} (${codigoTurma(i.turma_id)})` }))

  const pessoasFiltradas = pessoas.filter((p) => !busca.trim() || `${p.nome} ${p.usuario}`.toLowerCase().includes(busca.trim().toLowerCase()))
  const pode = pessoaId && alvoId && motivo.trim().length >= 3

  const conceder = async () => {
    const { error: erro } = await supabase.from('acessos_extras').insert({
      pessoa_id: pessoaId,
      turma_id: alvo === 'turma' ? alvoId : null,
      aula_id: alvo === 'aula' ? alvoId : null,
      material_id: alvo === 'material' ? alvoId : null,
      motivo: motivo.trim(),
      expira_em: fimDoDia(validade),
    })
    if (erro) {
      console.error('[TURMAS] Erro ao conceder acesso:', erro)
      return toast.error(mensagemDeErro(erro.code, erro.message))
    }
    toast.success('Acesso liberado.')
    setMotivo('')
    setValidade('')
    setAlvoId('')
    await refetch()
  }

  const revogar = async (id: string) => {
    if (!window.confirm('Revogar este acesso? O registro fica guardado.')) return
    const { error: erro } = await supabase.from('acessos_extras').update({ revogado_em: new Date().toISOString() }).eq('id', id)
    if (erro) return toast.error(mensagemDeErro(erro.code, erro.message))
    toast.success('Acesso revogado.')
    await refetch()
  }

  return (
    <div className="space-y-6">
      <Card className="border-gold/30">
        <CardHeader>
          <CardTitle className="text-navy">Liberar acesso extra</CardTitle>
          <CardDescription>
            Libera a uma pessoa outro semestre inteiro ou um conteúdo específico, além da turma dela. Fica registrado quem liberou, quando e por quê.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="x-busca">Pessoa</Label>
            <Input id="x-busca" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome" className="mb-1" />
            <Select value={pessoaId} onValueChange={setPessoaId}>
              <SelectTrigger>
                <SelectValue placeholder="Escolha a pessoa" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {pessoasFiltradas.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>O que liberar</Label>
            <Select
              value={alvo}
              onValueChange={(v) => {
                setAlvo(v as Alvo)
                setAlvoId('')
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="turma">Um semestre inteiro (turma)</SelectItem>
                <SelectItem value="aula">Uma aula</SelectItem>
                <SelectItem value="material">Um material</SelectItem>
              </SelectContent>
            </Select>
            <Select value={alvoId} onValueChange={setAlvoId}>
              <SelectTrigger>
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {opcoes.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {alvo !== 'turma' && opcoes.length === 0 && (
              <p className="text-xs text-navy-light">Nada com turma ainda: conteúdo sem turma já é visto por todos.</p>
            )}
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="x-motivo">Motivo (obrigatório)</Label>
            <Textarea id="x-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} rows={2} placeholder="Ex.: convidada para apresentar na aula de 12/03" />
          </div>
          <div>
            <Label htmlFor="x-validade">Vale até (opcional)</Label>
            <Input id="x-validade" type="date" value={validade} onChange={(e) => setValidade(e.target.value)} />
          </div>
          <div className="flex items-end">
            <Button disabled={!pode} onClick={() => void conceder()}>
              Liberar acesso
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-gold/20">
        <CardHeader>
          <CardTitle className="text-navy">Acessos liberados</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1">
          {loading && <p className="text-sm text-navy-light">Carregando…</p>}
          {error && <p className="text-sm text-red-700">Não foi possível ler os acessos (a migration HIST-03 foi aplicada?).</p>}
          {!loading && !error && acessos.length === 0 && <p className="text-sm text-navy-light">Nenhum acesso extra liberado.</p>}
          {acessos.map((a) => {
            const s = situacaoDoAcesso(a)
            return (
              <div key={a.id} className="flex flex-wrap items-start justify-between gap-2 rounded border border-gold/10 bg-white p-2 text-sm">
                <div>
                  <p className="text-navy">
                    <strong>{nomeDe(a.pessoa_id)}</strong> · {descreverAlvo(a)}{' '}
                    <Badge variant={s === 'ativo' ? 'secondary' : 'destructive'}>{s === 'ativo' ? 'ativo' : s}</Badge>
                  </p>
                  <p className="text-xs text-navy-light">
                    “{a.motivo}” · por {nomeDe(a.concedido_por)} em {dataBR(a.concedido_em)}
                    {a.expira_em && ` · vale até ${dataBR(a.expira_em)}`}
                    {a.revogado_em && ` · revogado em ${dataBR(a.revogado_em)} por ${nomeDe(a.revogado_por)}`}
                  </p>
                </div>
                {!a.revogado_em && (
                  <Button size="sm" variant="outline" onClick={() => void revogar(a.id)}>
                    Revogar
                  </Button>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}

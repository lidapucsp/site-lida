import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Copy, FolderOpen, Loader2, Save, Trash2 } from 'lucide-react'
import { formatDateBR } from '@/lib/utils'
import { LIMITE_NOME_PREDEFINICAO, type PredefinicaoEmail } from '@/lib/predefinicoesEmail'

// MAIL-03: salvar, listar, usar, duplicar e excluir predefinições do modelo escolhido.
interface Props {
  modeloNome: string
  lista: PredefinicaoEmail[]
  carregando: boolean
  erro: string | null
  /** predefinição aberta no formulário agora */
  atualId: string | null
  ocupado: boolean
  podeSalvar: boolean
  onUsar: (p: PredefinicaoEmail) => void
  onSalvarNova: (nome: string) => Promise<void>
  onAtualizar: () => Promise<void>
  onDuplicar: (p: PredefinicaoEmail) => Promise<void>
  onExcluir: (p: PredefinicaoEmail) => Promise<void>
}

export function PredefinicoesEmail({ modeloNome, lista, carregando, erro, atualId, ocupado, podeSalvar, onUsar, onSalvarNova, onAtualizar, onDuplicar, onExcluir }: Props) {
  const [nome, setNome] = useState('')
  const [fazendo, setFazendo] = useState<string | null>(null)
  const atual = lista.find((p) => p.id === atualId)

  const rodar = async (chave: string, fn: () => Promise<void>) => {
    setFazendo(chave)
    try { await fn() } finally { setFazendo(null) }
  }
  const bloqueado = ocupado || fazendo !== null

  return (
    <Card className="border-gold/20">
      <CardHeader>
        <CardTitle className="text-navy text-lg">Predefinições: {modeloNome}</CardTitle>
        <CardDescription>
          Salve o que você preencheu para reaproveitar. Para a próxima aula, abra a anterior, troque só o que mudou e salve como nova. Todas as pessoas que enviam e-mails veem estas predefinições.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5 flex-1 min-w-[220px]">
            <Label htmlFor="nome-predefinicao">Nome para salvar</Label>
            <Input id="nome-predefinicao" value={nome} maxLength={LIMITE_NOME_PREDEFINICAO} placeholder="Ex.: Prévia da aula 14/01" disabled={bloqueado} onChange={(e) => setNome(e.target.value)} />
          </div>
          <Button variant="outline" disabled={bloqueado || !nome.trim() || !podeSalvar} onClick={() => rodar('nova', async () => { await onSalvarNova(nome.trim()); setNome('') })}>
            {fazendo === 'nova' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}Salvar como nova
          </Button>
          {atual && (
            <Button variant="outline" disabled={bloqueado || !podeSalvar} onClick={() => rodar('atualizar', onAtualizar)}>
              {fazendo === 'atualizar' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}Atualizar "{atual.nome}"
            </Button>
          )}
        </div>
        {!podeSalvar && <p className="text-xs text-muted-foreground">Preencha ao menos um campo do formulário para poder salvar. Não precisa estar completo: dá para salvar e terminar depois.</p>}
        {erro && <p className="text-sm text-red-700" role="alert">{erro}</p>}
        {carregando ? <p className="text-sm text-muted-foreground">Carregando...</p>
          : lista.length === 0 ? <p className="text-sm text-muted-foreground">Ainda não há predefinições deste modelo.</p>
          : (
            <ul className="divide-y rounded-lg border">
              {lista.map((p) => (
                <li key={p.id} className={`flex flex-wrap items-center justify-between gap-2 p-3 ${p.id === atualId ? 'bg-cream' : ''}`}>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-navy truncate">{p.nome}{p.id === atualId && <span className="ml-2 text-xs text-gold-dark">(aberta)</span>}</p>
                    <p className="text-xs text-muted-foreground">Usada por último em {formatDateBR(p.ultimo_uso_em)}{p.campos.tema_aula ? ` · ${p.campos.tema_aula}` : p.campos.titulo ? ` · ${p.campos.titulo}` : ''}</p>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" disabled={bloqueado} onClick={() => onUsar(p)}><FolderOpen className="w-4 h-4 mr-1" />Usar</Button>
                    <Button size="sm" variant="outline" disabled={bloqueado} onClick={() => rodar(`dup-${p.id}`, () => onDuplicar(p))}>
                      {fazendo === `dup-${p.id}` ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <Copy className="w-4 h-4 mr-1" />}Duplicar
                    </Button>
                    <Button size="sm" variant="ghost" aria-label={`Excluir ${p.nome}`} disabled={bloqueado} onClick={() => rodar(`del-${p.id}`, () => onExcluir(p))}><Trash2 className="w-4 h-4 text-red-600" /></Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
      </CardContent>
    </Card>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ArrowDown, ArrowUp, Loader2, Plus, Trash2, Upload, X } from 'lucide-react'
import type { CampoDef } from '../../../../supabase/functions/_shared/emailModelos'
import { LIMITE_ITENS_LISTA } from '../../../../supabase/functions/_shared/emailModelos'
import { enviarFotoEmail } from '@/lib/imagemEmail'
import { itensParaLista, listaParaItens, moverItem } from '@/lib/predefinicoesEmail'

// MAIL-03: um campo do formulário do e-mail, desenhado a partir da MESMA definição (CampoDef) que valida e monta o e-mail.
interface Props {
  def: CampoDef
  valor: string
  onChange: (valor: string) => void
  disabled?: boolean
}

export function CampoEmail({ def, valor, onChange, disabled }: Props) {
  const id = `campo-${def.chave}`
  const rotulo = <Label htmlFor={id}>{def.rotulo}{def.obrigatorio ? ' *' : ''}</Label>

  if (def.tipo === 'longo') {
    return (
      <div className="space-y-1.5 md:col-span-2">
        {rotulo}
        <Textarea id={id} rows={def.max && def.max <= 600 ? 3 : 4} value={valor} placeholder={def.dica} maxLength={def.max}
          onChange={(e) => onChange(e.target.value)} disabled={disabled} />
        {def.max && def.max <= 600 && <p className="text-xs text-muted-foreground">{valor.length} de {def.max} caracteres</p>}
      </div>
    )
  }
  if (def.tipo === 'opcoes') {
    return (
      <div className="space-y-1.5">
        {rotulo}
        <Select value={valor} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger id={id}><SelectValue placeholder="Escolha" /></SelectTrigger>
          <SelectContent>{def.opcoes!.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
        </Select>
      </div>
    )
  }
  if (def.tipo === 'imagem') return <CampoImagem def={def} valor={valor} onChange={onChange} disabled={disabled} rotulo={rotulo} id={id} />
  if (def.tipo === 'lista') return <CampoLista def={def} valor={valor} onChange={onChange} disabled={disabled} />
  return (
    <div className="space-y-1.5">
      {rotulo}
      <Input id={id} type={def.tipo === 'url' ? 'url' : 'text'} value={valor} placeholder={def.dica ?? (def.tipo === 'url' ? 'https://' : undefined)}
        maxLength={def.max} onChange={(e) => onChange(e.target.value)} disabled={disabled} />
    </div>
  )
}

function CampoImagem({ valor, onChange, disabled, rotulo, id, def }: Props & { rotulo: React.ReactNode; id: string }) {
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const arquivo = useRef<HTMLInputElement>(null)

  const escolher = async (f: File | undefined) => {
    if (!f) return
    setErro(null)
    setEnviando(true)
    try {
      onChange(await enviarFotoEmail(f))
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível enviar a foto.')
    } finally {
      setEnviando(false)
      if (arquivo.current) arquivo.current.value = ''
    }
  }

  return (
    <div className="space-y-1.5 md:col-span-2">
      {rotulo}
      <div className="flex flex-wrap items-start gap-3">
        {valor && /^https:\/\//i.test(valor)
          ? <img src={valor} alt="Foto escolhida" className="w-20 h-20 rounded-full object-cover border border-gold/30 bg-cream" />
          : <div className="w-20 h-20 rounded-full border border-dashed border-gold/40 bg-cream text-xs text-muted-foreground flex items-center justify-center text-center p-2">Sem foto</div>}
        <div className="flex-1 min-w-[220px] space-y-2">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={disabled || enviando} onClick={() => arquivo.current?.click()}>
              {enviando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
              {valor ? 'Trocar foto' : 'Enviar foto do computador'}
            </Button>
            {valor && <Button type="button" variant="ghost" size="sm" disabled={disabled || enviando} onClick={() => onChange('')}><X className="w-4 h-4 mr-1" />Tirar foto</Button>}
            <input ref={arquivo} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label="Escolher arquivo da foto"
              onChange={(e) => escolher(e.target.files?.[0])} />
          </div>
          <Input id={id} type="url" value={valor} placeholder={def.dica ?? 'https://'} disabled={disabled || enviando} onChange={(e) => onChange(e.target.value)} />
          <p className="text-xs text-muted-foreground">PNG ou JPG, até 2 MB. A foto é recortada em quadrado (centro) e reduzida antes de enviar. Também dá para colar o endereço de uma foto que já está na internet.</p>
          {erro && <p className="text-xs text-red-700" role="alert">{erro}</p>}
        </div>
      </div>
    </div>
  )
}

function CampoLista({ def, valor, onChange, disabled }: Props) {
  const max = def.max ?? LIMITE_ITENS_LISTA
  // Itens em edição (podem incluir um em branco, o espaço do próximo). O valor do formulário só leva os preenchidos.
  const [itens, setItens] = useState<string[]>(() => (valor ? listaParaItens(valor) : []))
  const normaliza = (l: string[]) => itensParaLista(l.map((x) => x.trim()).filter(Boolean))
  useEffect(() => {
    // o valor mudou por fora (predefinição carregada, outro modelo): refaz a lista
    if (valor !== normaliza(itens)) setItens(valor ? listaParaItens(valor) : [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor])
  const salvar = (novos: string[]) => { setItens(novos); onChange(normaliza(novos)) }
  const trocar = (i: number, t: string) => salvar(itens.map((x, k) => (k === i ? t.replace(/\n/g, ' ') : x)))

  return (
    <div className="space-y-2 md:col-span-2">
      <Label>{def.rotulo}</Label>
      {itens.length === 0 && <p className="text-xs text-muted-foreground">{def.dica ?? 'Nenhum item ainda.'}</p>}
      <ul className="space-y-2">
        {itens.map((item, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span className="w-5 text-xs text-muted-foreground text-right">{i + 1}.</span>
            <Input aria-label={`Item ${i + 1}`} value={item} disabled={disabled} maxLength={200} onChange={(e) => trocar(i, e.target.value)} />
            <Button type="button" variant="ghost" size="icon" aria-label={`Subir item ${i + 1}`} disabled={disabled || i === 0} onClick={() => salvar(moverItem(itens, i, -1))}><ArrowUp className="w-4 h-4" /></Button>
            <Button type="button" variant="ghost" size="icon" aria-label={`Descer item ${i + 1}`} disabled={disabled || i === itens.length - 1} onClick={() => salvar(moverItem(itens, i, 1))}><ArrowDown className="w-4 h-4" /></Button>
            <Button type="button" variant="ghost" size="icon" aria-label={`Remover item ${i + 1}`} disabled={disabled} onClick={() => salvar(itens.filter((_, k) => k !== i))}><Trash2 className="w-4 h-4 text-red-600" /></Button>
          </li>
        ))}
      </ul>
      <Button type="button" variant="outline" size="sm" disabled={disabled || itens.length >= max} onClick={() => salvar([...itens, ''])}>
        <Plus className="w-4 h-4 mr-1" />Adicionar item
      </Button>
      <span className="text-xs text-muted-foreground ml-2">{itens.length} de {max}</span>
    </div>
  )
}

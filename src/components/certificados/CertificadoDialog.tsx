/**
 * Emissão de certificados (AUTO-02) a partir da presença: uma pessoa ou todos os presentes de uma aula/oficina.
 * Pré-visualiza, registra no banco (emitir_certificados) e baixa o PDF desenhado no navegador. O PDF não é guardado.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Download, Eye, Settings2 } from 'lucide-react'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { baixarImagem, baixarImagemDoSite, emitirCertificados, useAssinaturas, useEmissoes, useFundos } from '@/hooks/useCertificados'
import { gerarPdf, HORAS_PADRAO, lerHoras, TEXTO_PADRAO, VARIAVEIS, type AssinaturaPdf, type OpcoesPdf } from '@/lib/certificado'
import { chave, type Aluno, type Encontro } from '@/lib/presenca'
import { CertificadoImagens } from './CertificadoImagens'

interface Props {
  aberto: boolean
  onFechar: () => void
  encontros: Encontro[]
  alunos: Aluno[]
  marcadas: Set<string>
  /** Atividade e pessoa de onde o botão foi clicado (pessoa vazia = todos os presentes). */
  inicial: { encontroId: string; alunoId?: string }
  /** Presidente, admin e admin do painel: cadastram assinaturas e fundos. */
  podeGerir: boolean
}

const dataCurta = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

export default function CertificadoDialog({ aberto, onFechar, encontros, alunos, marcadas, inicial, podeGerir }: Props) {
  const assin = useAssinaturas(aberto)
  const fundos = useFundos(aberto)
  const emissoes = useEmissoes()

  const [encontroId, setEncontroId] = useState(inicial.encontroId)
  const [escolha, setEscolha] = useState<Set<string> | null>(inicial.alunoId ? new Set([inicial.alunoId]) : null)
  const [horasEd, setHorasEd] = useState<string | null>(null)
  const [textoEd, setTextoEd] = useState<string | null>(null)
  const [assinEd, setAssinEd] = useState<Set<string> | null>(null)
  const [fundoId, setFundoId] = useState('padrao')
  const [gerindo, setGerindo] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [previa, setPrevia] = useState<string | null>(null)
  const urlAtual = useRef<string | null>(null)

  const horasTexto = horasEd ?? (emissoes.ultimo ? String(emissoes.ultimo.horas).replace('.', ',') : HORAS_PADRAO)
  const texto = textoEd ?? emissoes.ultimo?.texto ?? TEXTO_PADRAO
  const horas = lerHoras(horasTexto)
  const encontro = encontros.find((e) => e.id === encontroId)
  const presentes = useMemo(() => alunos.filter((a) => marcadas.has(chave(a.aprovado_id, encontroId))), [alunos, marcadas, encontroId])
  const jaEmitidos = (id: string) => emissoes.porPessoa.get(`${id}|${encontroId}`) ?? 0
  // padrão: só quem ainda não recebeu; quem já recebeu entra se a pessoa marcar de propósito
  const padraoNovos = () => new Set(presentes.filter((p) => jaEmitidos(p.aprovado_id) === 0).map((p) => p.aprovado_id))
  const selecionados = presentes.filter((a) => (escolha ?? padraoNovos()).has(a.aprovado_id))
  const repetidos = selecionados.filter((a) => jaEmitidos(a.aprovado_id) > 0)
  const [confirmando, setConfirmando] = useState(false)
  const marcadasAssin = assinEd ?? new Set(assin.assinaturas.filter((a) => a.padrao).map((a) => a.id))

  useEffect(
    () => () => {
      if (urlAtual.current) URL.revokeObjectURL(urlAtual.current)
    },
    [],
  )
  const limparPrevia = () => {
    if (urlAtual.current) URL.revokeObjectURL(urlAtual.current)
    urlAtual.current = null
    setPrevia(null)
  }

  /** Junta as imagens (assinaturas, fundo, logo) e desenha o PDF. */
  const montar = async (itens: Parameters<typeof gerarPdf>[0]) => {
    const escolhidas = assin.assinaturas.filter((a) => marcadasAssin.has(a.id))
    const fundo = fundoId === 'padrao' ? null : fundos.fundos.find((f) => f.id === fundoId)
    const [imagens, fundoBytes, logo, mascote] = await Promise.all([
      Promise.all(escolhidas.map((a) => baixarImagem(a.arquivo))),
      fundo ? baixarImagem(fundo.arquivo) : Promise.resolve(null),
      fundo ? Promise.resolve(null) : baixarImagemDoSite('/LIDA-logo-sem-escrita.PNG'),
      fundo ? Promise.resolve(null) : baixarImagemDoSite('/Mascote.PNG'),
    ])
    const assinaturas: AssinaturaPdf[] = escolhidas.map((a, i) => ({ nome: a.nome, cargo: a.cargo, imagem: imagens[i] }))
    const opcoes: OpcoesPdf = { texto, assinaturas, fundo: fundoBytes, logo, mascote }
    return gerarPdf(itens, opcoes)
  }
  const blob = (b: Uint8Array) => new Blob([b.slice().buffer], { type: 'application/pdf' })

  const validar = (): string | null => {
    if (!encontro) return 'Escolha a atividade.'
    if (selecionados.length === 0) return 'Escolha ao menos uma pessoa presente.'
    if (horas === null) return 'Informe as horas (de 0,5 a 200).'
    if (!texto.trim()) return 'O texto do certificado não pode ficar vazio.'
    if (texto.length > 2000) return 'O texto passa de 2000 caracteres.'
    return null
  }

  const previsualizar = async () => {
    const erro = validar()
    if (erro || !encontro || horas === null) return void toast.error(erro)
    setOcupado(true)
    try {
      const bytes = await montar([{ nome: selecionados[0].nome, atividade: encontro.titulo, data: encontro.data, horas }])
      limparPrevia()
      urlAtual.current = URL.createObjectURL(blob(bytes))
      setPrevia(urlAtual.current)
    } catch (e) {
      console.error('[CERTIFICADOS] Erro na pré-visualização:', e)
      toast.error(e instanceof Error ? e.message : 'Não foi possível montar a pré-visualização.')
    } finally {
      setOcupado(false)
    }
  }

  const gerar = async (reemitir = false) => {
    const erro = validar()
    if (erro || !encontro || horas === null) return void toast.error(erro)
    setConfirmando(false)
    setOcupado(true)
    try {
      const linhas = await emitirCertificados({
        reemitir,
        calendario: encontro.id,
        aprovados: selecionados.map((a) => a.aprovado_id),
        horas,
        texto,
        assinaturas: [...marcadasAssin].filter((id) => assin.assinaturas.some((a) => a.id === id)),
      })
      // usa o que o banco registrou (nome, atividade, data), não o que a tela mostrava
      const bytes = await montar(linhas.map((l) => ({ nome: l.nome, atividade: l.atividade, data: l.data_atividade, horas: Number(l.horas), codigo: l.codigo })))
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob(bytes))
      a.download = `certificados-${encontro.titulo.replace(/[^\w-]+/g, '-').slice(0, 40)}-${linhas.length}.pdf`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      toast.success(linhas.length === 1 ? 'Certificado gerado e registrado.' : `${linhas.length} certificados gerados e registrados.`)
      void emissoes.refetch()
    } catch (e) {
      console.error('[CERTIFICADOS] Erro ao gerar:', e)
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar.')
    } finally {
      setOcupado(false)
    }
  }

  const alternarPessoa = (id: string) => {
    const base = new Set(escolha ?? padraoNovos())
    if (base.has(id)) base.delete(id)
    else base.add(id)
    setEscolha(base)
    limparPrevia()
  }
  const alternarAssin = (id: string) => {
    const base = new Set(marcadasAssin)
    if (base.has(id)) base.delete(id)
    else base.add(id)
    setAssinEd(base)
    limparPrevia()
  }

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto p-4 sm:p-6 [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Certificados</DialogTitle>
          <DialogDescription>Escolha a atividade e as pessoas, confira a pré-visualização e gere o PDF. Cada emissão fica registrada com um código.</DialogDescription>
        </DialogHeader>

        <label className="text-xs font-medium text-navy-light">
          Atividade
          <Select
            value={encontroId}
            onValueChange={(v) => {
              setEncontroId(v)
              setEscolha(null)
              limparPrevia()
            }}
          >
            <SelectTrigger className="mt-1 bg-white" aria-label="Atividade">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {encontros.map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {dataCurta(e.data)} · {e.titulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        <fieldset className="rounded-lg border border-gold/20 p-2">
          <legend className="px-1 text-xs font-medium text-navy-light">
            Pessoas presentes ({selecionados.length}/{presentes.length})
          </legend>
          {presentes.length === 0 ? (
            <p className="px-1 py-2 text-sm text-navy-light">Ninguém com presença marcada nessa atividade.</p>
          ) : (
            <>
              <div className="mb-1 flex gap-3 px-1 text-xs">
                <button type="button" className="text-gold-dark underline" onClick={() => { setEscolha(null); limparPrevia() }}>
                  Só quem ainda não recebeu
                </button>
                <button type="button" className="text-gold-dark underline" onClick={() => { setEscolha(new Set(presentes.map((p) => p.aprovado_id))); limparPrevia() }}>
                  Todos
                </button>
                <button type="button" className="text-gold-dark underline" onClick={() => { setEscolha(new Set()); limparPrevia() }}>
                  Nenhum
                </button>
              </div>
              <ul className="max-h-40 overflow-y-auto">
                {presentes.map((a) => {
                  const ja = jaEmitidos(a.aprovado_id)
                  return (
                    <li key={a.aprovado_id}>
                      <label className="flex min-h-10 items-center gap-2 px-1 text-sm">
                        <input type="checkbox" className="h-5 w-5 accent-gold-dark" checked={selecionados.includes(a)} onChange={() => alternarPessoa(a.aprovado_id)} />
                        <span className="min-w-0 flex-1 truncate">{a.nome}</span>
                        {ja > 0 && <span className="shrink-0 rounded bg-gold/20 px-1.5 text-xs text-navy">já emitido{ja > 1 ? ` (${ja}×)` : ''}</span>}
                      </label>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-[8rem_1fr]">
          <label className="text-xs font-medium text-navy-light">
            Horas
            <Input
              value={horasTexto}
              onChange={(e) => { setHorasEd(e.target.value); limparPrevia() }}
              inputMode="decimal"
              aria-label="Horas"
              aria-invalid={horas === null}
              className="mt-1 bg-white"
            />
            {horas === null && <span className="text-red-800">de 0,5 a 200</span>}
          </label>
          <label className="text-xs font-medium text-navy-light">
            Texto do certificado
            <Textarea value={texto} onChange={(e) => { setTextoEd(e.target.value); limparPrevia() }} rows={4} maxLength={2000} aria-label="Texto do certificado" className="mt-1 bg-white text-sm" />
            <span className="block">
              Variáveis: {VARIAVEIS.join(' ')}.{' '}
              <button type="button" className="text-gold-dark underline" onClick={() => { setTextoEd(TEXTO_PADRAO); limparPrevia() }}>
                Usar o texto padrão
              </button>
            </span>
          </label>
        </div>

        <fieldset className="rounded-lg border border-gold/20 p-2">
          <legend className="px-1 text-xs font-medium text-navy-light">Assinaturas neste lote</legend>
          {assin.loading ? (
            <p className="px-1 text-sm text-navy-light">Carregando…</p>
          ) : assin.assinaturas.length === 0 ? (
            <p className="px-1 text-sm text-navy-light">Nenhuma assinatura cadastrada. {podeGerir ? 'Cadastre abaixo, em “Assinaturas e fundos”.' : 'Peça à presidência para cadastrar.'}</p>
          ) : (
            assin.assinaturas.map((a) => (
              <label key={a.id} className="flex min-h-10 items-center gap-2 px-1 text-sm">
                <input type="checkbox" className="h-5 w-5 accent-gold-dark" checked={marcadasAssin.has(a.id)} onChange={() => alternarAssin(a.id)} />
                {a.nome} <span className="text-navy-light">· {a.cargo}</span>
              </label>
            ))
          )}
        </fieldset>

        <label className="text-xs font-medium text-navy-light">
          Fundo
          <Select value={fundoId} onValueChange={(v) => { setFundoId(v); limparPrevia() }}>
            <SelectTrigger className="mt-1 bg-white" aria-label="Fundo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="padrao">Padrão LIDA (navy, dourado e creme)</SelectItem>
              {fundos.fundos.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>

        {podeGerir && (
          <div>
            <Button type="button" variant="outline" size="sm" onClick={() => setGerindo((v) => !v)} aria-expanded={gerindo}>
              <Settings2 /> Assinaturas e fundos
            </Button>
            {gerindo && (
              <div className="mt-2">
                <CertificadoImagens assin={assin} fundos={fundos} />
              </div>
            )}
          </div>
        )}

        {previa && (
          <div className="space-y-1">
            <iframe src={previa} title="Pré-visualização do certificado" className="h-64 w-full rounded border border-gold/30 bg-white sm:h-96" />
            <a href={previa} target="_blank" rel="noopener noreferrer" className="text-xs text-gold-dark underline">
              Abrir a pré-visualização em outra aba
            </a>
            <p className="text-xs text-navy-light">Mostra a primeira pessoa da lista; os demais seguem o mesmo modelo.</p>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={ocupado} onClick={() => void previsualizar()}>
            <Eye /> Pré-visualizar
          </Button>
          <Button type="button" disabled={ocupado} onClick={() => (repetidos.length > 0 ? setConfirmando(true) : void gerar())}>
            <Download /> {selecionados.length > 1 ? `Gerar ${selecionados.length} certificados` : 'Gerar certificado'}
          </Button>
        </div>
      </DialogContent>

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Emitir outro certificado?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p>
                  {repetidos.length === 1 ? 'Esta pessoa já recebeu' : `${repetidos.length} pessoas já receberam`} certificado desta atividade. Emitir outro gera um novo código; o anterior continua válido.
                </p>
                <ul className="mt-2 max-h-32 list-disc overflow-y-auto pl-5">
                  {repetidos.map((a) => (
                    <li key={a.aprovado_id}>
                      {a.nome}: já recebeu {jaEmitidos(a.aprovado_id)} certificado(s)
                    </li>
                  ))}
                </ul>
                {selecionados.length > repetidos.length && <p className="mt-2">As outras {selecionados.length - repetidos.length} pessoa(s) recebem o primeiro certificado.</p>}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void gerar(true)}>Emitir outro com novo código</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  )
}

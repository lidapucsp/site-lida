import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Progress } from '@/components/ui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Loader2, Mail, Send, AlertCircle, CheckCircle2, FlaskConical } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import {
  MODELOS, URL_SITE_PADRAO, acharModelo, gerarEmail, validarCampos,
} from '../../../supabase/functions/_shared/emailModelos'

// MAIL-02: escolhe o modelo, preenche, vê a prévia, escolhe quem recebe, manda o teste e depois o envio real.
// A prévia usa o MESMO código que monta o e-mail na função. Quem confere se a pessoa pode enviar,
// quem são os destinatários e os limites é a função send-email (aqui é só a tela).

type TipoDest = 'todos' | 'cargo' | 'manual'

// O formulário fica guardado neste navegador (localStorage) para sobreviver a recarregar a página e a trocar de aba:
// a função só deixa continuar um envio se o conteúdo for exatamente o mesmo.
const CHAVE_RASCUNHO = 'lida.email.rascunho'
interface Rascunho { modelo: string; campos: Record<string, string>; assunto: string }
function lerRascunho(): Rascunho | null {
  try {
    const r = JSON.parse(localStorage.getItem(CHAVE_RASCUNHO) ?? 'null')
    return r && typeof r.modelo === 'string' && acharModelo(r.modelo) && typeof r.campos === 'object' ? r : null
  } catch { return null }
}
const chaveEnvio = (id: string) => `lida.email.envio.${id}`
interface Pendente {
  id: string; modelo: string; assunto: string; total: number; processados: number; enviados: number
  status: string; criado_em: string
}

const CARGOS = [
  { id: 'presidente', nome: 'Presidente' },
  { id: 'diretor', nome: 'Diretores' },
  { id: 'colaborador', nome: 'Colaboradores' },
  { id: 'admin', nome: 'Administradores (cargo)' },
]
const AREAS = [
  { id: 'todas', nome: 'Todas as áreas' },
  { id: 'marketing', nome: 'Marketing' },
  { id: 'academico', nome: 'Acadêmico' },
  { id: 'administrativo', nome: 'Administrativo' },
  { id: 'tecnologia', nome: 'Tecnologia' },
  { id: 'parcerias', nome: 'Parcerias' },
]

interface Progresso {
  envio_id: string
  total: number
  processados: number
  enviados: number
  falhas_total: number
  falhas: { e: string; m: string }[]
  concluido: boolean
  interrompido: boolean
  motivo_interrupcao?: string
}

async function chamarFuncao(corpo: Record<string, unknown>) {
  const { data: { session }, error } = await supabase.auth.getSession()
  if (error || !session) throw new Error('Sessão expirada. Faça login novamente.')
  const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify(corpo),
  })
  const dados = await resp.json().catch(() => ({}))
  if (!resp.ok || !dados?.success) throw new Error(dados?.error || `Erro ${resp.status}`)
  return dados
}

export function AdminEnvioEmail({ onEnviado }: { onEnviado?: () => void }) {
  const { toast } = useToast()
  const { user } = useAuth()
  const inicial = useMemo(() => lerRascunho(), [])
  const [modeloId, setModeloId] = useState(inicial?.modelo ?? MODELOS[0].id)
  const [campos, setCampos] = useState<Record<string, string>>(inicial?.campos ?? {})
  const [assunto, setAssunto] = useState(inicial?.assunto ?? '')
  const [pendentes, setPendentes] = useState<Pendente[]>([])
  const [tipoDest, setTipoDest] = useState<TipoDest>('todos')
  const [cargo, setCargo] = useState('diretor')
  const [area, setArea] = useState('todas')
  const [emails, setEmails] = useState('')
  const [ocupado, setOcupado] = useState<'teste' | 'envio' | null>(null)
  const [progresso, setProgresso] = useState<Progresso | null>(null)
  const [erroEnvio, setErroEnvio] = useState<string | null>(null)
  const [confirmou, setConfirmou] = useState(false)
  const parar = useRef(false)

  const modelo = acharModelo(modeloId)!

  useEffect(() => {
    try { localStorage.setItem(CHAVE_RASCUNHO, JSON.stringify({ modelo: modeloId, campos, assunto })) } catch { /* sem armazenamento */ }
  }, [modeloId, campos, assunto])

  // Envios meus em andamento ou interrompidos (a RLS já limita a leitura a admin e presidente)
  const carregarPendentes = useCallback(async () => {
    if (!user) return
    const { data } = await supabase
      .from('envios_email')
      .select('id, modelo, assunto, total, processados, enviados, status, criado_em')
      .eq('enviado_por', user.id)
      .in('status', ['em_andamento', 'interrompido'])
      .neq('modelo', 'teste')
      .order('criado_em', { ascending: false })
      .limit(5)
    setPendentes((data ?? []) as Pendente[])
  }, [user])
  useEffect(() => { carregarPendentes() }, [carregarPendentes])
  const prep = useMemo(() => validarCampos(modelo, campos, assunto), [modelo, campos, assunto])
  const assuntoFinal = assunto.trim() || (prep.erros.length ? modelo.assunto(prep.campos) : prep.assunto)

  const previa = useMemo(() => {
    // Mesmo com campos faltando, mostra a prévia com o que já foi preenchido
    const tolerante = validarCampos(modelo, campos, assunto)
    try {
      return gerarEmail(modelo, tolerante.campos, assuntoFinal || modelo.nome, {
        urlSite: URL_SITE_PADRAO, emailContato: 'contato@lida.exemplo', nome: 'Nome',
      }).html
    } catch {
      return ''
    }
  }, [modelo, campos, assunto, assuntoFinal])

  const listaManual = emails.split(/[\s,;]+/).filter(Boolean)
  const destinatarios = tipoDest === 'todos' ? { tipo: 'todos' }
    : tipoDest === 'cargo' ? { tipo: 'cargo', cargo, ...(area !== 'todas' ? { area_id: area } : {}) }
    : { tipo: 'manual', emails }
  const destinoOk = tipoDest !== 'manual' || listaManual.length > 0
  const destinoTexto = tipoDest === 'todos' ? 'TODAS as contas cadastradas'
    : tipoDest === 'cargo' ? `${CARGOS.find((c) => c.id === cargo)?.nome} ${area !== 'todas' ? `(${AREAS.find((a) => a.id === area)?.nome})` : ''}`
    : `${listaManual.length} e-mail(s) da lista`

  const corpoBase = { modelo: modeloId, campos, assunto: assunto.trim() || undefined }

  const enviarTeste = async () => {
    setOcupado('teste')
    try {
      const r = await chamarFuncao({ ...corpoBase, acao: 'teste' })
      toast({ title: 'Teste enviado', description: r.message })
    } catch (e) {
      toast({ title: 'Erro no teste', description: e instanceof Error ? e.message : 'Erro desconhecido', variant: 'destructive' })
    } finally {
      setOcupado(null)
    }
  }

  // Chama a função lote a lote até terminar (ou até a função interromper por limite)
  const enviar = async (retomarId?: string, conteudo?: Rascunho) => {
    if (!retomarId && !confirm(`Enviar "${assuntoFinal}" para ${destinoTexto}? Não dá para desfazer.`)) return
    setOcupado('envio')
    setErroEnvio(null)
    parar.current = false
    let envioId = retomarId
    try {
      for (;;) {
        const r: Progresso = await chamarFuncao({
          ...(conteudo ? { modelo: conteudo.modelo, campos: conteudo.campos, assunto: conteudo.assunto.trim() || undefined } : corpoBase),
          acao: 'enviar', destinatarios, envio_id: envioId,
        })
        envioId = r.envio_id
        setProgresso(r)
        try { localStorage.setItem(chaveEnvio(r.envio_id), JSON.stringify(conteudo ?? { modelo: modeloId, campos, assunto })) } catch { /* ok */ }
        if (r.concluido) {
          toast({ title: 'Envio concluído', description: `${r.enviados} de ${r.total} enviados${r.falhas_total ? `, ${r.falhas_total} com falha` : ''}.` })
          setConfirmou(false)
          try { localStorage.removeItem(chaveEnvio(r.envio_id)) } catch { /* ok */ }
          carregarPendentes()
          onEnviado?.()
          break
        }
        if (r.interrompido) {
          setErroEnvio(`Envio interrompido: ${r.motivo_interrupcao ?? 'limite atingido'}. Quando o problema passar, use "Retomar envio".`)
          onEnviado?.()
          break
        }
        if (parar.current) {
          setErroEnvio('Você pausou o envio. Use "Retomar envio" para continuar de onde parou.')
          break
        }
      }
    } catch (e) {
      setErroEnvio(`${e instanceof Error ? e.message : 'Erro desconhecido.'}${envioId ? ' O envio ficou parcial: use "Retomar envio" (sem alterar nada no formulário).' : ''}`)
      if (envioId) setProgresso((p) => p ?? { envio_id: envioId!, total: 0, processados: 0, enviados: 0, falhas_total: 0, falhas: [], concluido: false, interrompido: true })
    } finally {
      setOcupado(null)
      carregarPendentes()
    }
  }

  // Retomar um envio da lista (pode ser de outra sessão do navegador ou depois de recarregar a página)
  const retomarPendente = async (p: Pendente) => {
    setProgresso({ envio_id: p.id, total: p.total, processados: p.processados, enviados: p.enviados, falhas_total: 0, falhas: [], concluido: false, interrompido: true })
    setErroEnvio(null)
    let guardado: Rascunho | null = null
    try { guardado = JSON.parse(localStorage.getItem(chaveEnvio(p.id)) ?? 'null') } catch { guardado = null }
    if (guardado && acharModelo(guardado.modelo)) {
      setModeloId(guardado.modelo); setCampos(guardado.campos); setAssunto(guardado.assunto)
      setConfirmou(true)
      await enviar(p.id, { modelo: guardado.modelo, campos: guardado.campos, assunto: guardado.assunto })
    } else {
      // Sem o conteúdo guardado: a pessoa preenche de novo, igual ao original, e clica em Retomar envio
      if (acharModelo(p.modelo)) { setModeloId(p.modelo); setCampos({}); setAssunto(p.assunto) }
      setErroEnvio(`Preencha o formulário com o mesmo conteúdo do envio "${p.assunto}" e clique em "Retomar envio". A função recusa se algo for diferente.`)
    }
  }

  const pct = progresso && progresso.total ? Math.round((progresso.processados / progresso.total) * 100) : 0
  const podeRetomar = progresso && !progresso.concluido && ocupado === null
  const podeEnviar = prep.erros.length === 0 && destinoOk && confirmou && ocupado === null && !podeRetomar

  return (
    <div className="space-y-6">
      {pendentes.length > 0 && (
        <Card className="border-amber-300 bg-amber-50">
          <CardHeader>
            <CardTitle className="text-navy text-lg">Envios para retomar</CardTitle>
            <CardDescription>Estes envios pararam no meio (página recarregada, limite do Gmail ou falha de conexão). Retome em vez de enviar de novo, para ninguém receber duas vezes.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {pendentes.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-navy">{p.assunto} · {p.processados} de {p.total} ({p.status === 'interrompido' ? 'interrompido' : 'em andamento'})</span>
                <Button size="sm" variant="outline" disabled={ocupado !== null} onClick={() => retomarPendente(p)}>Retomar</Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="border-gold/20">
        <CardHeader>
          <CardTitle className="text-navy flex items-center gap-2"><Mail className="w-5 h-5" />Novo e-mail</CardTitle>
          <CardDescription>Escolha o modelo, preencha os campos e veja a prévia. Cada pessoa recebe o seu e-mail, com o próprio nome e sem ver os endereços dos outros.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label>Modelo</Label>
            <Select value={modeloId} onValueChange={(v) => { setModeloId(v); setCampos({}); setAssunto(''); setProgresso(null); setErroEnvio(null) }} disabled={ocupado !== null}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {MODELOS.map((m) => <SelectItem key={m.id} value={m.id}>{m.nome}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{modelo.descricao}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {modelo.campos.map((c) => (
              <div key={c.chave} className={`space-y-1.5 ${c.tipo === 'longo' ? 'md:col-span-2' : ''}`}>
                <Label htmlFor={`campo-${c.chave}`}>{c.rotulo}{c.obrigatorio ? ' *' : ''}</Label>
                {c.tipo === 'longo' ? (
                  <Textarea id={`campo-${c.chave}`} rows={4} value={campos[c.chave] ?? ''} placeholder={c.dica}
                    onChange={(e) => setCampos({ ...campos, [c.chave]: e.target.value })} disabled={ocupado !== null} />
                ) : c.tipo === 'opcoes' ? (
                  <Select value={campos[c.chave] ?? ''} onValueChange={(v) => setCampos({ ...campos, [c.chave]: v })} disabled={ocupado !== null}>
                    <SelectTrigger id={`campo-${c.chave}`}><SelectValue placeholder="Escolha" /></SelectTrigger>
                    <SelectContent>{c.opcoes!.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Input id={`campo-${c.chave}`} type={c.tipo === 'url' ? 'url' : 'text'} value={campos[c.chave] ?? ''} placeholder={c.dica ?? (c.tipo === 'url' ? 'https://' : undefined)}
                    onChange={(e) => setCampos({ ...campos, [c.chave]: e.target.value })} disabled={ocupado !== null} />
                )}
              </div>
            ))}
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="assunto-email">Assunto</Label>
              <Input id="assunto-email" value={assunto} onChange={(e) => setAssunto(e.target.value)} disabled={ocupado !== null}
                placeholder={prep.erros.length ? 'O assunto sugerido aparece quando os campos estiverem preenchidos' : prep.assunto} />
              <p className="text-xs text-muted-foreground">Deixe em branco para usar o assunto sugerido do modelo.</p>
            </div>
          </div>

          {prep.erros.length > 0 && (
            <Alert><AlertCircle className="h-4 w-4" /><AlertDescription className="text-sm">
              Falta ajustar: {prep.erros.slice(0, 4).join(' ')}
            </AlertDescription></Alert>
          )}
        </CardContent>
      </Card>

      <Card className="border-gold/20">
        <CardHeader>
          <CardTitle className="text-navy text-lg">Prévia</CardTitle>
          <CardDescription>Assim o e-mail chega (a logo e o contato do rodapé aparecem como no envio real; o nome é um exemplo).</CardDescription>
        </CardHeader>
        <CardContent>
          <iframe title="Prévia do e-mail" srcDoc={previa} sandbox="" className="w-full h-[640px] border rounded-lg bg-white" />
        </CardContent>
      </Card>

      <Card className="border-gold/20">
        <CardHeader>
          <CardTitle className="text-navy text-lg">Quem recebe</CardTitle>
          <CardDescription>A lista é montada pelo servidor na hora do envio.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Destinatários</Label>
              <Select value={tipoDest} onValueChange={(v) => setTipoDest(v as TipoDest)} disabled={ocupado !== null}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os cadastrados</SelectItem>
                  <SelectItem value="cargo">Por cargo e área</SelectItem>
                  <SelectItem value="manual">Lista de e-mails (colar)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {tipoDest === 'cargo' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Cargo</Label>
                  <Select value={cargo} onValueChange={setCargo} disabled={ocupado !== null}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{CARGOS.map((c) => <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Área</Label>
                  <Select value={area} onValueChange={setArea} disabled={ocupado !== null || cargo === 'presidente' || cargo === 'admin'}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{AREAS.map((a) => <SelectItem key={a.id} value={a.id}>{a.nome}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </div>
          {tipoDest === 'manual' && (
            <div className="space-y-1.5">
              <Label htmlFor="lista-emails">E-mails (separe por vírgula, espaço ou linha)</Label>
              <Textarea id="lista-emails" rows={4} value={emails} onChange={(e) => setEmails(e.target.value)} disabled={ocupado !== null} />
              <p className="text-xs text-muted-foreground">{listaManual.length} endereço(s). Para resultado do processo seletivo, envie a uma pessoa por vez.</p>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Turma: ainda não há ligação confiável entre os aprovados da turma e as contas do site, então use "lista de e-mails" para uma turma.
          </p>
        </CardContent>
      </Card>

      <Card className="border-gold/20">
        <CardContent className="pt-6 space-y-4">
          <Alert><AlertCircle className="h-4 w-4" /><AlertDescription className="text-sm">
            O Gmail limita o número de e-mails por dia (a função tem um teto por envio e por dia). Confira a prévia e mande o teste para você antes do envio real.
          </AlertDescription></Alert>

          {progresso && (
            <div className="space-y-2" aria-live="polite">
              <Progress value={pct} />
              <p className="text-sm text-navy">
                {progresso.processados} de {progresso.total} · {progresso.enviados} enviados
                {progresso.falhas_total > 0 && <span className="text-red-600"> · {progresso.falhas_total} com falha</span>}
                {progresso.concluido && <CheckCircle2 className="inline w-4 h-4 ml-2 text-green-600" />}
              </p>
              {progresso.falhas.length > 0 && (
                <ul className="text-xs text-red-700 list-disc pl-5">
                  {progresso.falhas.map((f) => <li key={f.e}>{f.e}: {f.m}</li>)}
                </ul>
              )}
            </div>
          )}
          {erroEnvio && <Alert variant="destructive"><AlertCircle className="h-4 w-4" /><AlertDescription className="text-sm">{erroEnvio}</AlertDescription></Alert>}

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={confirmou} onChange={(e) => setConfirmou(e.target.checked)} disabled={ocupado !== null} />
            Conferi a prévia e o teste. Enviar para: <strong>{destinoTexto}</strong>
          </label>

          <div className="flex flex-wrap justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={enviarTeste} disabled={prep.erros.length > 0 || ocupado !== null}>
              {ocupado === 'teste' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FlaskConical className="w-4 h-4 mr-2" />}
              Enviar teste para mim
            </Button>
            {podeRetomar && (
              <Button variant="outline" onClick={() => enviar(progresso!.envio_id)}>Retomar envio</Button>
            )}
            {ocupado === 'envio' && (
              <Button variant="outline" onClick={() => { parar.current = true }}>Pausar</Button>
            )}
            <Button onClick={() => enviar()} disabled={!podeEnviar} className="bg-navy hover:bg-navy-dark text-cream">
              {ocupado === 'envio' ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Enviando...</> : <><Send className="w-4 h-4 mr-2" />Enviar</>}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export default AdminEnvioEmail

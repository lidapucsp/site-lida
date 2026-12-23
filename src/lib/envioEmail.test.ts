// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  classificarErro, emailValido, enviarLote, lerConfig, normalizarDestinatarios, separarEmails, tratarEnvio,
  type DepsEnvio, type RegistroEnvio, type Smtp,
} from '../../supabase/functions/_shared/envioEmail'

const config = { tetoPorEnvio: 10, tetoDiario: 15, tamanhoLote: 3, pausaMs: 0, tentativas: 3, orcamentoMs: 90000 }
const campos = { titulo: 'Recesso', paragrafo_1: 'Aviso fictício.', assinatura: 'Ana Teste' }
const corpoBase = { acao: 'enviar', modelo: 'comunicado', campos, destinatarios: { tipo: 'manual', emails: '' } }

function criar(opcoes: { falhar?: Record<string, string[]>; usuarios?: { id: string; email: string | null; nome: string | null }[]; enviadosHoje?: number } = {}) {
  const enviados: { para: string; assunto: string; html: string; texto: string }[] = []
  const tentativas: Record<string, number> = {}
  const smtp: Smtp = {
    async enviar(m) {
      tentativas[m.para] = (tentativas[m.para] ?? 0) + 1
      const erros = opcoes.falhar?.[m.para]
      if (erros && tentativas[m.para] <= erros.length) throw new Error(erros[tentativas[m.para] - 1])
      enviados.push(m)
    },
  }
  const registros = new Map<string, RegistroEnvio>()
  const deps: DepsEnvio = {
    userId: 'u1', userEmail: 'eu@exemplo.test', userNome: 'Eduarda Teste', config,
    ctx: { urlSite: 'https://site.test', emailContato: 'contato@exemplo.test' },
    smtp,
    listarUsuarios: async () => opcoes.usuarios ?? [],
    pessoasComCargo: async (cargo, area) => (cargo === 'diretor' && area === 'academico' ? ['p1'] : []),
    enviadosNasUltimas24h: async () => opcoes.enviadosHoje ?? 0,
    criarEnvio: async (r) => { const id = `e${registros.size + 1}`; registros.set(id, { id, ...r }); return id },
    carregarEnvio: async (id) => registros.get(id) ?? null,
    atualizarEnvio: async (id, esperado, patch) => {
      const r = registros.get(id)!
      if (r.processados !== esperado) return false
      registros.set(id, { ...r, ...patch } as RegistroEnvio)
      return true
    },
    dormir: async () => {},
  }
  return { deps, enviados, tentativas, registros }
}

const manual = (emails: string, extra: object = {}) => ({ ...corpoBase, destinatarios: { tipo: 'manual', emails }, ...extra })

describe('utilidades', () => {
  it('valida e-mails e separa listas coladas', () => {
    expect(emailValido('a@b.co')).toBe(true)
    expect(emailValido('a@b')).toBe(false)
    expect(emailValido('a b@c.com')).toBe(false)
    expect(emailValido('a@b.com\nBcc: x@y.com')).toBe(false)
    expect(separarEmails('a@x.com, b@x.com;c@x.com\nd@x.com')).toHaveLength(4)
  })
  it('normaliza: minúsculas, sem duplicados, separa inválidos', () => {
    const r = normalizarDestinatarios([{ email: 'A@x.com', nome: 'Ana Maria' }, { email: 'a@X.com' }, { email: 'ruim' }])
    expect(r.validos).toEqual([{ e: 'a@x.com', n: 'Ana' }])
    expect(r.invalidos).toEqual(['ruim'])
  })
  it('config tem padrões e respeita limites', () => {
    expect(lerConfig(() => undefined).tetoDiario).toBe(450)
    expect(lerConfig((k) => (k === 'EMAIL_TETO_POR_ENVIO' ? '99999' : undefined)).tetoPorEnvio).toBe(2000)
    expect(lerConfig((k) => (k === 'EMAIL_TETO_POR_ENVIO' ? 'abc' : undefined)).tetoPorEnvio).toBe(400)
  })
  it('classifica erros do SMTP sem devolver o texto bruto', () => {
    expect(classificarErro(new Error('550 5.1.1 user unknown')).tipo).toBe('permanente')
    expect(classificarErro(new Error('550 5.4.5 Daily user sending quota exceeded')).tipo).toBe('limite')
    expect(classificarErro(new Error('connection timeout')).tipo).toBe('temporario')
    expect(classificarErro(new Error('segredo-xyz')).motivo).not.toContain('segredo')
  })
})

describe('enviarLote', () => {
  it('envia em lotes e termina nos mesmos destinatários', async () => {
    const { deps, enviados } = criar()
    const lista = Array.from({ length: 7 }, (_, i) => ({ e: `p${i}@x.com` }))
    const smtp = deps.smtp
    const gerar = () => ({ assunto: 's', texto: 't', html: 'h' })
    let inicio = 0
    const chamadas: number[] = []
    while (inicio < 7) {
      const r = await enviarLote({ destinatarios: lista, inicio, config, smtp, gerar, dormir: async () => {} })
      chamadas.push(r.processados - inicio)
      inicio = r.processados
    }
    expect(chamadas).toEqual([3, 3, 1])
    expect(enviados.map((m) => m.para)).toEqual(lista.map((l) => l.e))
  })

  it('para ao estourar o orçamento de tempo, mas sempre faz ao menos um', async () => {
    const { deps } = criar()
    let t = 0
    const r = await enviarLote({
      destinatarios: Array.from({ length: 5 }, (_, i) => ({ e: `p${i}@x.com` })), inicio: 0,
      config: { ...config, tamanhoLote: 50, orcamentoMs: 1000 }, smtp: deps.smtp,
      gerar: () => ({ assunto: 's', texto: 't', html: 'h' }), dormir: async () => {}, agora: () => (t += 600),
    })
    expect(r.processados).toBeGreaterThanOrEqual(1)
    expect(r.processados).toBeLessThan(5)
  })
})

describe('tratarEnvio', () => {
  it('envia um a um, personaliza o nome e registra o progresso', async () => {
    const { deps, enviados, registros } = criar()
    const r = await tratarEnvio(manual('a@x.com b@x.com'), deps)
    expect(r.status).toBe(200)
    expect(r.corpo).toMatchObject({ concluido: true, enviados: 2, total: 2, status: 'concluido' })
    expect(enviados.map((m) => m.para)).toEqual(['a@x.com', 'b@x.com'])
    // cada um recebe só o próprio endereço (envio individual)
    expect(enviados.every((m) => !m.html.includes('b@x.com') || m.para === 'b@x.com')).toBe(true)
    const reg = [...registros.values()][0]
    expect(JSON.stringify(reg)).not.toContain('Aviso fictício') // conteúdo não é guardado
  })

  it('processa em lotes e o front continua com o envio_id', async () => {
    const { deps, enviados } = criar()
    const emails = Array.from({ length: 7 }, (_, i) => `p${i}@x.com`).join(',')
    let r = await tratarEnvio(manual(emails), deps)
    expect(r.corpo).toMatchObject({ concluido: false, processados: 3 })
    const id = r.corpo.envio_id as string
    r = await tratarEnvio(manual(emails, { envio_id: id }), deps)
    expect(r.corpo).toMatchObject({ concluido: false, processados: 6 })
    r = await tratarEnvio(manual(emails, { envio_id: id }), deps)
    expect(r.corpo).toMatchObject({ concluido: true, processados: 7, enviados: 7 })
    expect(new Set(enviados.map((m) => m.para)).size).toBe(7)
  })

  it('tenta de novo em falha temporária e registra falha permanente com motivo', async () => {
    const { deps, tentativas } = criar({ falhar: { 'a@x.com': ['timeout', 'timeout'], 'b@x.com': ['550 5.1.1 no such user'] } })
    const r = await tratarEnvio(manual('a@x.com,b@x.com,c@x.com'), deps)
    expect(tentativas['a@x.com']).toBe(3)
    expect(tentativas['b@x.com']).toBe(1)
    expect(r.corpo).toMatchObject({ enviados: 2, status: 'parcial', falhas_total: 1 })
    expect((r.corpo.falhas as { e: string; m: string }[])[0]).toEqual({ e: 'b@x.com', m: 'endereço recusado pelo servidor' })
  })

  it('para e marca "interrompido" quando o Gmail avisa do limite, sem perder o destinatário', async () => {
    const { deps } = criar({ falhar: { 'b@x.com': ['550 5.4.5 Daily user sending quota exceeded'] } })
    const r = await tratarEnvio(manual('a@x.com,b@x.com,c@x.com'), deps)
    expect(r.corpo).toMatchObject({ interrompido: true, concluido: false, processados: 1, enviados: 1 })
  })

  it('recusa acima do teto por envio e do teto diário', async () => {
    const muitos = Array.from({ length: 11 }, (_, i) => `p${i}@x.com`).join(',')
    expect((await tratarEnvio(manual(muitos), criar().deps)).status).toBe(400)
    const r = await tratarEnvio(manual('a@x.com,b@x.com'), criar({ enviadosHoje: 14 }).deps)
    expect(r.status).toBe(429)
  })

  it('valida assunto, campos, modelo, ação e e-mails da lista', async () => {
    const { deps, enviados } = criar()
    expect((await tratarEnvio({ ...manual('a@x.com'), modelo: 'nao-existe' }, deps)).status).toBe(400)
    expect((await tratarEnvio({ ...manual('a@x.com'), acao: 'apagar' }, deps)).status).toBe(400)
    expect((await tratarEnvio({ ...manual('a@x.com'), campos: { titulo: 'x' } }, deps)).status).toBe(400)
    expect((await tratarEnvio(manual('a@x.com,ruim'), deps)).status).toBe(400)
    expect((await tratarEnvio(manual('a@x.com', { assunto: 'x'.repeat(200) }), deps)).status).toBe(400)
    expect((await tratarEnvio(null, deps)).status).toBe(400)
    expect(enviados).toHaveLength(0)
  })

  it('"todos" usa as contas do servidor, sem duplicados; o cliente não escolhe endereços', async () => {
    const usuarios = [
      { id: 'p1', email: 'A@x.com', nome: 'Ana Souza' }, { id: 'p2', email: 'a@x.com', nome: null }, { id: 'p3', email: null, nome: 'Sem email' },
    ]
    const { deps, enviados } = criar({ usuarios })
    const r = await tratarEnvio({ ...corpoBase, destinatarios: { tipo: 'todos', emails: 'invasor@x.com' } }, deps)
    expect(r.corpo).toMatchObject({ total: 1, concluido: true })
    expect(enviados.map((m) => m.para)).toEqual(['a@x.com'])
    expect(enviados[0].html).toContain('Olá, Ana!')
  })

  it('por cargo/área filtra as contas e recusa cargo ou área inválidos', async () => {
    const usuarios = [{ id: 'p1', email: 'dir@x.com', nome: 'Dir' }, { id: 'p2', email: 'outra@x.com', nome: 'Outra' }]
    const { deps, enviados } = criar({ usuarios })
    const ok = await tratarEnvio({ ...corpoBase, destinatarios: { tipo: 'cargo', cargo: 'diretor', area_id: 'academico' } }, deps)
    expect(ok.corpo).toMatchObject({ total: 1 })
    expect(enviados.map((m) => m.para)).toEqual(['dir@x.com'])
    expect((await tratarEnvio({ ...corpoBase, destinatarios: { tipo: 'cargo', cargo: 'rei' } }, deps)).status).toBe(400)
    expect((await tratarEnvio({ ...corpoBase, destinatarios: { tipo: 'cargo', cargo: 'diretor', area_id: "x'; drop" } }, deps)).status).toBe(400)
    expect((await tratarEnvio({ ...corpoBase, destinatarios: { tipo: 'cargo', cargo: 'presidente' } }, deps)).status).toBe(400) // ninguém tem o cargo
  })

  it('teste vai só para quem chamou, com [TESTE] no assunto e sem registrar envio', async () => {
    const { deps, enviados, registros } = criar()
    const r = await tratarEnvio({ ...manual('a@x.com'), acao: 'teste' }, deps)
    expect(r.status).toBe(200)
    expect(enviados).toHaveLength(1)
    expect(enviados[0].para).toBe('eu@exemplo.test')
    expect(enviados[0].assunto).toMatch(/^\[TESTE\] /)
    expect(registros.size).toBe(0)
  })

  it('continuar exige ser o mesmo autor e o mesmo conteúdo', async () => {
    const { deps } = criar()
    const emails = Array.from({ length: 5 }, (_, i) => `p${i}@x.com`).join(',')
    const r = await tratarEnvio(manual(emails), deps)
    const id = r.corpo.envio_id as string
    expect((await tratarEnvio(manual(emails, { envio_id: id, campos: { ...campos, paragrafo_1: 'Outro texto' } }), deps)).status).toBe(409)
    expect((await tratarEnvio(manual(emails, { envio_id: id }), { ...deps, userId: 'outro' })).status).toBe(404)
    expect((await tratarEnvio(manual(emails, { envio_id: 'nao-existe' }), deps)).status).toBe(404)
  })

  it('não reenvia um envio já concluído', async () => {
    const { deps, enviados } = criar()
    const r = await tratarEnvio(manual('a@x.com'), deps)
    await tratarEnvio(manual('a@x.com', { envio_id: r.corpo.envio_id }), deps)
    expect(enviados).toHaveLength(1)
  })
})

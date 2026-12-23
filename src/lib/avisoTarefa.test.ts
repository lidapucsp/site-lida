// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { tratarAvisoTarefa, type DepsAviso, type ReservaAviso } from '../../supabase/functions/_shared/avisoTarefa'
import { gerarEmailTarefa, prazoParaTexto } from '../../supabase/functions/_shared/emailModelos'
import type { RegistroEnvio } from '../../supabase/functions/_shared/envioEmail'

const TAREFA = '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f'
const config = { tetoPorEnvio: 10, tetoDiario: 15, tamanhoLote: 3, pausaMs: 0, tentativas: 3, orcamentoMs: 90000, tetoTestesHora: 2 }
const boa: ReservaAviso = {
  ok: true, historico_id: 7, titulo: 'Revisar o <b>edital</b>', prazo: '2027-03-01', email: 'Ana@Exemplo.test',
  responsavel_nome: 'Ana Souza', quem_nome: 'Bia Direção',
}

function criar(reserva: ReservaAviso = boa, extra: Partial<DepsAviso> = {}, usoHoje = 0) {
  const enviados: { para: string; assunto: string; html: string; texto: string }[] = []
  const reservas: string[] = []
  const cancelados: number[] = []
  const logs: Omit<RegistroEnvio, 'id'>[] = []
  const deps: DepsAviso = {
    userId: 'u1', userNome: 'Bia Direção', config,
    ctx: { urlSite: 'https://site.test/', emailContato: 'contato@exemplo.test' },
    smtp: { async enviar(m) { enviados.push(m) } },
    reservar: async (id) => { reservas.push(id); return reserva },
    cancelar: async (id) => { cancelados.push(id) },
    usoNasUltimas24h: async () => usoHoje,
    registrar: async (r) => { logs.push(r) },
    ...extra,
  }
  return { deps, enviados, reservas, cancelados, logs }
}

describe('aviso de tarefa por e-mail (TAR-07)', () => {
  it('envia para o e-mail que o BANCO devolveu, e não para algum destinatário do corpo', async () => {
    const t = criar()
    const r = await tratarAvisoTarefa({ acao: 'aviso_tarefa', tarefa_id: TAREFA, para: 'intruso@exemplo.test', destinatarios: { tipo: 'todos' }, email: 'x@y.test' }, t.deps)
    expect(r.status).toBe(200)
    expect(t.enviados).toHaveLength(1)
    expect(t.enviados[0].para).toBe('ana@exemplo.test')
    expect(t.reservas).toEqual([TAREFA])
  })

  it('o e-mail leva título, quem atribuiu, prazo e o link do cartão, sem HTML solto', async () => {
    const t = criar()
    await tratarAvisoTarefa({ tarefa_id: TAREFA }, t.deps)
    const { html, texto, assunto } = t.enviados[0]
    expect(assunto).toContain('Tarefa para você')
    expect(html).toContain('Bia Direção')
    expect(html).toContain('01/03/2027')
    expect(html).toContain(`https://site.test/quadro?tarefa=${TAREFA}`)
    expect(html).toContain('Olá, Ana!')
    expect(html).toContain('Revisar o &lt;b&gt;edital&lt;/b&gt;')
    expect(html).not.toContain('<b>edital')
    expect(texto).toContain(`https://site.test/quadro?tarefa=${TAREFA}`)
    expect(html.toLowerCase()).not.toContain('unsubscribe')
  })

  it('registra no log do MAIL-02 (sem conteúdo) e conta como 1 envio', async () => {
    const t = criar()
    await tratarAvisoTarefa({ tarefa_id: TAREFA }, t.deps)
    expect(t.logs).toHaveLength(1)
    expect(t.logs[0]).toMatchObject({ modelo: 'tarefa_atribuida', enviado_por: 'u1', total: 1, enviados: 1, status: 'concluido' })
    expect(t.logs[0].destinatarios).toEqual([{ e: 'ana@exemplo.test', n: 'Ana' }])
    expect(t.logs[0].conteudo_hash).toHaveLength(64)
  })

  it.each([
    ['sem_permissao', 403], ['nao_encontrada', 404], ['estado', 409], ['sem_email', 422], ['limite', 429],
  ] as const)('recusa do banco (%s) vira %i com a mensagem dele e nada é enviado', async (codigo, status) => {
    const t = criar({ ok: false, codigo, motivo: 'Motivo do banco', espera_min: codigo === 'limite' ? 7 : undefined })
    const r = await tratarAvisoTarefa({ tarefa_id: TAREFA }, t.deps)
    expect(r.status).toBe(status)
    expect(r.corpo.error).toBe('Motivo do banco')
    expect(t.enviados).toHaveLength(0)
    expect(t.logs).toHaveLength(0)
    if (codigo === 'limite') expect(r.corpo.espera_min).toBe(7)
  })

  it('id de tarefa inválido ou ausente: 400, sem tocar no banco', async () => {
    for (const corpo of [{}, { tarefa_id: 'abc' }, { tarefa_id: 5 }, { tarefa_id: `${TAREFA}'; drop table x` }]) {
      const t = criar()
      expect((await tratarAvisoTarefa(corpo, t.deps)).status).toBe(400)
      expect(t.reservas).toHaveLength(0)
    }
  })

  it('respeita o teto diário do MAIL-02 e desfaz a reserva', async () => {
    const t = criar(boa, {}, 15)
    const r = await tratarAvisoTarefa({ tarefa_id: TAREFA }, t.deps)
    expect(r.status).toBe(429)
    expect(t.cancelados).toEqual([7])
    expect(t.enviados).toHaveLength(0)
    // com folga de 1, passa
    expect((await tratarAvisoTarefa({ tarefa_id: TAREFA }, criar(boa, {}, 14).deps)).status).toBe(200)
  })

  it('sem permissão, o teto diário estourado não aparece: vale 403, não 429', async () => {
    const t = criar({ ok: false, codigo: 'sem_permissao', motivo: 'Só a direção' }, {}, 99)
    const r = await tratarAvisoTarefa({ tarefa_id: TAREFA }, t.deps)
    expect(r.status).toBe(403)
    expect(JSON.stringify(r.corpo)).not.toContain('Limite diário')
    expect(t.cancelados).toHaveLength(0)
  })

  it('se o SMTP falha, desfaz a reserva (não trava os 10 minutos) e não loga', async () => {
    const t = criar(boa, { smtp: { enviar: async () => { throw new Error('550 5.1.1 no such user') } } })
    const r = await tratarAvisoTarefa({ tarefa_id: TAREFA }, t.deps)
    expect(r.status).toBe(502)
    expect(String(r.corpo.error)).toContain('endereço recusado')
    expect(String(r.corpo.error)).not.toContain('550')
    expect(t.cancelados).toEqual([7])
    expect(t.logs).toHaveLength(0)
  })

  it('e-mail inválido devolvido pelo banco: cancela a reserva e não envia', async () => {
    const t = criar({ ...boa, email: 'sem-arroba' })
    const r = await tratarAvisoTarefa({ tarefa_id: TAREFA }, t.deps)
    expect(r.status).toBe(422)
    expect(t.cancelados).toEqual([7])
    expect(t.enviados).toHaveLength(0)
  })

  it('falha no log depois do envio não vira erro (o e-mail saiu)', async () => {
    const t = criar(boa, { registrar: async () => { throw new Error('banco fora') } })
    expect((await tratarAvisoTarefa({ tarefa_id: TAREFA }, t.deps)).status).toBe(200)
    expect(t.cancelados).toHaveLength(0)
  })
})

describe('modelo "tarefa atribuída"', () => {
  const ctx = { urlSite: 'https://site.test', emailContato: 'contato@exemplo.test' }

  it('formata o prazo sem deslocar o dia', () => {
    expect(prazoParaTexto('2027-03-01')).toBe('01/03/2027')
    expect(prazoParaTexto(null)).toBe('Sem prazo')
    expect(prazoParaTexto('')).toBe('Sem prazo')
  })

  it('sem prazo, com nome malicioso e quebra de linha no título', () => {
    const e = gerarEmailTarefa(
      { titulo: 'Linha 1\r\nBcc: x@y.test', prazo: null, quemAtribuiu: '<script>alert(1)</script>', link: 'https://site.test/quadro?tarefa=1' },
      { ...ctx, nome: 'Ana' },
    )
    expect(e.assunto).not.toMatch(/[\r\n]/)
    expect(e.html).not.toContain('<script>')
    expect(e.html).toContain('&lt;script&gt;')
    expect(e.html).toContain('Sem prazo')
  })

  it('recusa link que não é http(s)', () => {
    expect(() => gerarEmailTarefa({ titulo: 'x', prazo: null, quemAtribuiu: 'y', link: 'javascript:alert(1)' }, ctx)).toThrow()
  })
})

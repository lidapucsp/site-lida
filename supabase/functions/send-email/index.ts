import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts'
import { corsHeaders, jsonResponse, requireAdmin, requireUsuario } from '../_shared/auth.ts'
import { tratarAvisoTarefa } from '../_shared/avisoTarefa.ts'
import { lerConfig, tratarEnvio, type DepsEnvio, type RegistroEnvio, type Smtp } from '../_shared/envioEmail.ts'
import { URL_SITE_PADRAO } from '../_shared/emailModelos.ts'

// MAIL-02: envio de e-mail com modelos, em lotes. Quem chama é conferido por requireAdmin (admin ou presidente);
// destinatários, conteúdo e limites são decididos AQUI, nunca pelo navegador.
// Segredos/configuração (todos opcionais, menos os dois primeiros): ver docs/emails/MAIL-02.md
//   GMAIL_EMAIL, GMAIL_PASSWORD, EMAIL_CONTATO, EMAIL_REPLY_TO, SITE_URL, URL_LINKEDIN_LIDA,
//   EMAIL_TETO_POR_ENVIO, EMAIL_TETO_DIARIO, EMAIL_TAMANHO_LOTE, EMAIL_PAUSA_MS, EMAIL_TENTATIVAS, EMAIL_ORCAMENTO_MS, EMAIL_TETO_TESTES_HORA
// TAR-07 (acao "aviso_tarefa"): usa os mesmos segredos e o mesmo teto diário; ver docs/emails/TAR-07.md

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return jsonResponse({ success: false, error: 'Método não permitido' }, 405)

  try {
    // TAR-07: o aviso de tarefa é aberto também à direção da área; quem pode é conferido NO BANCO (reservar_aviso_tarefa).
    // Todas as outras ações continuam exigindo admin ou presidente, como antes.
    const peek: unknown = await req.clone().json().catch(() => null)
    const ehAvisoTarefa = Boolean(peek && typeof peek === 'object' && (peek as Record<string, unknown>).acao === 'aviso_tarefa')
    const auth = ehAvisoTarefa ? await requireUsuario(req) : await requireAdmin(req)
    if (auth.response) return auth.response
    const { user, supabaseAdmin } = auth

    const GMAIL_EMAIL = Deno.env.get('GMAIL_EMAIL')
    const GMAIL_PASSWORD = Deno.env.get('GMAIL_PASSWORD')
    if (!GMAIL_EMAIL || !GMAIL_PASSWORD) {
      return jsonResponse({ success: false, error: 'Envio de email indisponível' }, 500)
    }

    let body: unknown
    try { body = await req.json() } catch { return jsonResponse({ success: false, error: 'Corpo inválido' }, 400) }

    const config = lerConfig((k) => Deno.env.get(k))
    const replyTo = Deno.env.get('EMAIL_REPLY_TO') || undefined

    // Uma conexão SMTP por chamada (cada chamada é um lote pequeno)
    const cliente = new SMTPClient({
      connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: GMAIL_EMAIL, password: GMAIL_PASSWORD } },
    })
    const smtp: Smtp = {
      async enviar({ para, assunto, texto, html }) {
        await cliente.send({
          from: `LIDA PUC-SP <${GMAIL_EMAIL}>`,
          to: para,
          subject: assunto,
          content: texto,
          html,
          ...(replyTo ? { replyTo } : {}),
        })
      },
    }

    const deps: DepsEnvio = {
      userId: user.id,
      userEmail: user.email ?? null,
      userNome: (user.user_metadata?.full_name as string | undefined) ?? null,
      config,
      ctx: {
        urlSite: Deno.env.get('SITE_URL') || URL_SITE_PADRAO,
        emailContato: Deno.env.get('EMAIL_CONTATO') || GMAIL_EMAIL,
        urlLinkedinLida: Deno.env.get('URL_LINKEDIN_LIDA') || undefined,
      },
      smtp,

      // Todas as contas com e-mail. A API do Auth é paginada: pede página por página até vir uma vazia.
      // Falha em qualquer página cancela tudo, para não enviar só para parte da lista.
      async listarUsuarios() {
        const out: { id: string; email: string | null; nome: string | null }[] = []
        for (let page = 1; page <= 50; page++) {
          const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 })
          if (error) throw new Error('Falha ao listar usuários')
          if (!data.users.length) break
          for (const u of data.users) {
            out.push({ id: u.id, email: u.email ?? null, nome: (u.user_metadata?.full_name as string | undefined) ?? null })
          }
        }
        const { data: perfis, error } = await supabaseAdmin.from('profiles').select('id, full_name')
        if (error) throw new Error('Falha ao ler perfis')
        const nomes = new Map((perfis ?? []).map((p: { id: string; full_name: string | null }) => [p.id, p.full_name]))
        return out.map((u) => ({ ...u, nome: nomes.get(u.id) ?? u.nome }))
      },

      async pessoasComCargo(cargo, areaId) {
        let q = supabaseAdmin.from('pessoas_cargos').select('pessoa_id').eq('cargo', cargo)
        if (areaId) q = q.eq('area_id', areaId)
        const { data, error } = await q
        if (error) throw new Error('Falha ao ler cargos')
        return (data ?? []).map((r: { pessoa_id: string }) => r.pessoa_id)
      },

      // Já enviados + o que ainda falta dos envios abertos (reservado), para o teto diário não ser furado
      async usoNasUltimas24h() {
        const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
        const { data, error } = await supabaseAdmin
          .from('envios_email').select('enviados, total, processados, status').gte('criado_em', desde)
        if (error) throw new Error('Falha ao ler o log de envios')
        return (data ?? []).reduce((s: number, r: { enviados: number; total: number; processados: number; status: string }) =>
          s + (r.enviados ?? 0) + (r.status === 'em_andamento' || r.status === 'interrompido' ? Math.max(0, r.total - r.processados) : 0), 0)
      },

      async testesNaUltimaHora(userId) {
        const desde = new Date(Date.now() - 3600 * 1000).toISOString()
        const { count, error } = await supabaseAdmin
          .from('envios_email').select('id', { count: 'exact', head: true })
          .eq('modelo', 'teste').eq('enviado_por', userId).gte('criado_em', desde)
        if (error) throw new Error('Falha ao ler o log de envios')
        return count ?? 0
      },

      async acharConcorrente(hash, desdeMinutos) {
        const desde = new Date(Date.now() - desdeMinutos * 60000).toISOString()
        const { data, error } = await supabaseAdmin
          .from('envios_email').select('*')
          .eq('conteudo_hash', hash).in('status', ['em_andamento', 'interrompido']).gte('criado_em', desde)
          .order('criado_em', { ascending: true }).order('id', { ascending: true }).limit(1)
        if (error) throw new Error('Falha ao ler o log de envios')
        return ((data ?? [])[0] as RegistroEnvio | undefined) ?? null
      },

      async descartarEnvio(id) {
        const { error } = await supabaseAdmin.from('envios_email').delete().eq('id', id)
        if (error) throw new Error('Falha ao descartar o envio duplicado')
      },

      // Reserva atômica: o UPDATE só acerta uma linha se ninguém tem a reserva (ou ela expirou)
      async reservarLote(id, esperado, ateMs) {
        const agora = new Date()
        const { data, error } = await supabaseAdmin
          .from('envios_email')
          .update({ bloqueado_ate: new Date(agora.getTime() + ateMs).toISOString() })
          .eq('id', id).eq('processados', esperado)
          .or(`bloqueado_ate.is.null,bloqueado_ate.lt.${agora.toISOString()}`)
          .select('id')
        if (error) throw new Error('Falha ao reservar o lote')
        return (data ?? []).length === 1
      },

      async liberarLote(id) {
        await supabaseAdmin.from('envios_email').update({ bloqueado_ate: null }).eq('id', id)
      },

      async criarEnvio(r) {
        const { data, error } = await supabaseAdmin.from('envios_email').insert(r).select('id').single()
        if (error || !data) throw new Error('Falha ao registrar o envio')
        return data.id as string
      },

      async carregarEnvio(id) {
        const { data, error } = await supabaseAdmin.from('envios_email').select('*').eq('id', id).maybeSingle()
        if (error) throw new Error('Falha ao ler o envio')
        return (data as RegistroEnvio | null) ?? null
      },

      async atualizarEnvio(id, esperado, patch) {
        const { data, error } = await supabaseAdmin
          .from('envios_email')
          .update({ ...patch, atualizado_em: new Date().toISOString() })
          .eq('id', id)
          .eq('processados', esperado)
          .select('id')
        if (error) throw new Error('Falha ao gravar o progresso')
        return (data ?? []).length === 1
      },
    }

    if (ehAvisoTarefa) {
      try {
        const r = await tratarAvisoTarefa(body, {
          userId: user.id,
          userNome: (user.user_metadata?.full_name as string | undefined) ?? null,
          config,
          ctx: deps.ctx,
          smtp,
          async reservar(tarefaId) {
            const { data, error } = await supabaseAdmin.rpc('reservar_aviso_tarefa', { p_pessoa: user.id, p_tarefa: tarefaId })
            if (error || !data) throw new Error('Falha ao conferir o aviso')
            return data
          },
          async cancelar(historicoId) {
            await supabaseAdmin.rpc('cancelar_aviso_tarefa', { p_historico: historicoId })
          },
          usoNasUltimas24h: deps.usoNasUltimas24h,
          async registrar(r) {
            const { error } = await supabaseAdmin.from('envios_email').insert(r)
            if (error) throw new Error('Falha ao registrar o envio')
          },
        })
        return jsonResponse(r.corpo, r.status)
      } finally {
        try { await cliente.close() } catch { /* conexão já fechada */ }
      }
    }

    try {
      const r = await tratarEnvio(body, deps)
      return jsonResponse(r.corpo, r.status)
    } finally {
      try { await cliente.close() } catch { /* conexão já fechada */ }
    }
  } catch (error) {
    // Nunca devolve a mensagem interna ao navegador
    console.error('[send-email]', error)
    return jsonResponse({ success: false, error: 'Erro ao enviar comunicado' }, 500)
  }
})

import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts'
import { corsHeaders, jsonResponse, requireAdmin } from '../_shared/auth.ts'
import { escapeHtml } from '../_shared/html.ts'


interface ManageUserRequest {
  action: 'create' | 'delete'
  target_user_id?: string
  email?: string
  password?: string
  username?: string
  full_name?: string
  send_welcome_email?: boolean
  /** HIST-03: turma em que a conta nova já nasce (opcional) */
  turma_id?: string | null
}

async function sendWelcomeEmail(
  recipientEmail: string, 
  recipientName: string, 
  username: string,
  password: string
): Promise<void> {
  const GMAIL_EMAIL = Deno.env.get('GMAIL_EMAIL')
  const GMAIL_PASSWORD = Deno.env.get('GMAIL_PASSWORD')

  if (!GMAIL_EMAIL || !GMAIL_PASSWORD) {
    throw new Error('Gmail credentials not configured')
  }

  const client = new SMTPClient({
    connection: {
      hostname: 'smtp.gmail.com',
      port: 465,
      tls: true,
      auth: {
        username: GMAIL_EMAIL,
        password: GMAIL_PASSWORD,
      },
    },
  })

  const emailHTML = `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>body{font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;line-height:1.6;color:#1a1a2e;margin:0;padding:0}.container{max-width:600px;margin:0 auto;padding:20px}.header{background:linear-gradient(135deg,#1a1a2e 0%,#2d3561 100%);color:#f5f0e8;padding:30px;text-align:center;border-radius:10px 10px 0 0}.content{background:#ffffff;padding:30px;border:1px solid #d4af37;border-top:none;border-radius:0 0 10px 10px}.credentials{background:#f5f0e8;border-left:4px solid #d4af37;padding:20px;margin:20px 0;border-radius:5px}.credentials strong{color:#1a1a2e}.credentials code{background:#ffffff;padding:4px 8px;border-radius:3px;font-family:'Courier New',monospace;color:#d4af37;font-weight:bold}.footer{text-align:center;margin-top:30px;color:#666;font-size:0.9em}.button{display:inline-block;background:#d4af37;color:#1a1a2e;padding:12px 30px;text-decoration:none;border-radius:5px;font-weight:bold;margin:20px 0}.warning{background:#fff3cd;border-left:4px solid #ffc107;padding:15px;margin:20px 0;border-radius:5px}</style></head><body><div class="container"><div class="header"><h1 style="margin:0">🎉 Bem-vindo(a) ao LIDA!</h1></div><div class="content"><p>Olá <strong>${escapeHtml(recipientName)}</strong>,</p><p>Sua conta de membro para acessar a área de membros do site do LIDA foi criada com sucesso!</p><div class="credentials"><h3 style="margin-top:0;color:#1a1a2e">🔐 Suas Credenciais de Acesso</h3><p><strong>Email:</strong> <code>${escapeHtml(recipientEmail)}</code></p><p><strong>Senha:</strong> <code>${escapeHtml(password)}</code></p></div><div style="text-align:center"><a href="https://site-lida.vercel.app/login" class="button">Acessar Área de Membros</a></div><div class="warning"><strong>⚠️ Importante:</strong> Por segurança, recomendamos que você altere sua senha após o primeiro login. Você pode fazer isso acessando a área de membros e indo em "Perfil" > "Alterar Senha".</div><p>Se você tiver alguma dúvida ou precisar de ajuda, não hesite em entrar em contato conosco.</p><p>Bem-vindo(a) à comunidade!</p><p style="margin-top:30px"><strong>Atenciosamente,</strong><br>Equipe LIDA - PUC-SP</p></div><div class="footer"><p>LIDA - Laboratório de Inteligência Artificial Aplicada no Direito<br>Pontifícia Universidade Católica de São Paulo</p></div></div></body></html>`

  await client.send({
    from: GMAIL_EMAIL,
    to: recipientEmail,
    subject: '🎉 Bem-vindo(a) ao LIDA - Credenciais de Acesso',
    content: 'Sua conta foi criada com sucesso!',
    html: emailHTML,
  })

  await client.close()
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // Admin ou presidente autenticados podem criar ou remover usuários
    const auth = await requireAdmin(req)
    if (auth.response) return auth.response
    const { supabaseAdmin, ehAdmin, user: quemChama } = auth

    const { action, target_user_id, email, password, username, full_name, send_welcome_email, turma_id } = await req.json() as ManageUserRequest

    let result

    if (action === 'create') {
      if (!email || !password || !username) {
        return new Response(
          JSON.stringify({ error: 'Missing required fields: email, password, username' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // HIST-03: confere a turma ANTES de criar a conta (formato e existência), para não criar e depois devolver erro
      if (turma_id) {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(turma_id)) {
          return jsonResponse({ error: 'turma_id inválido' }, 400)
        }
        const { data: turma, error: turmaError } = await supabaseAdmin.from('turmas').select('id').eq('id', turma_id).maybeSingle()
        if (turmaError || !turma) {
          return jsonResponse({ error: 'Turma não encontrada' }, 400)
        }
      }

      // Criar usuário via Admin API
      const { data: userData, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          username: username.trim(),
          full_name: full_name?.trim() || null
        }
      })

      if (createError) {
        // Mensagens úteis ao admin, sem repassar o erro interno
        if (createError.code === 'email_exists') {
          return jsonResponse({ error: 'Já existe um usuário com este email' }, 409)
        }
        if (createError.code === 'weak_password') {
          return jsonResponse({ error: 'Senha muito fraca' }, 400)
        }
        throw createError
      }

      // HIST-03: a conta nasce ligada à turma escolhida. Se falhar, a conta fica criada e o aviso volta na resposta
      // (dá para ligar depois em /turmas). vinculado_por vem de quem chamou, conferido pelo token acima.
      let turmaVinculada: boolean | null = null
      if (turma_id) {
        const { error: vinculoError } = await supabaseAdmin.from('turma_membros').insert({
          turma_id,
          pessoa_id: userData.user.id,
          vinculado_por: quemChama.id,
        })
        turmaVinculada = !vinculoError
        if (vinculoError) console.error('[manage-users] Erro ao ligar a conta à turma:', vinculoError.message)
      }

      // Enviar email de boas-vindas se solicitado
      if (send_welcome_email) {
        try {
          await sendWelcomeEmail(
            email,
            full_name?.trim() || username.trim(),
            username.trim(),
            password
          )
        } catch (emailError: any) {
          // Log erro mas não falha a criação do usuário
          console.error('Erro ao enviar email de boas-vindas:', emailError)
        }
      }

      result = { 
        success: true, 
        user: userData.user,
        turma_vinculada: turmaVinculada,
        message: 'Usuário criado com sucesso' + (send_welcome_email ? ' e email enviado' : '') +
          (turmaVinculada === false ? '. Atenção: não foi possível ligar a conta à turma; ligue em /turmas' : '')
      }
    } else if (action === 'delete') {
      if (!target_user_id) {
        return new Response(
          JSON.stringify({ error: 'Missing target_user_id for delete action' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // A presidente não remove admin (nem a si mesma): isso é só do admin
      if (!ehAdmin) {
        if (target_user_id === quemChama.id) {
          return jsonResponse({ error: 'Você não pode remover a própria conta' }, 403)
        }
        const [{ data: alvo, error: alvoError }, { data: cargoAdmin, error: cargoError }] = await Promise.all([
          supabaseAdmin.from('profiles').select('is_admin').eq('id', target_user_id).maybeSingle(),
          supabaseAdmin.from('pessoas_cargos').select('id').eq('pessoa_id', target_user_id)
            .eq('cargo', 'admin').limit(1).maybeSingle(),
        ])
        if (alvoError || cargoError) {
          console.error('[manage-users] Erro ao conferir o alvo:', alvoError ?? cargoError)
          return jsonResponse({ error: 'Erro ao processar a solicitação' }, 500)
        }
        if (alvo?.is_admin === true || cargoAdmin) {
          return jsonResponse({ error: 'Só o admin remove outro admin' }, 403)
        }
      }

      // Deletar usuário via Admin API
      const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(target_user_id)

      if (deleteError) {
        throw deleteError
      }

      result = { 
        success: true,
        message: 'Usuário removido com sucesso'
      }
    } else {
      return new Response(
        JSON.stringify({ error: 'Invalid action. Use "create" or "delete"' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify(result),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('[manage-users]', error)
    return jsonResponse({ error: 'Erro ao processar a solicitação' }, 500)
  }
})

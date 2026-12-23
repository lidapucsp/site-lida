import { createClient } from 'jsr:@supabase/supabase-js@2'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function fail(error: string, status: number) {
  return { response: jsonResponse({ success: false, error }, status) }
}

/**
 * Identifica quem chama pelo token (JWT) e exige profiles.is_admin OU o cargo de presidente
 * (tabela pessoas_cargos, consultada aqui no banco: nunca por dado enviado pelo cliente).
 * Nunca confia em IDs enviados no corpo da requisição.
 * `ehAdmin` no retorno diz se é admin de verdade (is_admin): a presidente passa, mas não
 * concede nem mexe em admin. Quem precisa dessa trava confere `ehAdmin`.
 * Retorna { response } (401/403/500) quando a chamada deve ser recusada.
 */
export async function requireAdmin(req: Request) {
  const token = req.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return fail('Não autenticado', 401)

  // Cliente com service_role (ignora RLS): só usar depois de validar o admin
  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )

  const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token)
  if (userError || !user) return fail('Não autenticado', 401)

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('is_admin')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    console.error('[AUTH] Erro ao consultar profile:', profileError)
    return fail('Erro interno', 500)
  }
  const ehAdmin = profile?.is_admin === true

  let ehPresidente = false
  if (!ehAdmin) {
    const { data: cargo, error: cargoError } = await supabaseAdmin
      .from('pessoas_cargos')
      .select('id')
      .eq('pessoa_id', user.id)
      .eq('cargo', 'presidente')
      .limit(1)
      .maybeSingle()
    if (cargoError) {
      console.error('[AUTH] Erro ao consultar cargo:', cargoError)
      return fail('Erro interno', 500)
    }
    ehPresidente = Boolean(cargo)
  }
  if (!ehAdmin && !ehPresidente) return fail('Acesso negado', 403)

  return { user, supabaseAdmin, ehAdmin }
}

/**
 * Identifica quem chama pelo token (JWT), SEM exigir cargo. Para ações em que a regra de quem pode está no banco
 * (TAR-07: a direção da área avisa, e o banco confere cargo e área da tarefa). Nunca confia em IDs do corpo.
 * Retorna { response } (401) quando a chamada deve ser recusada.
 */
export async function requireUsuario(req: Request) {
  const token = req.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return fail('Não autenticado', 401)
  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
  const { data: { user }, error: userError } = await supabaseAdmin.auth.getUser(token)
  if (userError || !user) return fail('Não autenticado', 401)
  return { user, supabaseAdmin, ehAdmin: false }
}

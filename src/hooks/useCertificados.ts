import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Database } from '@/types/database'

type Tabelas = Database['public']['Tables']
export type Assinatura = Tabelas['certificado_assinaturas']['Row']
export type Fundo = Tabelas['certificado_fundos']['Row']
export type Certificado = Tabelas['certificados']['Row']

const BUCKET = 'certificados'
export const TIPOS_IMAGEM = ['image/png', 'image/jpeg']
export const LIMITE_IMAGEM = 2 * 1024 * 1024

/** Valida o arquivo escolhido antes de enviar (o bucket também recusa). */
export function validarImagem(arquivo: File): string | null {
  if (!TIPOS_IMAGEM.includes(arquivo.type)) return 'Use uma imagem PNG ou JPG.'
  if (arquivo.size > LIMITE_IMAGEM) return 'A imagem passa de 2 MB. Reduza o tamanho e tente de novo.'
  return null
}

/** Baixa uma imagem do bucket privado (assinatura ou fundo). */
export async function baixarImagem(caminho: string): Promise<Uint8Array> {
  const { data, error } = await supabase.storage.from(BUCKET).download(caminho)
  if (error || !data) {
    console.error('[CERTIFICADOS] Erro ao baixar imagem:', error)
    throw new Error('Não foi possível carregar uma das imagens (assinatura ou fundo).')
  }
  return new Uint8Array(await data.arrayBuffer())
}

/** Imagens públicas do site, usadas só no fundo padrão. Se faltarem, o fundo sai sem elas. */
export async function baixarImagemDoSite(url: string): Promise<Uint8Array | null> {
  try {
    const r = await fetch(url)
    // o site devolve a página inicial (HTML) quando o arquivo não existe: só vale imagem
    return r.ok && (r.headers.get('content-type') ?? '').startsWith('image/') ? new Uint8Array(await r.arrayBuffer()) : null
  } catch {
    return null
  }
}

/** Sobe a imagem para o bucket e devolve o caminho (assinaturas/ ou fundos/). */
async function enviarImagem(pasta: 'assinaturas' | 'fundos', arquivo: File): Promise<string> {
  const caminho = `${pasta}/${crypto.randomUUID()}.${arquivo.type === 'image/png' ? 'png' : 'jpg'}`
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, arquivo, { contentType: arquivo.type, upsert: false })
  if (error) {
    console.error('[CERTIFICADOS] Erro ao enviar imagem:', error)
    throw new Error('Não foi possível enviar a imagem. Só presidente e admin enviam.')
  }
  return caminho
}
const apagarArquivo = (caminho: string) => supabase.storage.from(BUCKET).remove([caminho])

/** Assinaturas cadastradas (nome, cargo, imagem no bucket privado). */
export function useAssinaturas(ativo = true) {
  const [assinaturas, setAssinaturas] = useState<Assinatura[]>([])
  const [loading, setLoading] = useState(ativo)
  const [error, setError] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('certificado_assinaturas').select('*').order('ordem').order('nome')
    if (error) console.error('[CERTIFICADOS] Erro ao buscar assinaturas:', error)
    setAssinaturas(data ?? [])
    setError(error?.message ?? null)
    setLoading(false)
  }, [])
  useEffect(() => {
    if (ativo) void carregar()
  }, [ativo, carregar])

  const adicionar = useCallback(
    async (v: { nome: string; cargo: string; padrao: boolean; arquivo: File }) => {
      const caminho = await enviarImagem('assinaturas', v.arquivo)
      const { error } = await supabase
        .from('certificado_assinaturas')
        .insert({ nome: v.nome.trim(), cargo: v.cargo.trim(), arquivo: caminho, padrao: v.padrao, ordem: assinaturas.length + 1 })
      if (error) {
        console.error('[CERTIFICADOS] Erro ao cadastrar assinatura:', error)
        await apagarArquivo(caminho)
        throw new Error('Não foi possível cadastrar a assinatura.')
      }
      await carregar()
    },
    [assinaturas.length, carregar],
  )
  const alternarPadrao = useCallback(
    async (a: Assinatura) => {
      const { error } = await supabase.from('certificado_assinaturas').update({ padrao: !a.padrao }).eq('id', a.id)
      if (error) console.error('[CERTIFICADOS] Erro ao alterar assinatura:', error)
      await carregar()
      return error ? 'Não foi possível alterar a assinatura.' : null
    },
    [carregar],
  )
  const remover = useCallback(
    async (a: Assinatura) => {
      const { error } = await supabase.from('certificado_assinaturas').delete().eq('id', a.id)
      if (error) {
        console.error('[CERTIFICADOS] Erro ao remover assinatura:', error)
        return 'Não foi possível remover a assinatura.'
      }
      await apagarArquivo(a.arquivo)
      await carregar()
      return null
    },
    [carregar],
  )
  return { assinaturas, loading, error, adicionar, alternarPadrao, remover, refetch: carregar }
}

/** Imagens de fundo enviadas (o fundo padrão do LIDA é desenhado pelo site). */
export function useFundos(ativo = true) {
  const [fundos, setFundos] = useState<Fundo[]>([])
  const [loading, setLoading] = useState(ativo)
  const [error, setError] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('certificado_fundos').select('*').order('criado_em', { ascending: false })
    if (error) console.error('[CERTIFICADOS] Erro ao buscar fundos:', error)
    setFundos(data ?? [])
    setError(error?.message ?? null)
    setLoading(false)
  }, [])
  useEffect(() => {
    if (ativo) void carregar()
  }, [ativo, carregar])

  const adicionar = useCallback(
    async (v: { nome: string; arquivo: File }) => {
      const caminho = await enviarImagem('fundos', v.arquivo)
      const { error } = await supabase.from('certificado_fundos').insert({ nome: v.nome.trim(), arquivo: caminho })
      if (error) {
        console.error('[CERTIFICADOS] Erro ao cadastrar fundo:', error)
        await apagarArquivo(caminho)
        throw new Error('Não foi possível cadastrar o fundo.')
      }
      await carregar()
    },
    [carregar],
  )
  const remover = useCallback(
    async (f: Fundo) => {
      const { error } = await supabase.from('certificado_fundos').delete().eq('id', f.id)
      if (error) {
        console.error('[CERTIFICADOS] Erro ao remover fundo:', error)
        return 'Não foi possível remover o fundo.'
      }
      await apagarArquivo(f.arquivo)
      await carregar()
      return null
    },
    [carregar],
  )
  return { fundos, loading, error, adicionar, remover, refetch: carregar }
}

/**
 * Horas e texto do último certificado emitido (para já vir preenchido) e quem já recebeu certificado de cada atividade.
 * `refetch` depois de emitir.
 */
export function useEmissoes() {
  const [ultimo, setUltimo] = useState<{ horas: number; texto: string } | null>(null)
  const [porPessoa, setPorPessoa] = useState<Map<string, number>>(new Map())
  const [loading, setLoading] = useState(true)

  const carregar = useCallback(async () => {
    const [u, c] = await Promise.all([
      supabase.from('certificados').select('horas, texto').order('emitido_em', { ascending: false }).limit(1),
      supabase.from('certificados').select('aprovado_id, calendario_id'),
    ])
    if (u.error ?? c.error) console.error('[CERTIFICADOS] Erro ao buscar emissões:', u.error ?? c.error)
    const primeiro = (u.data ?? [])[0]
    setUltimo(primeiro ? { horas: Number(primeiro.horas), texto: primeiro.texto } : null)
    const mapa = new Map<string, number>()
    for (const x of c.data ?? []) {
      if (!x.aprovado_id || !x.calendario_id) continue
      const k = `${x.aprovado_id}|${x.calendario_id}`
      mapa.set(k, (mapa.get(k) ?? 0) + 1)
    }
    setPorPessoa(mapa)
    setLoading(false)
  }, [])
  useEffect(() => {
    void carregar()
  }, [carregar])
  return { ultimo, porPessoa, loading, refetch: carregar }
}

/** Registra as emissões no banco e devolve as linhas (com o código de cada uma). */
export async function emitirCertificados(v: {
  calendario: string
  aprovados: string[]
  horas: number
  texto: string
  assinaturas: string[]
  /** Confirmado pela pessoa: gera outro certificado para quem já recebeu desta atividade. */
  reemitir?: boolean
}): Promise<Certificado[]> {
  const { data, error } = await supabase.rpc('emitir_certificados', {
    p_calendario: v.calendario,
    p_aprovados: v.aprovados,
    p_horas: v.horas,
    p_texto: v.texto,
    p_assinaturas: v.assinaturas,
    p_reemitir: v.reemitir ?? false,
  })
  if (error) {
    console.error('[CERTIFICADOS] Erro ao emitir:', error)
    if (error.code === '42501') throw new Error('Você não tem permissão para emitir certificados.')
    if (error.code === '22023') throw new Error(`O banco recusou: ${error.message}.`)  // já emitido, inativa, sem presença...
    throw new Error('Não foi possível registrar os certificados. Tente de novo.')
  }
  return data ?? []
}

/** Verificação pública pelo código (página opcional /verificar/CODIGO). */
export async function verificarCertificado(codigo: string) {
  const { data, error } = await supabase.rpc('verificar_certificado', { p_codigo: codigo })
  if (error) {
    console.error('[CERTIFICADOS] Erro ao verificar:', error)
    throw new Error('Não foi possível verificar agora.')
  }
  return (data ?? [])[0] ?? null
}

/** Verificação pública de certificado (AUTO-02, opcional): só confirma nome, atividade, data e horas para o código exato. */
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import Layout from '@/components/layout/Layout'
import PageHero from '@/components/layout/PageHero'
import { verificarCertificado } from '@/hooks/useCertificados'
import { dataPorExtenso, formatarHoras } from '@/lib/certificado'

type Resultado = Awaited<ReturnType<typeof verificarCertificado>>

export default function VerificarCertificado() {
  const { codigo = '' } = useParams()
  const [estado, setEstado] = useState<{ carregando: boolean; dados: Resultado; erro: string | null }>({ carregando: true, dados: null, erro: null })

  useEffect(() => {
    document.title = 'Verificar certificado · LIDA'
    let cancelado = false
    verificarCertificado(codigo)
      .then((dados) => !cancelado && setEstado({ carregando: false, dados, erro: null }))
      .catch((e: Error) => !cancelado && setEstado({ carregando: false, dados: null, erro: e.message }))
    return () => {
      cancelado = true
    }
  }, [codigo])

  const { carregando, dados, erro } = estado
  return (
    <Layout>
      <PageHero eyebrow="Certificados" title="Verificar certificado" subtitle={`Código ${codigo.toUpperCase()}`} />
      <section className="section-padding bg-cream">
        <div className="container mx-auto max-w-xl">
          <div className="rounded-2xl border border-navy/10 bg-white p-6 shadow-sm" role="status" aria-live="polite">
            {carregando ? (
              <p className="text-sm text-navy-light">Verificando…</p>
            ) : erro ? (
              <p className="text-sm text-navy">{erro}</p>
            ) : dados ? (
              <>
                <p className="mb-3 inline-block rounded-full bg-gold/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-navy">Autêntico</p>
                <p className="text-sm text-navy">
                  <strong>{dados.nome}</strong> participou de <strong>{dados.atividade}</strong> em {dataPorExtenso(dados.data_atividade)}, com carga horária de {formatarHoras(Number(dados.horas))}.
                </p>
              </>
            ) : (
              <p className="text-sm text-navy">Nenhum certificado encontrado com esse código. Confira se digitou certo.</p>
            )}
          </div>
        </div>
      </section>
    </Layout>
  )
}

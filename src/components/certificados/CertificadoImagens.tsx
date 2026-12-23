/** Cadastro de assinaturas e fundos (só presidente, admin e admin do painel; o banco garante). */
import { useState } from 'react'
import { toast } from 'sonner'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { validarImagem, type useAssinaturas, type useFundos } from '@/hooks/useCertificados'

type Assin = ReturnType<typeof useAssinaturas>
type Fundos = ReturnType<typeof useFundos>

export function CertificadoImagens({ assin, fundos }: { assin: Assin; fundos: Fundos }) {
  const [nome, setNome] = useState('')
  const [cargo, setCargo] = useState('')
  const [padrao, setPadrao] = useState(false)
  const [arquivoA, setArquivoA] = useState<File | null>(null)
  const [nomeFundo, setNomeFundo] = useState('')
  const [arquivoF, setArquivoF] = useState<File | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const escolher = (f: File | undefined, set: (f: File | null) => void) => {
    if (!f) return set(null)
    const erro = validarImagem(f)
    if (erro) {
      toast.error(erro)
      return set(null)
    }
    set(f)
  }
  const executar = async (fn: () => Promise<unknown>, ok: string) => {
    setOcupado(true)
    try {
      await fn()
      toast.success(ok)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível concluir.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="space-y-5 rounded-lg border border-gold/30 bg-cream/50 p-3 text-sm">
      <p className="text-xs text-navy-light">
        As imagens ficam num espaço privado do Supabase (nunca no site público nem no git). PNG ou JPG de até 2 MB; para assinatura, prefira PNG com fundo transparente.
      </p>

      <section aria-label="Assinaturas" className="space-y-2">
        <h4 className="font-semibold text-navy">Assinaturas</h4>
        {assin.assinaturas.length === 0 && <p className="text-xs text-navy-light">Nenhuma cadastrada.</p>}
        <ul className="space-y-1">
          {assin.assinaturas.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded bg-white px-2 py-1">
              <span className="min-w-0 flex-1 truncate">
                {a.nome} <span className="text-navy-light">· {a.cargo}</span>
              </span>
              <label className="flex shrink-0 items-center gap-1 text-xs">
                <input type="checkbox" className="h-5 w-5 accent-gold-dark" checked={a.padrao} onChange={() => void assin.alternarPadrao(a).then((m) => m && toast.error(m))} />
                Padrão
              </label>
              <Button size="icon" variant="ghost" className="h-9 w-9" aria-label={`Remover a assinatura de ${a.nome}`} disabled={ocupado} onClick={() => void executar(async () => { const m = await assin.remover(a); if (m) throw new Error(m) }, 'Assinatura removida.')}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!arquivoA || !nome.trim() || !cargo.trim()) return toast.error('Preencha nome, cargo e escolha a imagem.')
            void executar(async () => {
              await assin.adicionar({ nome, cargo, padrao, arquivo: arquivoA })
              setNome('')
              setCargo('')
              setPadrao(false)
              setArquivoA(null)
              ;(e.target as HTMLFormElement).reset()
            }, 'Assinatura cadastrada.')
          }}
        >
          <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome" aria-label="Nome da assinatura" maxLength={120} className="bg-white" />
          <Input value={cargo} onChange={(e) => setCargo(e.target.value)} placeholder="Cargo" aria-label="Cargo da assinatura" maxLength={120} className="bg-white" />
          <input type="file" accept="image/png,image/jpeg" aria-label="Imagem da assinatura" className="w-full min-w-0 text-xs sm:col-span-2" onChange={(e) => escolher(e.target.files?.[0], setArquivoA)} />
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" className="h-5 w-5 accent-gold-dark" checked={padrao} onChange={(e) => setPadrao(e.target.checked)} />
            Já vem marcada ao emitir
          </label>
          <Button type="submit" size="sm" disabled={ocupado}>
            Adicionar assinatura
          </Button>
        </form>
      </section>

      <section aria-label="Fundos" className="space-y-2">
        <h4 className="font-semibold text-navy">Imagens de fundo</h4>
        <p className="text-xs text-navy-light">Tamanho ideal: A4 deitado (3508 × 2480 px ou proporção parecida). O fundo padrão do LIDA sempre existe.</p>
        {fundos.fundos.length === 0 && <p className="text-xs text-navy-light">Nenhum fundo enviado.</p>}
        <ul className="space-y-1">
          {fundos.fundos.map((f) => (
            <li key={f.id} className="flex items-center gap-2 rounded bg-white px-2 py-1">
              <span className="min-w-0 flex-1 truncate">{f.nome}</span>
              <Button size="icon" variant="ghost" className="h-9 w-9" aria-label={`Remover o fundo ${f.nome}`} disabled={ocupado} onClick={() => void executar(async () => { const m = await fundos.remover(f); if (m) throw new Error(m) }, 'Fundo removido.')}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-2 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!arquivoF || !nomeFundo.trim()) return toast.error('Dê um nome e escolha a imagem.')
            void executar(async () => {
              await fundos.adicionar({ nome: nomeFundo, arquivo: arquivoF })
              setNomeFundo('')
              setArquivoF(null)
              ;(e.target as HTMLFormElement).reset()
            }, 'Fundo cadastrado.')
          }}
        >
          <Input value={nomeFundo} onChange={(e) => setNomeFundo(e.target.value)} placeholder="Nome do fundo" aria-label="Nome do fundo" maxLength={120} className="bg-white" />
          <input type="file" accept="image/png,image/jpeg" aria-label="Imagem do fundo" className="w-full min-w-0 text-xs" onChange={(e) => escolher(e.target.files?.[0], setArquivoF)} />
          <Button type="submit" size="sm" disabled={ocupado} className="sm:col-span-2">
            Adicionar fundo
          </Button>
        </form>
      </section>
    </div>
  )
}

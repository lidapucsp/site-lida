import { useState } from 'react'
import { X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { buscarPessoas, nomeDaPessoa, type PessoaReuniao } from '@/lib/reunioes'

interface SugestoesProps {
  pessoas: PessoaReuniao[]
  busca: string
  excluir?: string[]
  onEscolher: (p: PessoaReuniao) => void
}

function Sugestoes({ pessoas, busca, excluir, onEscolher }: SugestoesProps) {
  const achadas = buscarPessoas(pessoas, busca, excluir).slice(0, 8)
  if (!busca.trim() || !achadas.length) return null
  return (
    <ul role="listbox" className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-lg border border-navy/10 bg-white py-1 shadow-lg">
      {achadas.map((p) => (
        <li key={p.id} role="option" aria-selected={false}>
          {/* onMouseDown: escolhe antes de o campo perder o foco */}
          <button type="button" className="block w-full px-3 py-2 text-left text-sm text-navy hover:bg-cream" onMouseDown={(e) => { e.preventDefault(); onEscolher(p) }}>
            {p.nome}
          </button>
        </li>
      ))}
    </ul>
  )
}

const Chip = ({ nome, onTirar }: { nome: string; onTirar: () => void }) => (
  <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-navy px-2.5 py-1 text-xs text-cream">
    <span className="truncate">{nome}</span>
    <button type="button" aria-label={`Tirar ${nome}`} onClick={onTirar} className="hover:text-gold">
      <X className="h-3 w-3" />
    </button>
  </span>
)

/** Várias pessoas: digita, clica, e a pessoa sobe como chip removível. */
export function SeletorPessoas({ pessoas, valor, onMudar }: { pessoas: PessoaReuniao[]; valor: string[]; onMudar: (ids: string[]) => void }) {
  const [busca, setBusca] = useState('')
  return (
    <div className="space-y-2">
      {valor.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {valor.map((id) => (
            <Chip key={id} nome={nomeDaPessoa(pessoas, id)} onTirar={() => onMudar(valor.filter((x) => x !== id))} />
          ))}
        </div>
      )}
      <div className="relative">
        <Input aria-label="Buscar pessoa cadastrada" placeholder="Digite um nome para buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <Sugestoes pessoas={pessoas} busca={busca} excluir={valor} onEscolher={(p) => { onMudar([...valor, p.id]); setBusca('') }} />
      </div>
    </div>
  )
}

interface QuemProps {
  pessoas: PessoaReuniao[]
  quemId: string | null
  quemNome: string
  onMudar: (quemId: string | null, quemNome: string) => void
}

/** Uma pessoa cadastrada (clicando na sugestão) ou um nome digitado. */
export function SeletorQuem({ pessoas, quemId, quemNome, onMudar }: QuemProps) {
  if (quemId) {
    return (
      <div className="flex min-h-10 items-center">
        <Chip nome={nomeDaPessoa(pessoas, quemId)} onTirar={() => onMudar(null, '')} />
      </div>
    )
  }
  return (
    <div className="relative">
      <Input aria-label="Quem faz" placeholder="Quem faz (busque ou digite)" maxLength={200} value={quemNome} onChange={(e) => onMudar(null, e.target.value)} />
      <Sugestoes pessoas={pessoas} busca={quemNome} onEscolher={(p) => onMudar(p.id, '')} />
    </div>
  )
}

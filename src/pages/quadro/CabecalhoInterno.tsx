import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'

/** Cabeçalho escuro das telas do sistema novo. */
export function CabecalhoInterno({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children?: ReactNode }) {
  return (
    <header className="bg-navy-deep text-cream">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-3 px-4 py-4 lg:px-6">
        <div className="min-w-0">
          <Link to="/membros" className="mb-1 inline-flex items-center gap-1 text-xs text-gold-light hover:text-gold">
            <ArrowLeft className="h-3.5 w-3.5" /> Área de Membros
          </Link>
          <h1 className="text-xl font-bold">{titulo}</h1>
          {subtitulo && <p className="truncate text-xs text-gold-light">{subtitulo}</p>}
        </div>
        {children}
      </div>
    </header>
  )
}

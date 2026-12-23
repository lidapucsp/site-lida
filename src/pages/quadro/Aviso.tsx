import type { ReactNode } from 'react'
import { Loader2, Lock } from 'lucide-react'

export function Carregando() {
  return (
    <div className="flex justify-center py-20" role="status" aria-label="Carregando">
      <Loader2 className="h-10 w-10 animate-spin text-gold" />
    </div>
  )
}

export function Aviso({ titulo, texto, children }: { titulo: string; texto: string; children?: ReactNode }) {
  return (
    <div className="mx-auto mt-16 max-w-sm px-4 text-center">
      <Lock className="mx-auto h-8 w-8 text-gold-dark" />
      <h2 className="mt-3 text-lg font-bold text-navy">{titulo}</h2>
      <p className="mt-1 text-sm text-navy-light">{texto}</p>
      {children && <div className="mt-4 flex justify-center gap-2">{children}</div>}
    </div>
  )
}

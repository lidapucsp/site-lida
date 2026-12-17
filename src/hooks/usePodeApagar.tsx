import { createContext, useContext, type ReactNode } from 'react'

/**
 * Diz às telas do painel se a pessoa pode apagar de vez em cada área. Só esconde o botão:
 * quem recusa é o banco (regras "Área apaga ...", supabase/SISTEMA_NOVO_BANCO.md).
 * Fora do painel, não há restrição na tela.
 */
const PodeApagarContext = createContext<(area: string) => boolean>(() => true)

export function PodeApagarProvider({ podeApagar, children }: { podeApagar: (area: string) => boolean; children: ReactNode }) {
  return <PodeApagarContext.Provider value={podeApagar}>{children}</PodeApagarContext.Provider>
}

export const usePodeApagar = (area: string) => useContext(PodeApagarContext)(area)

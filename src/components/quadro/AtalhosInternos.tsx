import { Link } from 'react-router-dom'
import { ClipboardCheck, ClipboardList, FileCheck2, GraduationCap, KanbanSquare, UserCog } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCargos } from '@/hooks/useCargos'
import { podeGerenciarCargos } from '@/lib/quadro'
import { podeVerPresenca } from '@/lib/presenca'
import { podeVerReunioes } from '@/lib/reunioes'
import { podeGerirTermos } from '@/lib/termos'
import { podeConcederAcesso, podeGerenciarTurmas } from '@/lib/turmas'

interface Props {
  userId: string | undefined
  /** `profiles.is_admin` */
  adminDoPainel: boolean
}

/** Links do sistema novo nos cabeçalhos escuros. Quem não tem cargo não vê nada. */
export function AtalhosInternos({ userId, adminDoPainel }: Props) {
  const { cargos, loading } = useCargos(userId)
  if (loading) return null

  return (
    <>
      {cargos.length > 0 && (
        <Button asChild variant="ghost" size="sm" className="text-cream hover:bg-gold/20 hover:text-gold">
          <Link to="/quadro">
            <KanbanSquare className="w-4 h-4 mr-2" />
            Tarefas
          </Link>
        </Button>
      )}
      {podeVerReunioes(adminDoPainel, cargos) && (
        <Button asChild variant="ghost" size="sm" className="text-cream hover:bg-gold/20 hover:text-gold">
          <Link to="/reunioes-internas">
            <ClipboardList className="w-4 h-4 mr-2" />
            Reuniões
          </Link>
        </Button>
      )}
      {podeVerPresenca(adminDoPainel, cargos) && (
        <Button asChild variant="ghost" size="sm" className="text-cream hover:bg-gold/20 hover:text-gold">
          <Link to="/presenca">
            <ClipboardCheck className="w-4 h-4 mr-2" />
            Presença
          </Link>
        </Button>
      )}
      {podeGerirTermos(adminDoPainel, cargos) && (
        <Button asChild variant="ghost" size="sm" className="text-cream hover:bg-gold/20 hover:text-gold">
          <Link to="/termos-de-adesao">
            <FileCheck2 className="w-4 h-4 mr-2" />
            Termos de adesão
          </Link>
        </Button>
      )}
      {(podeGerenciarTurmas(adminDoPainel, cargos) || podeConcederAcesso(adminDoPainel, cargos)) && (
        <Button asChild variant="ghost" size="sm" className="text-cream hover:bg-gold/20 hover:text-gold">
          <Link to="/turmas">
            <GraduationCap className="w-4 h-4 mr-2" />
            Turmas
          </Link>
        </Button>
      )}
      {podeGerenciarCargos(adminDoPainel, cargos) && (
        <Button asChild variant="ghost" size="sm" className="text-cream hover:bg-gold/20 hover:text-gold">
          <Link to="/quadro/pessoas">
            <UserCog className="w-4 h-4 mr-2" />
            Pessoas e cargos
          </Link>
        </Button>
      )}
    </>
  )
}

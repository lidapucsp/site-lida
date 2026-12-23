/**
 * Turmas e acessos (/turmas): turmas por semestre, ligar contas às turmas e liberar acesso extra (HIST-03 e HIST-04).
 * Liga contas e cuida das turmas: admin, presidente, diretores, Administrativo e Acadêmico. Libera acesso extra: admin, presidente e diretores.
 * Quem garante isso é a RLS (supabase/SISTEMA_NOVO_BANCO.md).
 */
import { useEffect } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/hooks/useAuth'
import { useCargos } from '@/hooks/useCargos'
import { usePessoas, useTurmas } from '@/hooks/useTurmas'
import { podeAlterarFiltro, podeConcederAcesso, podeGerenciarTurmas } from '@/lib/turmas'
import { AbaAcessosExtras } from '@/components/turmas/AbaAcessosExtras'
import { AbaLigarContas } from '@/components/turmas/AbaLigarContas'
import { AbaTurmas } from '@/components/turmas/AbaTurmas'
import { Aviso, Carregando } from './quadro/Aviso'
import { CabecalhoInterno } from './quadro/CabecalhoInterno'

export default function Turmas() {
  const { user, profile } = useAuth()
  const { cargos, loading: carregandoCargos } = useCargos(user?.id)
  const admin = profile?.is_admin ?? false
  const gerencia = podeGerenciarTurmas(admin, cargos)
  const concede = podeConcederAcesso(admin, cargos)
  const { turmas, loading, error, refetch } = useTurmas()
  const { pessoas } = usePessoas()

  useEffect(() => {
    document.title = 'Turmas e acessos · LIDA'
  }, [])

  if (carregandoCargos || loading) return <Carregando />
  if (!gerencia && !concede) {
    return <Aviso titulo="Sem acesso" texto="Esta tela é de quem cuida das turmas: presidência, diretoria, Administrativo e Acadêmico." />
  }

  return (
    <div className="min-h-screen bg-cream pb-24">
      <CabecalhoInterno titulo="Turmas e acessos" subtitulo="Cada pessoa vê o conteúdo do semestre dela; aqui você liga as contas e libera exceções." />
      <main className="mx-auto max-w-5xl px-4 py-6">
        {error && (
          <p className="mb-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            Não foi possível ler as turmas. O SQL da HIST-03 já foi aplicado no Supabase?
          </p>
        )}
        <Tabs defaultValue={gerencia ? 'turmas' : 'extras'} className="space-y-6">
          <TabsList>
            {gerencia && <TabsTrigger value="turmas">Turmas</TabsTrigger>}
            {gerencia && <TabsTrigger value="contas">Ligar contas</TabsTrigger>}
            {concede && <TabsTrigger value="extras">Acessos extras</TabsTrigger>}
          </TabsList>
          {gerencia && (
            <TabsContent value="turmas">
              <AbaTurmas turmas={turmas} refetch={refetch} alteraFiltro={podeAlterarFiltro(admin, cargos)} />
            </TabsContent>
          )}
          {gerencia && (
            <TabsContent value="contas">
              <AbaLigarContas turmas={turmas} pessoas={pessoas} />
            </TabsContent>
          )}
          {concede && (
            <TabsContent value="extras">
              <AbaAcessosExtras turmas={turmas} pessoas={pessoas} />
            </TabsContent>
          )}
        </Tabs>
      </main>
    </div>
  )
}

import { useState } from 'react'
import { RECURSOS } from '@/lib/recursos'
import { useAuth } from '@/hooks/useAuth'
import { useCargos } from '@/hooks/useCargos'
import { podeEntrarNoPainel, temPoderTotal } from '@/lib/permissoesConteudo'
import { AtalhosInternos } from '@/components/quadro/AtalhosInternos'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Video, Users, MessageSquare, LogOut, UserCircle, Shield, Home, Mail, Heart, Network, FolderClock } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import ReunioesSection from '@/components/membros/ReunioesSection'
import MateriaisSection from '@/components/membros/MateriaisSection'
import ForumSection from '@/components/membros/ForumSection'
import MembrosSection from '@/components/membros/MembrosSection'
import PerfilSection from '@/components/membros/PerfilSection'
import ComunicadosSection from '@/components/membros/ComunicadosSection'
import InteressesSection from '@/components/membros/InteressesSection'
import EcossistemaSection from '@/components/membros/EcossistemaSection'

export default function AreaMembros() {
  const { user, profile, signOut } = useAuth()
  const { cargos } = useCargos(user?.id)
  const veOPainel = podeEntrarNoPainel(profile?.is_admin ?? false, cargos)
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState('reunioes')

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-cream via-white to-gold-light/10">
      {/* Header */}
      <header className="bg-navy-deep/95 backdrop-blur-xl text-cream border-b border-gold/20 sticky top-0 z-50 shadow-xl">
        <div className="container mx-auto px-4 py-3 sm:py-6">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <img src="/LIDA-logo-branco.PNG" alt="LIDA" className="h-10 w-auto object-contain hidden md:block" />
              <Avatar className="h-10 w-10 sm:h-12 sm:w-12 border-2 border-gold">
                <AvatarImage src={profile?.avatar_url || ''} />
                <AvatarFallback className="bg-gold text-navy font-bold">
                  {profile?.username?.charAt(0).toUpperCase() || 'M'}
                </AvatarFallback>
              </Avatar>
              <div>
                <h1 className="text-base sm:text-2xl font-display font-bold leading-tight truncate">
                  Bem-vindo(a), {profile?.full_name || profile?.username}!
                </h1>
                <p className="text-gold-light text-xs sm:text-sm">Área de Membros LIDA</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <AtalhosInternos userId={user?.id} adminDoPainel={profile?.is_admin ?? false} />
              {veOPainel ? (
                <Button
                  variant="hero"
                  size="sm"
                  onClick={() => navigate('/admin')}
                  className="shadow-lg shadow-gold/20"
                >
                  <Shield className="w-4 h-4 mr-2" />
                  {temPoderTotal(profile?.is_admin ?? false, cargos) ? 'Painel Admin' : 'Painel de conteúdo'}
                </Button>
              ) : (
                <Button
                  variant="hero"
                  size="sm"
                  onClick={() => navigate('/')}
                  className="shadow-lg shadow-gold/20"
                >
                  <Home className="w-4 h-4 mr-2" />
                  Ver Site
                </Button>
              )}
              <Button
                variant="ghost"
                onClick={handleLogout}
                className="text-cream hover:bg-gold/20 hover:text-gold"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Sair
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container mx-auto px-4 py-8">
        <Link
          to="/membros/historico"
          className="mx-auto mb-6 flex w-full max-w-6xl items-center gap-3 rounded-lg border border-gold/30 bg-white px-4 py-3 text-navy shadow-sm transition-colors hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
        >
          <FolderClock className="h-5 w-5 shrink-0 text-gold-dark" aria-hidden />
          <span className="text-sm">
            <strong className="font-display">Histórico por semestre</strong>
            <span className="block text-xs text-navy-light">Aulas, materiais e pessoas de cada turma</span>
          </span>
        </Link>
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid grid-cols-2 sm:grid-cols-3 lg:flex w-full max-w-6xl mx-auto h-auto">
            <TabsTrigger
              value="materiais"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream"
            >
              <Video className="w-4 h-4 mr-2" />
              Materiais
            </TabsTrigger>
            <TabsTrigger
              value="reunioes"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream"
            >
              <Video className="w-4 h-4 mr-2" />
              Reuniões
            </TabsTrigger>
            {RECURSOS.forum && (
              <TabsTrigger
                value="forum"
                className="data-[state=active]:bg-navy data-[state=active]:text-cream"
              >
                <MessageSquare className="w-4 h-4 mr-2" />
                Fórum
              </TabsTrigger>
            )}
            <TabsTrigger
              value="comunicados"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream"
            >
              <Mail className="w-4 h-4 mr-2" />
              Comunicados
            </TabsTrigger>
            {RECURSOS.interesses && (
              <TabsTrigger
                value="interesses"
                className="data-[state=active]:bg-navy data-[state=active]:text-cream"
              >
                <Heart className="w-4 h-4 mr-2" />
                Interesses
              </TabsTrigger>
            )}
            <TabsTrigger
              value="membros"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream"
            >
              <Users className="w-4 h-4 mr-2" />
              Membros
            </TabsTrigger>
            <TabsTrigger
              value="ecossistema"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream"
            >
              <Network className="w-4 h-4 mr-2" />
              Ecossistema
            </TabsTrigger>
            <TabsTrigger
              value="perfil"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream"
            >
              <UserCircle className="w-4 h-4 mr-2" />
              Meu Perfil
            </TabsTrigger>
          </TabsList>

          <TabsContent value="materiais">
            <MateriaisSection />
          </TabsContent>

          <TabsContent value="reunioes">
            <ReunioesSection />
          </TabsContent>

          {RECURSOS.forum && (
            <TabsContent value="forum">
              <ForumSection />
            </TabsContent>
          )}

          <TabsContent value="comunicados">
            <ComunicadosSection />
          </TabsContent>

          {RECURSOS.interesses && (
            <TabsContent value="interesses">
              <InteressesSection />
            </TabsContent>
          )}

          <TabsContent value="membros">
            <MembrosSection />
          </TabsContent>

          <TabsContent value="ecossistema">
            <EcossistemaSection />
          </TabsContent>

          <TabsContent value="perfil">
            <PerfilSection />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}

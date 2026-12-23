import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useCargos } from '@/hooks/useCargos'
import { abasDoPainel, podeApagarNaArea, temPoderTotal, type AbaPainel } from '@/lib/permissoesConteudo'
import { PodeApagarProvider } from '@/hooks/usePodeApagar'
import { AtalhosInternos } from '@/components/quadro/AtalhosInternos'
import { RECURSOS } from '@/lib/recursos'
import { useEixos } from '@/hooks/useEixos'
import { usePublicacoes } from '@/hooks/usePublicacoes'
import { useEventos } from '@/hooks/useEventos'
import { useProfiles } from '@/hooks/useProfiles'
import { useTarefas } from '@/hooks/useTarefas'
import { supabase } from '@/lib/supabase'
import { formatDateBR } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { 
  LayoutDashboard, 
  LogOut, 
  Users, 
  FileText, 
  Calendar, 
  Target, 
  UserCog,
  TrendingUp,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Video,
  Home,
  Mail,
  ClipboardList,
  Heart,
  Database,
  Shield,
  List,
  CheckSquare,
  ArrowRight
} from 'lucide-react'
import { AdminEixos } from '@/components/admin/AdminEixos'
import { AdminPublicacoes } from '@/components/admin/AdminPublicacoes'
import { AdminEventos } from '@/components/admin/AdminEventos'
import { AdminMembrosGeral } from '@/components/admin/AdminMembrosGeral'
import { AdminMembros } from '@/components/admin/AdminMembros'
import AdminReunioes from '@/components/admin/AdminReunioes'
import AdminCalendario from '@/components/admin/AdminCalendario'
import AdminComunicados from '@/components/admin/AdminComunicados'
import { AdminProcessoSeletivo } from '@/components/admin/AdminProcessoSeletivo'
import { AdminInteresses } from '@/components/admin/AdminInteresses'
import AdminMateriais from '@/components/admin/AdminMateriais'
import { parseISO } from 'date-fns'

export default function Admin() {
  const navigate = useNavigate()
  const { user, profile, isAdmin, signOut } = useAuth()
  const { cargos } = useCargos(user?.id)
  // Só a tela: quem decide o que cada um grava é o banco (supabase/SISTEMA_NOVO_BANCO.md)
  const abas = abasDoPainel(isAdmin, cargos)
  // Admin e presidente fazem tudo; só o admin concede is_admin (o banco confere)
  const poderTotal = temPoderTotal(isAdmin, cargos)
  const podeApagar = (area: string) => podeApagarNaArea(isAdmin, cargos, area)
  const tem = (aba: AbaPainel) => abas.includes(aba)
  const { eixos } = useEixos()
  const { publicacoes } = usePublicacoes({ status: 'todos' })
  const { eventos } = useEventos({ status: 'todos' })
  const { profiles } = useProfiles()
  const [abaEscolhida, setActiveTab] = useState('dashboard')
  const activeTab = abas.includes(abaEscolhida as AbaPainel) ? abaEscolhida : (abas[0] ?? 'dashboard')
  const [comunicadosCount, setComunicadosCount] = useState(0)
  const [materiaisCount, setMateriaisCount] = useState(0)
  const [reunioesCount, setReunioesCount] = useState(0)
  const [membrosCount, setMembrosCount] = useState(0)
  const [contatosNovosCount, setContatosNovosCount] = useState(0)
  const [equipesCount, setEquipesCount] = useState(0)
  const [tarefasEcossistemaAtivas, setTarefasEcossistemaAtivas] = useState(0)
  const [membroLogadoId, setMembroLogadoId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // Buscar membro_id do profile assim que disponível
  useEffect(() => {
    if (profile?.membro_id) {
      setMembroLogadoId(profile.membro_id)
    }
  }, [profile?.membro_id])

  // Buscar tarefas do membro logado (se ele estiver na tabela membros)
  const { tarefas: minhasTarefas, loading: loadingTarefas } = useTarefas({ 
    membroId: membroLogadoId || undefined 
  })

  // Buscar counts de comunicados, reuniões e membros da diretoria
  useEffect(() => {
    fetchCounts()
  }, [])

  const fetchCounts = async () => {
    try {
      const [comunicadosRes, materiaisRes, reunioesRes, membrosRes, contatosRes, equipesRes, tarefasEcoRes] = await Promise.all([
        supabase.from('comunicados').select('*', { count: 'exact', head: true }),
        supabase.from('materiais').select('*', { count: 'exact', head: true }),
        supabase.from('aulas').select('*', { count: 'exact', head: true }),
        supabase.from('membros').select('*', { count: 'exact', head: true }),
        supabase.from('contatos').select('*', { count: 'exact', head: true }).eq('status', 'novo'),
        supabase.from('equipes').select('*', { count: 'exact', head: true }).eq('ativo', true),
        supabase.from('tarefas_ecossistema').select('*', { count: 'exact', head: true }).not('status', 'in', '(concluida,cancelada)')
      ])

      setComunicadosCount(comunicadosRes.count || 0)
      setMateriaisCount(materiaisRes.count || 0)
      setReunioesCount(reunioesRes.count || 0)
      setMembrosCount(membrosRes.count || 0)
      setContatosNovosCount(contatosRes.count || 0)
      setEquipesCount(equipesRes.count || 0)
      setTarefasEcossistemaAtivas(tarefasEcoRes.count || 0)
    } catch (error) {
      console.error('Erro ao buscar counts:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    await signOut()
    navigate('/login')
  }

  // Membros da Diretoria (busca da tabela membros)
  const membrosDiretoria = membrosCount
  
  // Estimativa de uso do Supabase (baseado em registros)
  // Plano gratuito: 500MB de banco de dados, ~50k linhas
  const totalRegistros = 
    (eixos?.length || 0) + 
    (publicacoes?.length || 0) + 
    (eventos?.length || 0) + 
    (profiles?.length || 0) + 
    comunicadosCount + 
    materiaisCount + 
    reunioesCount + 
    membrosCount
  const estimativaUsoSupabase = Math.min((totalRegistros / 50000) * 100, 100).toFixed(1)

  const stats = [
    {
      title: 'Publicações',
      value: publicacoes?.length || 0,
      icon: BookOpen,
      color: 'text-gold-dark',
      bgColor: 'bg-gold/15',
    },
    {
      title: 'Eventos',
      value: eventos?.length || 0,
      icon: CalendarCheck,
      color: 'text-gold-dark',
      bgColor: 'bg-gold/15',
    },
    {
      title: 'Comunicados',
      value: comunicadosCount,
      icon: Mail,
      color: 'text-gold-dark',
      bgColor: 'bg-gold/15',
    },
    {
      title: 'Materiais',
      value: materiaisCount,
      icon: BookOpen,
      color: 'text-gold-dark',
      bgColor: 'bg-gold/15',
    },
    {
      title: 'Reuniões',
      value: reunioesCount,
      icon: Video,
      color: 'text-gold-dark',
      bgColor: 'bg-gold/15',
    },
    {
      title: 'Participantes',
      value: profiles?.length || 0,
      icon: Users,
      color: 'text-gold-dark',
      bgColor: 'bg-gold/15',
    },
  ]

  return (
    <div className="min-h-screen bg-cream">
      {/* Header */}
      <header className="bg-navy-deep/90 backdrop-blur-xl border-b border-gold/20 sticky top-0 z-50 shadow-xl">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-4">
              <img src="/LIDA-logo-branco.PNG" alt="LIDA" className="h-10 w-auto object-contain hidden sm:block" />
              <div>
              <h1 className="text-lg sm:text-2xl font-display font-bold text-cream leading-tight">
                {poderTotal ? 'Painel Administrativo' : 'Painel de conteúdo'}
              </h1>
              <p className="text-sm text-gold-light">
                Bem-vindo(a), {profile?.full_name || profile?.username}
              </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <AtalhosInternos userId={user?.id} adminDoPainel={profile?.is_admin ?? false} />
              <Button
                variant="hero"
                size="sm"
                onClick={() => navigate('/')}
                className="shadow-lg shadow-gold/20"
              >
                <Home className="w-4 h-4 mr-2" />
                Ver Site
              </Button>
              <Button
                variant="ghost"
                onClick={handleLogout}
                className="text-cream hover:bg-gold/10"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Sair
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8">
        <PodeApagarProvider podeApagar={podeApagar}>
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid grid-cols-5 sm:flex w-full sm:justify-start h-auto">
            {tem('dashboard') && (
          <TabsTrigger 
              value="dashboard" 
              className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span className="hidden sm:inline">Dashboard</span>
            </TabsTrigger>
            )}
            {tem('eixos') && (
          <TabsTrigger 
              value="eixos"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
            >
              <Target className="w-4 h-4" />
              <span className="hidden sm:inline">Eixos</span>
            </TabsTrigger>
            )}
            {tem('publicacoes') && (
          <TabsTrigger 
              value="publicacoes"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
            >
              <FileText className="w-4 h-4" />
              <span className="hidden sm:inline">Publicações</span>
            </TabsTrigger>
            )}
            {tem('eventos') && (
          <TabsTrigger 
              value="eventos"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
            >
              <Calendar className="w-4 h-4" />
              <span className="hidden sm:inline">Eventos</span>
            </TabsTrigger>
            )}
            {tem('calendario') && (
          <TabsTrigger 
              value="calendario"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
            >
              <CalendarDays className="w-4 h-4" />
              <span className="hidden sm:inline">Calendário</span>
            </TabsTrigger>
            )}
            {tem('materiais') && (
          <TabsTrigger 
              value="materiais"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
            >
              <FileText className="w-4 h-4" />
              <span className="hidden sm:inline">Materiais</span>
            </TabsTrigger>
            )}
            {tem('reunioes') && (
          <TabsTrigger 
              value="reunioes"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
            >
              <Video className="w-4 h-4" />
              <span className="hidden sm:inline">Reuniões</span>
            </TabsTrigger>
            )}
            {tem('membros') && (
          <TabsTrigger 
              value="membros"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
            >
              <Users className="w-4 h-4" />
              <span className="hidden sm:inline">Membros</span>
            </TabsTrigger>
            )}
            {RECURSOS.interesses && tem('interesses') && (
              <TabsTrigger 
                value="interesses"
                className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
              >
                <Heart className="w-4 h-4" />
                <span className="hidden sm:inline">Interesses</span>
              </TabsTrigger>
            )}
            {tem('comunicados') && (
          <TabsTrigger 
              value="comunicados"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
            >
              <Mail className="w-4 h-4" />
              <span className="hidden sm:inline">Comunicados</span>
            </TabsTrigger>
            )}
            {tem('processo-seletivo') && (
          <TabsTrigger 
              value="processo-seletivo"
              className="data-[state=active]:bg-navy data-[state=active]:text-cream flex items-center gap-2 py-3 hover:bg-gold/20"
            >
              <ClipboardList className="w-4 h-4" />
              <span className="hidden sm:inline">Seletivo</span>
            </TabsTrigger>
            )}
          </TabsList>

          {/* Dashboard Tab */}
          {tem('dashboard') && (
          <TabsContent value="dashboard" className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {stats.map((stat) => {
                const Icon = stat.icon
                return (
                  <Card key={stat.title} className="border-navy/10 hover:border-gold/60 hover:shadow-xl hover:-translate-y-1 transition-all duration-300">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                      <CardTitle className="text-sm font-medium text-navy-light">
                        {stat.title}
                      </CardTitle>
                      <div className={`p-2 rounded-lg ${stat.bgColor}`}>
                        <Icon className={`w-5 h-5 ${stat.color}`} />
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="text-4xl font-display font-bold text-navy">
                        {stat.value}
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <Card className="border-navy/10 hover:border-gold/50 hover:shadow-lg transition-all duration-300">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-navy flex items-center gap-2">
                      <CheckSquare className="w-5 h-5 text-gold" />
                      Minhas Tarefas
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate('/admin/tarefas')}
                      className="text-gold hover:bg-gold hover:text-white transition-colors"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                  <CardDescription>
                    Tarefas atribuídas a você
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {!membroLogadoId ? (
                    <div className="text-center py-6 text-navy-light text-sm">
                      Você não está vinculado a um membro da diretoria
                    </div>
                  ) : minhasTarefas.filter(t => t.status !== 'concluido').length === 0 ? (
                    <div className="text-center py-6 text-navy-light text-sm">
                      Nenhuma tarefa pendente
                    </div>
                  ) : (
                    minhasTarefas
                      .filter(t => t.status !== 'concluido')
                      .slice(0, 4)
                      .map((tarefa) => (
                        <div
                          key={tarefa.id}
                          className="p-3 bg-cream rounded-lg border border-gold/10 hover:border-gold/30 transition-colors cursor-pointer"
                          onClick={() => navigate('/admin/tarefas')}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium text-navy line-clamp-1 flex-1">
                              {tarefa.titulo}
                            </p>
                            <span className={`text-xs px-2 py-0.5 rounded ${
                              tarefa.status === 'em_progresso' 
                                ? 'bg-yellow-100 text-yellow-800' 
                                : 'bg-blue-100 text-blue-800'
                            }`}>
                              {tarefa.status === 'em_progresso' ? 'Em Progresso' : 'A Fazer'}
                            </span>
                          </div>
                          {tarefa.prazo && (
                            <p className="text-xs text-navy-light mt-1">
                              Prazo: {formatDateBR(tarefa.prazo)}
                            </p>
                          )}
                        </div>
                      ))
                  )}
                  <Button
                    variant="outline"
                    className="w-full mt-2"
                    onClick={() => navigate('/admin/tarefas')}
                  >
                    Gerenciar Tarefas
                  </Button>
                </CardContent>
              </Card>

              <Card className="border-navy/10 hover:border-gold/50 hover:shadow-lg transition-all duration-300">
                <CardHeader>
                  <CardTitle className="text-navy flex items-center gap-2">
                    <List className="w-5 h-5 text-gold" />
                    Conteúdos por Página
                  </CardTitle>
                  <CardDescription>
                    Quantidade de registros em cada seção
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex justify-between items-center p-2 bg-cream rounded-lg">
                    <span className="text-sm text-navy-light">Eixos</span>
                    <span className="font-semibold text-navy">{eixos?.length || 0}</span>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-cream rounded-lg">
                    <span className="text-sm text-navy-light">Publicações</span>
                    <span className="font-semibold text-navy">{publicacoes?.length || 0}</span>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-cream rounded-lg">
                    <span className="text-sm text-navy-light">Eventos</span>
                    <span className="font-semibold text-navy">{eventos?.length || 0}</span>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-cream rounded-lg">
                    <span className="text-sm text-navy-light">Comunicados</span>
                    <span className="font-semibold text-navy">{comunicadosCount}</span>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-cream rounded-lg">
                    <span className="text-sm text-navy-light">Materiais</span>
                    <span className="font-semibold text-navy">{materiaisCount}</span>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-cream rounded-lg">
                    <span className="text-sm text-navy-light">Reuniões</span>
                    <span className="font-semibold text-navy">{reunioesCount}</span>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-cream rounded-lg">
                    <span className="text-sm text-navy-light">Diretoria</span>
                    <span className="font-semibold text-navy">{membrosCount}</span>
                  </div>
                  <div className="flex justify-between items-center p-2 bg-cream rounded-lg">
                    <span className="text-sm text-navy-light">Participantes</span>
                    <span className="font-semibold text-navy">{profiles?.length || 0}</span>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-navy/10 hover:border-gold/50 hover:shadow-lg transition-all duration-300">
                <CardHeader>
                  <CardTitle className="text-navy flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-gold" />
                    Próximos Eventos
                  </CardTitle>
                  <CardDescription>
                    Eventos agendados para as próximas semanas
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {eventos && eventos
                    .filter(e => e.status === 'agendado')
                    .slice(0, 3)
                    .map((evento) => (
                      <div
                        key={evento.id}
                        className="mb-3 p-3 bg-cream rounded-lg border border-gold/10"
                      >
                        <div className="font-medium text-navy text-sm">
                          {evento.titulo}
                        </div>
                        <div className="text-xs text-navy-light mt-1">
                          {parseISO(evento.data_evento).toLocaleDateString('pt-BR')}
                          {evento.horario && ` às ${evento.horario}`}
                        </div>
                      </div>
                    ))}
                  {(!eventos || eventos.filter(e => e.status === 'agendado').length === 0) && (
                    <p className="text-sm text-navy-light text-center py-4">
                      Nenhum evento agendado
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <Card className="border-navy/10 hover:border-gold/50 hover:shadow-lg transition-all duration-300">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-navy flex items-center gap-2">
                      <Mail className="w-5 h-5 text-gold" />
                      Mensagens de Contato
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate('/admin/contatos')}
                      className="text-gold hover:bg-gold hover:text-white transition-colors"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                  <CardDescription>
                    Novas mensagens recebidas
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-center">
                    <div className="text-4xl font-bold text-navy mb-2">
                      {contatosNovosCount}
                    </div>
                    <p className="text-sm text-navy-light mb-4">
                      {contatosNovosCount === 1 ? 'mensagem nova' : 'mensagens novas'}
                    </p>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => navigate('/admin/contatos')}
                    >
                      Gerenciar Contatos
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-navy/10 hover:border-gold/50 hover:shadow-lg transition-all duration-300">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-navy flex items-center gap-2">
                      <Users className="w-5 h-5 text-gold" />
                      Ecossistema LIDA
                    </CardTitle>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate('/admin/ecossistema')}
                      className="text-gold hover:bg-gold hover:text-white transition-colors"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </div>
                  <CardDescription>
                    Gerencie equipes, tarefas e comunicados
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    <div className="flex justify-between items-center p-2 bg-cream rounded-lg">
                      <span className="text-sm text-navy-light">Equipes</span>
                      <span className="font-semibold text-navy">{equipesCount}</span>
                    </div>
                    <div className="flex justify-between items-center p-2 bg-cream rounded-lg">
                      <span className="text-sm text-navy-light">Tarefas Ativas</span>
                      <span className="font-semibold text-navy">{tarefasEcossistemaAtivas}</span>
                    </div>
                    <Button
                      variant="outline"
                      className="w-full"
                      onClick={() => navigate('/admin/ecossistema')}
                    >
                      Acessar Ecossistema
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          )}

          {/* Outras Tabs */}
          {tem('eixos') && (
          <TabsContent value="eixos">
            <AdminEixos />
          </TabsContent>
          )}

          {tem('publicacoes') && (
          <TabsContent value="publicacoes">
            <AdminPublicacoes />
          </TabsContent>
          )}

          {tem('eventos') && (
          <TabsContent value="eventos">
            <AdminEventos />
          </TabsContent>
          )}

          {tem('calendario') && (
          <TabsContent value="calendario">
            <AdminCalendario />
          </TabsContent>
          )}

          {tem('materiais') && (
          <TabsContent value="materiais">
            <AdminMateriais />
          </TabsContent>
          )}

          {tem('reunioes') && (
          <TabsContent value="reunioes">
            <AdminReunioes />
          </TabsContent>
          )}

          {tem('membros') && (
          <TabsContent value="membros">
            {/* Participantes (contas): admin e presidente, pela função manage-users */}
            {poderTotal ? (
              <AdminMembrosGeral podeConcederAdmin={isAdmin} />
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-navy-light">
                  Equipe que aparece na página <span className="font-semibold">Sobre</span> do site.
                </p>
                <AdminMembros />
              </div>
            )}
          </TabsContent>
          )}

          {RECURSOS.interesses && tem('interesses') && (
            <TabsContent value="interesses">
              <AdminInteresses />
            </TabsContent>
          )}

          {tem('comunicados') && (
          <TabsContent value="comunicados">
            <AdminComunicados />
          </TabsContent>
          )}

          {tem('processo-seletivo') && (
          <TabsContent value="processo-seletivo">
            <AdminProcessoSeletivo />
          </TabsContent>
          )}
        </Tabs>
        </PodeApagarProvider>
      </div>
    </div>
  )
}

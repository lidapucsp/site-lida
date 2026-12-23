import { useState, useEffect } from 'react'
import { useProfiles } from '@/hooks/useProfiles'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Loader2, Mail, Send, Users, AlertCircle, CheckCircle2, Clock, History, Trash2 } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { AdminEnvioEmail } from './AdminEnvioEmail'

interface Comunicado {
  id: string
  assunto: string
  mensagem: string
  enviado_em: string
  status: 'enviado' | 'falha' | 'parcial'
  destinatarios: string[]
}

export function AdminComunicados() {
  const { profiles, loading: loadingProfiles } = useProfiles()
  const { toast } = useToast()
  const [comunicados, setComunicados] = useState<Comunicado[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)

  // Buscar histórico de comunicados
  useEffect(() => {
    fetchComunicados()
  }, [])

  const fetchComunicados = async () => {
    try {
      setLoadingHistory(true)
      const { data, error } = await supabase
        .from('comunicados')
        .select('*')
        .order('enviado_em', { ascending: false })

      if (error) throw error
      setComunicados(data || [])
    } catch (error) {
      console.error('Erro ao buscar comunicados:', error)
    } finally {
      setLoadingHistory(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Tem certeza que deseja deletar este comunicado do histórico?')) return
    
    try {
      const { error } = await supabase
        .from('comunicados')
        .delete()
        .eq('id', id)
      
      if (error) throw error
      
      toast({
        title: 'Comunicado deletado',
        description: 'O comunicado foi removido do histórico.',
      })
      
      fetchComunicados()
    } catch (error) {
      toast({
        title: 'Erro',
        description: 'Não foi possível deletar o comunicado.',
        variant: 'destructive',
      })
    }
  }

  if (loadingProfiles) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-gold" />
      </div>
    )
  }

  const totalParticipantes = profiles?.length || 0

  const formatDate = (date: string) => {
    return new Date(date).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'enviado':
        return <Badge className="bg-green-500"><CheckCircle2 className="w-3 h-3 mr-1" />Enviado</Badge>
      case 'falha':
        return <Badge variant="destructive"><AlertCircle className="w-3 h-3 mr-1" />Falha</Badge>
      case 'parcial':
        return <Badge variant="secondary"><AlertCircle className="w-3 h-3 mr-1" />Parcial</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  return (
    <div className="space-y-6">
      {/* Info Card */}
      <Card className="border-blue-200 bg-blue-50">
        <CardContent className="pt-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm text-blue-900 font-medium mb-1">
                Sistema de Comunicados
              </p>
              <p className="text-xs text-blue-700">
                Escolha um modelo, veja a prévia e envie um teste para você antes do envio real. Há {totalParticipantes} conta(s) cadastrada(s).
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="enviar" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="enviar" className="flex items-center gap-2">
            <Send className="w-4 h-4" />
            Enviar
          </TabsTrigger>
          <TabsTrigger value="historico" className="flex items-center gap-2">
            <History className="w-4 h-4" />
            Histórico
          </TabsTrigger>
        </TabsList>

        <TabsContent value="enviar" forceMount className="mt-6 data-[state=inactive]:hidden">
          <AdminEnvioEmail onEnviado={fetchComunicados} />
        </TabsContent>

        <TabsContent value="historico" className="mt-6">
          <Card className="border-gold/20">
            <CardHeader>
              <CardTitle className="text-navy flex items-center gap-2">
                <History className="w-5 h-5" />
                Histórico (envios antigos)
              </CardTitle>
              <CardDescription>
                Lista de todos os comunicados enviados
              </CardDescription>
            </CardHeader>
            <CardContent>
              {loadingHistory ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-8 h-8 animate-spin text-gold" />
                </div>
              ) : comunicados.length === 0 ? (
                <div className="text-center py-12">
                  <Mail className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">Nenhum comunicado enviado ainda</p>
                </div>
              ) : (
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Assunto</TableHead>
                        <TableHead>Data/Hora</TableHead>
                        <TableHead>Destinatários</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {comunicados.map((comunicado) => (
                        <TableRow key={comunicado.id}>
                          <TableCell className="font-medium max-w-md">
                            <p className="truncate" title={comunicado.assunto}>
                              {comunicado.assunto}
                            </p>
                            <p className="text-xs text-muted-foreground truncate mt-1" title={comunicado.mensagem}>
                              {comunicado.mensagem.substring(0, 80)}...
                            </p>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatDate(comunicado.enviado_em)}
                            </div>
                          </TableCell>
                          <TableCell className="text-sm">
                            <div className="flex items-center gap-1">
                              <Users className="w-3 h-3 text-muted-foreground" />
                              {comunicado.destinatarios?.length || 0}
                            </div>
                          </TableCell>
                          <TableCell>
                            {getStatusBadge(comunicado.status)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(comunicado.id)}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

export default AdminComunicados

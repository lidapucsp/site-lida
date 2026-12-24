export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type AreaId = 'marketing' | 'academico' | 'administrativo' | 'tecnologia' | 'parcerias'
export type PrioridadeTarefa = 'baixa' | 'media' | 'alta'
export type StatusTarefa =
  | 'pendente'
  | 'recusada'
  | 'a_fazer'
  | 'em_andamento'
  | 'revisao'
  | 'concluido'
export type AcaoTarefa =
  | 'iniciar'
  | 'voltar_a_fazer'
  | 'finalizar'
  | 'aprovar_entrega'
  | 'devolver'
  | 'reabrir'
  | 'aprovar_pedido'
  | 'recusar_pedido'
  | 'reenviar'

/** Uma linha de encaminhamento: quem (pessoa cadastrada OU nome digitado), o quê, até quando. */
export interface EncaminhamentoReuniao {
  quem_id: string | null
  quem_nome: string
  o_que: string
  ate_quando: string | null
}

export interface Database {
  public: {
    Tables: {
      eixos: {
        Row: {
          id: string
          titulo: string
          icone: string
          definicao: string
          temas: string[]
          entregas: string[]
          ordem: number
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          titulo: string
          icone: string
          definicao: string
          temas: string[]
          entregas: string[]
          ordem?: number
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          titulo?: string
          icone?: string
          definicao?: string
          temas?: string[]
          entregas?: string[]
          ordem?: number
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      publicacoes: {
        Row: {
          id: string
          titulo: string
          autores: string
          data_publicacao: string
          ano: number
          eixo_id: string | null
          eixo_nome: string | null
          tipo: 'Artigo' | 'Nota Técnica' | 'Relatório' | 'Guia' | 'Resumo'
          resumo: string
          citacao: string
          arquivo_url: string | null
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          titulo: string
          autores: string
          data_publicacao: string
          ano: number
          eixo_id?: string | null
          eixo_nome?: string | null
          tipo: 'Artigo' | 'Nota Técnica' | 'Relatório' | 'Guia' | 'Resumo'
          resumo: string
          citacao: string
          arquivo_url?: string | null
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          titulo?: string
          autores?: string
          data_publicacao?: string
          ano?: number
          eixo_id?: string | null
          eixo_nome?: string | null
          tipo?: 'Artigo' | 'Nota Técnica' | 'Relatório' | 'Guia' | 'Resumo'
          resumo?: string
          citacao?: string
          arquivo_url?: string | null
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      eventos: {
        Row: {
          id: string
          titulo: string
          descricao: string
          tipo: 'Seminário' | 'Workshop' | 'Palestra' | 'Congresso' | 'Reunião' | 'Mesa Redonda'
          data_evento: string
          horario: string | null
          local: string | null
          status: 'agendado' | 'em_andamento' | 'realizado' | 'cancelado'
          possui_materiais: boolean
          url_inscricao: string | null
          url_materiais: string | null
          capacidade: number | null
          organizador: string | null
          /** Ausente enquanto a migration 20261210000000 não for aplicada */
          participacao_lida?: 'organizador' | 'participante' | 'parceiro' | null
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          titulo: string
          descricao: string
          tipo: 'Seminário' | 'Workshop' | 'Palestra' | 'Congresso' | 'Reunião' | 'Mesa Redonda'
          data_evento: string
          horario?: string | null
          local?: string | null
          status?: 'agendado' | 'em_andamento' | 'realizado' | 'cancelado'
          possui_materiais?: boolean
          url_inscricao?: string | null
          url_materiais?: string | null
          capacidade?: number | null
          organizador?: string | null
          participacao_lida?: 'organizador' | 'participante' | 'parceiro' | null
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          titulo?: string
          descricao?: string
          tipo?: 'Seminário' | 'Workshop' | 'Palestra' | 'Congresso' | 'Reunião' | 'Mesa Redonda'
          data_evento?: string
          horario?: string | null
          local?: string | null
          status?: 'agendado' | 'em_andamento' | 'realizado' | 'cancelado'
          possui_materiais?: boolean
          url_inscricao?: string | null
          url_materiais?: string | null
          capacidade?: number | null
          organizador?: string | null
          participacao_lida?: 'organizador' | 'participante' | 'parceiro' | null
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      calendario: {
        Row: {
          id: string
          titulo: string
          data: string
          tipo: 'Reunião' | 'Estudo' | 'Prazo' | 'Evento' | 'Seletivo'
          descricao: string | null
          /** Ausente enquanto a migration 20261210000001 não for aplicada */
          categoria?: 'aula' | 'oficina' | 'evento' | null
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          titulo: string
          data: string
          tipo: 'Reunião' | 'Estudo' | 'Prazo' | 'Evento' | 'Seletivo'
          descricao?: string | null
          categoria?: 'aula' | 'oficina' | 'evento' | null
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          titulo?: string
          data?: string
          tipo?: 'Reunião' | 'Estudo' | 'Prazo' | 'Evento' | 'Seletivo'
          descricao?: string | null
          categoria?: 'aula' | 'oficina' | 'evento' | null
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      membros: {
        Row: {
          id: string
          nome: string
          cargo: string
          tipo: 'coordenador' | 'diretor' | 'presidente' | 'membro'
          bio: string
          foto_url: string
          linkedin_url: string | null
          is_founder: boolean
          ordem: number
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          nome: string
          cargo: string
          tipo: 'coordenador' | 'diretor' | 'presidente' | 'membro'
          bio: string
          foto_url: string
          linkedin_url?: string | null
          is_founder?: boolean
          ordem?: number
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          nome?: string
          cargo?: string
          tipo?: 'coordenador' | 'diretor' | 'presidente' | 'membro'
          bio?: string
          foto_url?: string
          linkedin_url?: string | null
          is_founder?: boolean
          ordem?: number
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          id: string
          username: string
          full_name: string | null
          is_admin: boolean
          membro_id: string | null
          avatar_url: string | null
          bio: string | null
          linkedin: string | null
          instituicao: string | null
          funcao: string | null
          cargo: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          username: string
          full_name?: string | null
          is_admin?: boolean
          membro_id?: string | null
          avatar_url?: string | null
          bio?: string | null
          linkedin?: string | null
          instituicao?: string | null
          funcao?: string | null
          cargo?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          username?: string
          full_name?: string | null
          is_admin?: boolean
          membro_id?: string | null
          avatar_url?: string | null
          bio?: string | null
          linkedin?: string | null
          instituicao?: string | null
          funcao?: string | null
          cargo?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      tarefas: {
        Row: {
          id: string
          titulo: string
          descricao: string | null
          status: 'a_fazer' | 'em_progresso' | 'concluido'
          prioridade: 'baixa' | 'media' | 'alta'
          atribuido_para: string
          criado_por: string
          prazo: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          titulo: string
          descricao?: string | null
          status?: 'a_fazer' | 'em_progresso' | 'concluido'
          prioridade?: 'baixa' | 'media' | 'alta'
          atribuido_para: string
          criado_por: string
          prazo?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          titulo?: string
          descricao?: string | null
          status?: 'a_fazer' | 'em_progresso' | 'concluido'
          prioridade?: 'baixa' | 'media' | 'alta'
          atribuido_para?: string
          criado_por?: string
          prazo?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      areas_interesse: {
        Row: {
          id: string
          nome: string
          descricao: string
          icone: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          nome: string
          descricao: string
          icone?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          nome?: string
          descricao?: string
          icone?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      aulas: {
        Row: {
          id: string
          titulo: string
          descricao: string | null
          video_url: string
          thumbnail_url: string | null
          duracao: number | null
          data_aula: string
          eixo_id: string | null
          /** HIST-03: nulo = conteúdo geral (todas as turmas). Ausente enquanto a migration 20261225000000 não for aplicada */
          turma_id?: string | null
          palestrante: string | null
          materiais_url: string | null
          ordem: number | null
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          titulo: string
          descricao?: string | null
          video_url: string
          thumbnail_url?: string | null
          duracao?: number | null
          data_aula: string
          eixo_id?: string | null
          turma_id?: string | null
          palestrante?: string | null
          materiais_url?: string | null
          ordem?: number | null
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          titulo?: string
          descricao?: string | null
          video_url?: string
          thumbnail_url?: string | null
          duracao?: number | null
          data_aula?: string
          eixo_id?: string | null
          turma_id?: string | null
          palestrante?: string | null
          materiais_url?: string | null
          ordem?: number | null
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      comunicados: {
        Row: {
          id: string
          assunto: string
          mensagem: string
          enviado_por: string | null
          destinatarios: string[]
          enviado_em: string | null
          status: 'enviado' | 'falha' | 'parcial'
        }
        Insert: {
          id?: string
          assunto: string
          mensagem: string
          enviado_por?: string | null
          destinatarios: string[]
          enviado_em?: string | null
          status?: 'enviado' | 'falha' | 'parcial'
        }
        Update: {
          id?: string
          assunto?: string
          mensagem?: string
          enviado_por?: string | null
          destinatarios?: string[]
          enviado_em?: string | null
          status?: 'enviado' | 'falha' | 'parcial'
        }
        Relationships: []
      }
      // MAIL-02: log dos envios em lotes (só leitura pelo painel; grava a função send-email)
      envios_email: {
        Row: {
          id: string
          enviado_por: string | null
          modelo: string
          assunto: string
          conteudo_hash: string
          destinatarios: { e: string; n?: string }[]
          total: number
          processados: number
          enviados: number
          falhas: { e: string; m: string }[]
          status: 'em_andamento' | 'concluido' | 'parcial' | 'falha' | 'interrompido'
          criado_em: string
          atualizado_em: string
        }
        Insert: never
        Update: never
        Relationships: []
      }
      contatos: {
        Row: {
          id: string
          nome: string
          email: string
          assunto: string
          mensagem: string
          status: string | null
          lido: boolean | null
          resposta: string | null
          respondido_por: string | null
          respondido_em: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          nome: string
          email: string
          assunto: string
          mensagem: string
          status?: string | null
          lido?: boolean | null
          resposta?: string | null
          respondido_por?: string | null
          respondido_em?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          nome?: string
          email?: string
          assunto?: string
          mensagem?: string
          status?: string | null
          lido?: boolean | null
          resposta?: string | null
          respondido_por?: string | null
          respondido_em?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      forum_comentarios: {
        Row: {
          id: string
          post_id: string
          conteudo: string
          autor_id: string
          autor_nome: string
          autor_avatar: string | null
          parent_id: string | null
          total_curtidas: number
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          post_id: string
          conteudo: string
          autor_id: string
          autor_nome: string
          autor_avatar?: string | null
          parent_id?: string | null
          total_curtidas?: number
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          post_id?: string
          conteudo?: string
          autor_id?: string
          autor_nome?: string
          autor_avatar?: string | null
          parent_id?: string | null
          total_curtidas?: number
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      forum_curtidas: {
        Row: {
          id: string
          post_id: string | null
          comentario_id: string | null
          usuario_id: string
          created_at: string
        }
        Insert: {
          id?: string
          post_id?: string | null
          comentario_id?: string | null
          usuario_id: string
          created_at?: string
        }
        Update: {
          id?: string
          post_id?: string | null
          comentario_id?: string | null
          usuario_id?: string
          created_at?: string
        }
        Relationships: []
      }
      forum_posts: {
        Row: {
          id: string
          titulo: string
          conteudo: string
          tipo: string
          link_url: string | null
          link_titulo: string | null
          link_descricao: string | null
          autor_id: string
          autor_nome: string
          autor_avatar: string | null
          total_comentarios: number
          total_curtidas: number
          eixo_id: string | null
          tags: string[] | null
          fixado: boolean
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          titulo: string
          conteudo: string
          tipo?: string
          link_url?: string | null
          link_titulo?: string | null
          link_descricao?: string | null
          autor_id: string
          autor_nome: string
          autor_avatar?: string | null
          total_comentarios?: number
          total_curtidas?: number
          eixo_id?: string | null
          tags?: string[] | null
          fixado?: boolean
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          titulo?: string
          conteudo?: string
          tipo?: string
          link_url?: string | null
          link_titulo?: string | null
          link_descricao?: string | null
          autor_id?: string
          autor_nome?: string
          autor_avatar?: string | null
          total_comentarios?: number
          total_curtidas?: number
          eixo_id?: string | null
          tags?: string[] | null
          fixado?: boolean
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      membros_interesses: {
        Row: {
          id: string
          user_id: string
          area_id: string
          created_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          area_id: string
          created_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          area_id?: string
          created_at?: string | null
        }
        Relationships: []
      }
      processo_seletivo_aprovados: {
        Row: {
          id: string
          processo_id: string | null
          nome: string
          instituicao: string | null
          ordem: number | null
          created_at: string | null
        }
        Insert: {
          id?: string
          processo_id?: string | null
          nome: string
          instituicao?: string | null
          ordem?: number | null
          created_at?: string | null
        }
        Update: {
          id?: string
          processo_id?: string | null
          nome?: string
          instituicao?: string | null
          ordem?: number | null
          created_at?: string | null
        }
        Relationships: []
      }
      processo_seletivo_compromissos: {
        Row: {
          id: string
          processo_id: string | null
          descricao: string
          ordem: number | null
          created_at: string | null
        }
        Insert: {
          id?: string
          processo_id?: string | null
          descricao: string
          ordem?: number | null
          created_at?: string | null
        }
        Update: {
          id?: string
          processo_id?: string | null
          descricao?: string
          ordem?: number | null
          created_at?: string | null
        }
        Relationships: []
      }
      processo_seletivo_cronograma: {
        Row: {
          id: string
          processo_id: string | null
          etapa: string
          data_inicio: string | null
          data_fim: string | null
          descricao: string | null
          ordem: number | null
          created_at: string | null
        }
        Insert: {
          id?: string
          processo_id?: string | null
          etapa: string
          data_inicio?: string | null
          data_fim?: string | null
          descricao?: string | null
          ordem?: number | null
          created_at?: string | null
        }
        Update: {
          id?: string
          processo_id?: string | null
          etapa?: string
          data_inicio?: string | null
          data_fim?: string | null
          descricao?: string | null
          ordem?: number | null
          created_at?: string | null
        }
        Relationships: []
      }
      processo_seletivo_faqs: {
        Row: {
          id: string
          processo_id: string | null
          pergunta: string
          resposta: string
          ordem: number | null
          created_at: string | null
        }
        Insert: {
          id?: string
          processo_id?: string | null
          pergunta: string
          resposta: string
          ordem?: number | null
          created_at?: string | null
        }
        Update: {
          id?: string
          processo_id?: string | null
          pergunta?: string
          resposta?: string
          ordem?: number | null
          created_at?: string | null
        }
        Relationships: []
      }
      processo_seletivo_infos: {
        Row: {
          id: string
          processo_id: string | null
          texto: string
          ordem: number | null
          created_at: string | null
        }
        Insert: {
          id?: string
          processo_id?: string | null
          texto: string
          ordem?: number | null
          created_at?: string | null
        }
        Update: {
          id?: string
          processo_id?: string | null
          texto?: string
          ordem?: number | null
          created_at?: string | null
        }
        Relationships: []
      }
      processo_seletivo_requisitos: {
        Row: {
          id: string
          processo_id: string | null
          titulo: string
          descricao: string | null
          ordem: number | null
          created_at: string | null
        }
        Insert: {
          id?: string
          processo_id?: string | null
          titulo: string
          descricao?: string | null
          ordem?: number | null
          created_at?: string | null
        }
        Update: {
          id?: string
          processo_id?: string | null
          titulo?: string
          descricao?: string | null
          ordem?: number | null
          created_at?: string | null
        }
        Relationships: []
      }
      processo_seletivo_resultados_anteriores: {
        Row: {
          id: string
          processo_id: string | null
          titulo: string
          url: string | null
          ordem: number | null
          created_at: string | null
        }
        Insert: {
          id?: string
          processo_id?: string | null
          titulo: string
          url?: string | null
          ordem?: number | null
          created_at?: string | null
        }
        Update: {
          id?: string
          processo_id?: string | null
          titulo?: string
          url?: string | null
          ordem?: number | null
          created_at?: string | null
        }
        Relationships: []
      }
      processos_seletivos: {
        Row: {
          id: string
          titulo: string
          periodo: string
          descricao: string | null
          edital_url: string | null
          edital_descricao: string | null
          inscricao_url: string | null
          inscricao_inicio: string | null
          inscricao_fim: string | null
          vagas: number | null
          ativo: boolean | null
          exibir_site: boolean | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          titulo: string
          periodo: string
          descricao?: string | null
          edital_url?: string | null
          edital_descricao?: string | null
          inscricao_url?: string | null
          inscricao_inicio?: string | null
          inscricao_fim?: string | null
          vagas?: number | null
          ativo?: boolean | null
          exibir_site?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          titulo?: string
          periodo?: string
          descricao?: string | null
          edital_url?: string | null
          edital_descricao?: string | null
          inscricao_url?: string | null
          inscricao_inicio?: string | null
          inscricao_fim?: string | null
          vagas?: number | null
          ativo?: boolean | null
          exibir_site?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      materiais: {
        Row: {
          id: string
          titulo: string
          descricao: string | null
          thumbnail_url: string | null
          duracao: number | null
          data_material: string
          eixo_id: string | null
          /** HIST-03: nulo = conteúdo geral (todas as turmas). Ausente enquanto a migration 20261225000000 não for aplicada */
          turma_id?: string | null
          criador_material: string | null
          materiais_url: string | null
          ordem: number | null
          ativo: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          titulo: string
          descricao?: string | null
          thumbnail_url?: string | null
          duracao?: number | null
          data_material: string
          eixo_id?: string | null
          turma_id?: string | null
          criador_material?: string | null
          materiais_url?: string | null
          ordem?: number | null
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          titulo?: string
          descricao?: string | null
          thumbnail_url?: string | null
          duracao?: number | null
          data_material?: string
          eixo_id?: string | null
          turma_id?: string | null
          criador_material?: string | null
          materiais_url?: string | null
          ordem?: number | null
          ativo?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      equipes: {
        Row: {
          id: string
          nome: string
          descricao: string | null
          diretor_id: string | null
          diretor_nome: string | null
          cor: string | null
          icone: string | null
          ordem: number | null
          ativo: boolean | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          nome: string
          descricao?: string | null
          diretor_id?: string | null
          diretor_nome?: string | null
          cor?: string | null
          icone?: string | null
          ordem?: number | null
          ativo?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          nome?: string
          descricao?: string | null
          diretor_id?: string | null
          diretor_nome?: string | null
          cor?: string | null
          icone?: string | null
          ordem?: number | null
          ativo?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      funcoes_equipe: {
        Row: {
          id: string
          equipe_id: string | null
          nome: string
          descricao: string | null
          ordem: number | null
          created_at: string | null
        }
        Insert: {
          id?: string
          equipe_id?: string | null
          nome: string
          descricao?: string | null
          ordem?: number | null
          created_at?: string | null
        }
        Update: {
          id?: string
          equipe_id?: string | null
          nome?: string
          descricao?: string | null
          ordem?: number | null
          created_at?: string | null
        }
        Relationships: []
      }
      membros_equipe: {
        Row: {
          id: string
          user_id: string | null
          equipe_id: string | null
          funcao_id: string | null
          nivel: 'iniciante' | 'ativo' | 'lider' | 'coordenador'
          data_entrada: string | null
          ativo: boolean | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          user_id?: string | null
          equipe_id?: string | null
          funcao_id?: string | null
          nivel?: 'iniciante' | 'ativo' | 'lider' | 'coordenador'
          data_entrada?: string | null
          ativo?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string | null
          equipe_id?: string | null
          funcao_id?: string | null
          nivel?: 'iniciante' | 'ativo' | 'lider' | 'coordenador'
          data_entrada?: string | null
          ativo?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          { foreignKeyName: 'membros_equipe_user_id_fkey', columns: ['user_id'], isOneToOne: false, referencedRelation: 'profiles', referencedColumns: ['id'] },
          { foreignKeyName: 'membros_equipe_funcao_id_fkey', columns: ['funcao_id'], isOneToOne: false, referencedRelation: 'funcoes_equipe', referencedColumns: ['id'] },
          { foreignKeyName: 'membros_equipe_equipe_id_fkey', columns: ['equipe_id'], isOneToOne: false, referencedRelation: 'equipes', referencedColumns: ['id'] }
        ]
      }
      tarefas_ecossistema: {
        Row: {
          id: string
          titulo: string
          descricao: string | null
          equipe_id: string | null
          atribuido_para: string | null
          criado_por: string | null
          status: 'pendente' | 'em_andamento' | 'em_revisao' | 'concluida' | 'cancelada'
          prioridade: 'baixa' | 'media' | 'alta' | 'urgente'
          prazo: string | null
          tags: string[] | null
          ordem: number | null
          created_at: string | null
          updated_at: string | null
          concluida_em: string | null
        }
        Insert: {
          id?: string
          titulo: string
          descricao?: string | null
          equipe_id?: string | null
          atribuido_para?: string | null
          criado_por?: string | null
          status?: 'pendente' | 'em_andamento' | 'em_revisao' | 'concluida' | 'cancelada'
          prioridade?: 'baixa' | 'media' | 'alta' | 'urgente'
          prazo?: string | null
          tags?: string[] | null
          ordem?: number | null
          created_at?: string | null
          updated_at?: string | null
          concluida_em?: string | null
        }
        Update: {
          id?: string
          titulo?: string
          descricao?: string | null
          equipe_id?: string | null
          atribuido_para?: string | null
          criado_por?: string | null
          status?: 'pendente' | 'em_andamento' | 'em_revisao' | 'concluida' | 'cancelada'
          prioridade?: 'baixa' | 'media' | 'alta' | 'urgente'
          prazo?: string | null
          tags?: string[] | null
          ordem?: number | null
          created_at?: string | null
          updated_at?: string | null
          concluida_em?: string | null
        }
        Relationships: [
          { foreignKeyName: 'tarefas_ecossistema_atribuido_para_fkey', columns: ['atribuido_para'], isOneToOne: false, referencedRelation: 'profiles', referencedColumns: ['id'] },
          { foreignKeyName: 'tarefas_ecossistema_criado_por_fkey', columns: ['criado_por'], isOneToOne: false, referencedRelation: 'profiles', referencedColumns: ['id'] },
          { foreignKeyName: 'tarefas_ecossistema_equipe_id_fkey', columns: ['equipe_id'], isOneToOne: false, referencedRelation: 'equipes', referencedColumns: ['id'] }
        ]
      }
      entregas: {
        Row: {
          id: string
          tarefa_id: string | null
          membro_id: string | null
          descricao: string | null
          arquivo_url: string | null
          observacoes: string | null
          avaliacao: 'pendente' | 'aprovada' | 'revisao_necessaria' | 'rejeitada' | null
          avaliado_por: string | null
          avaliado_em: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          tarefa_id?: string | null
          membro_id?: string | null
          descricao?: string | null
          arquivo_url?: string | null
          observacoes?: string | null
          avaliacao?: 'pendente' | 'aprovada' | 'revisao_necessaria' | 'rejeitada' | null
          avaliado_por?: string | null
          avaliado_em?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          tarefa_id?: string | null
          membro_id?: string | null
          descricao?: string | null
          arquivo_url?: string | null
          observacoes?: string | null
          avaliacao?: 'pendente' | 'aprovada' | 'revisao_necessaria' | 'rejeitada' | null
          avaliado_por?: string | null
          avaliado_em?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          { foreignKeyName: 'entregas_membro_id_fkey', columns: ['membro_id'], isOneToOne: false, referencedRelation: 'profiles', referencedColumns: ['id'] },
          { foreignKeyName: 'entregas_avaliado_por_fkey', columns: ['avaliado_por'], isOneToOne: false, referencedRelation: 'profiles', referencedColumns: ['id'] },
          { foreignKeyName: 'entregas_tarefa_id_fkey', columns: ['tarefa_id'], isOneToOne: false, referencedRelation: 'tarefas_ecossistema', referencedColumns: ['id'] }
        ]
      }
      chat_mensagens: {
        Row: {
          id: string
          equipe_id: string | null
          autor_id: string | null
          autor_nome: string
          autor_avatar: string | null
          mensagem: string
          anexo_url: string | null
          anexo_nome: string | null
          respondendo_id: string | null
          editada: boolean | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          equipe_id?: string | null
          autor_id?: string | null
          autor_nome: string
          autor_avatar?: string | null
          mensagem: string
          anexo_url?: string | null
          anexo_nome?: string | null
          respondendo_id?: string | null
          editada?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          equipe_id?: string | null
          autor_id?: string | null
          autor_nome?: string
          autor_avatar?: string | null
          mensagem?: string
          anexo_url?: string | null
          anexo_nome?: string | null
          respondendo_id?: string | null
          editada?: boolean | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      comunicados_ecossistema: {
        Row: {
          id: string
          titulo: string
          mensagem: string
          tipo: 'informacao' | 'alerta' | 'urgente' | 'celebracao'
          enviado_por: string | null
          enviado_por_nome: string | null
          equipe_id: string | null
          destinatarios: string[] | null
          todos_membros: boolean | null
          lido_por: string[] | null
          created_at: string | null
        }
        Insert: {
          id?: string
          titulo: string
          mensagem: string
          tipo?: 'informacao' | 'alerta' | 'urgente' | 'celebracao'
          enviado_por?: string | null
          enviado_por_nome?: string | null
          equipe_id?: string | null
          destinatarios?: string[] | null
          todos_membros?: boolean | null
          lido_por?: string[] | null
          created_at?: string | null
        }
        Update: {
          id?: string
          titulo?: string
          mensagem?: string
          tipo?: 'informacao' | 'alerta' | 'urgente' | 'celebracao'
          enviado_por?: string | null
          enviado_por_nome?: string | null
          equipe_id?: string | null
          destinatarios?: string[] | null
          todos_membros?: boolean | null
          lido_por?: string[] | null
          created_at?: string | null
        }
        Relationships: []
      }
      metricas_membros: {
        Row: {
          id: string
          membro_id: string | null
          equipe_id: string | null
          mes_referencia: string
          tarefas_concluidas: number | null
          tarefas_atrasadas: number | null
          qualidade_media: number | null
          participacao_chat: number | null
          pontuacao_total: number | null
          observacoes: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          membro_id?: string | null
          equipe_id?: string | null
          mes_referencia: string
          tarefas_concluidas?: number | null
          tarefas_atrasadas?: number | null
          qualidade_media?: number | null
          participacao_chat?: number | null
          pontuacao_total?: number | null
          observacoes?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          membro_id?: string | null
          equipe_id?: string | null
          mes_referencia?: string
          tarefas_concluidas?: number | null
          tarefas_atrasadas?: number | null
          qualidade_media?: number | null
          participacao_chat?: number | null
          pontuacao_total?: number | null
          observacoes?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      // Sistema novo (PERM-02 / TAR-02): ver supabase/SISTEMA_NOVO_BANCO.md
      areas: {
        Row: {
          id: AreaId
          nome: string
          ordem: number
        }
        // somente leitura: grave pelas funções em Functions
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      // PRES-01 (migration 20261222000001): presença das aulas e oficinas. Só chaves e carimbo, sem dados pessoais.
      // Marcar e desmarcar: Administrativo, Acadêmico, presidente e admin. Ver: qualquer cargo.
      presencas: {
        Row: {
          aprovado_id: string
          calendario_id: string
          marcado_por: string | null
          marcado_em: string
        }
        // quem e quando são carimbados pelo banco; o cliente manda só as duas chaves
        Insert: {
          aprovado_id: string
          calendario_id: string
        }
        Update: Record<string, never>
        Relationships: []
      }
      presenca_termos: {
        Row: {
          aprovado_id: string
          assinado: boolean
          /** link opcional do documento (só http/https, até 500 caracteres) */
          link_termo: string | null
          marcado_por: string | null
          marcado_em: string
          /** DOC-01a: só se muda pela função termo_registrar */
          estado: 'pendente' | 'entregue' | 'dispensado'
          entregue_em: string | null
          dispensa_motivo: string | null
        }
        Insert: {
          aprovado_id: string
          assinado?: boolean
          link_termo?: string | null
        }
        Update: {
          assinado?: boolean
          link_termo?: string | null
        }
        Relationships: []
      }
      // PERM-05: diretor e colaborador de marketing, academico e administrativo editam o conteúdo da sua
      // área (eventos, calendario, membros etc.) pelas regras "Área edita ...". Sem colunas novas.
      pessoas_cargos: {
        Row: {
          id: string
          pessoa_id: string
          cargo: 'admin' | 'presidente' | 'diretor' | 'colaborador'
          area_id: AreaId | null
          created_at: string
        }
        Insert: {
          id?: string
          pessoa_id: string
          cargo: 'admin' | 'presidente' | 'diretor' | 'colaborador'
          area_id?: AreaId | null
          created_at?: string
        }
        Update: {
          id?: string
          pessoa_id?: string
          cargo?: 'admin' | 'presidente' | 'diretor' | 'colaborador'
          area_id?: AreaId | null
          created_at?: string
        }
        Relationships: []
      }
      // HIST-03/04: turmas, vínculo conta-turma, acessos extras e interruptor (migration 20261225000000)
      turmas: {
        Row: {
          id: string
          codigo: string
          titulo: string
          inicio: string
          fim: string
          situacao: 'planejada' | 'em_andamento' | 'encerrada'
          processo_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          codigo: string
          titulo: string
          inicio: string
          fim: string
          situacao?: 'planejada' | 'em_andamento' | 'encerrada'
          processo_id?: string | null
        }
        Update: {
          codigo?: string
          titulo?: string
          inicio?: string
          fim?: string
          situacao?: 'planejada' | 'em_andamento' | 'encerrada'
          processo_id?: string | null
        }
        Relationships: []
      }
      turma_membros: {
        Row: {
          id: string
          turma_id: string
          pessoa_id: string
          aprovado_id: string | null
          situacao: 'ativo' | 'desligado'
          observacao: string | null
          vinculado_por: string | null
          vinculado_em: string
        }
        Insert: {
          id?: string
          turma_id: string
          pessoa_id: string
          aprovado_id?: string | null
          situacao?: 'ativo' | 'desligado'
          observacao?: string | null
        }
        Update: {
          aprovado_id?: string | null
          situacao?: 'ativo' | 'desligado'
          observacao?: string | null
        }
        Relationships: []
      }
      acessos_extras: {
        Row: {
          id: string
          pessoa_id: string
          turma_id: string | null
          aula_id: string | null
          material_id: string | null
          motivo: string
          concedido_por: string | null
          concedido_em: string
          expira_em: string | null
          revogado_em: string | null
          revogado_por: string | null
        }
        Insert: {
          id?: string
          pessoa_id: string
          turma_id?: string | null
          aula_id?: string | null
          material_id?: string | null
          motivo: string
          expira_em?: string | null
        }
        Update: {
          expira_em?: string | null
          revogado_em?: string | null
        }
        Relationships: []
      }
      acesso_config: {
        Row: {
          id: boolean
          filtro_ativo: boolean
          atualizado_por: string | null
          atualizado_em: string
        }
        Insert: Record<string, never>
        Update: { filtro_ativo?: boolean }
        Relationships: []
      }
      reunioes_internas: {
        Row: {
          id: string
          data: string
          titulo: string
          participantes: string
          pauta: string
          ata: string
          transcricao: string
          /** Texto antigo (antes da REU-02): só é mostrado se tiver conteúdo. */
          encaminhamentos: string
          encaminhamentos_lista: EncaminhamentoReuniao[]
          participantes_ids: string[]
          anexos: { titulo: string; url: string }[]
          restrita: boolean
          arquivada_em: string | null
          criado_por: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          data: string
          titulo: string
          participantes?: string
          pauta?: string
          ata?: string
          transcricao?: string
          encaminhamentos?: string
          encaminhamentos_lista?: EncaminhamentoReuniao[]
          participantes_ids?: string[]
          anexos?: { titulo: string; url: string }[]
          restrita?: boolean
          arquivada_em?: string | null
        }
        Update: {
          data?: string
          titulo?: string
          participantes?: string
          pauta?: string
          ata?: string
          transcricao?: string
          encaminhamentos?: string
          encaminhamentos_lista?: EncaminhamentoReuniao[]
          participantes_ids?: string[]
          anexos?: { titulo: string; url: string }[]
          restrita?: boolean
          arquivada_em?: string | null
        }
        Relationships: []
      }
      quadro_tarefas: {
        Row: {
          id: string
          titulo: string
          descricao: string
          prazo: string | null
          prioridade: PrioridadeTarefa
          status: StatusTarefa
          area_id: AreaId | null // vazia = tarefa da presidência
          responsavel_id: string | null
          criador_id: string | null
          criada_para: 'pessoa' | 'area' | 'grupo'
          lote_id: string
          motivo_recusa: string | null
          comentario_revisao: string | null
          concluida_em: string | null
          arquivada_em: string | null
          arquivada_por: string | null
          repassada_por: string | null // TAR-04: quem fez o último repasse
          repassada_em: string | null
          created_at: string
          updated_at: string
        }
        // somente leitura: grave pelas funções em Functions
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      quadro_tarefas_historico: {
        Row: {
          id: number
          tarefa_id: string
          autor_id: string | null
          acao: string
          status_anterior: StatusTarefa | null
          status_novo: StatusTarefa
          responsavel_id: string | null
          comentario: string | null
          detalhes: Json | null
          created_at: string
        }
        // somente leitura: grave pelas funções em Functions
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      // AUTO-02: assinaturas, fundos e registro dos certificados (arquivos no bucket privado "certificados")
      certificado_assinaturas: {
        Row: {
          id: string
          nome: string
          cargo: string
          arquivo: string
          padrao: boolean
          ordem: number
          criado_por: string | null
          criado_em: string
        }
        Insert: { nome: string; cargo: string; arquivo: string; padrao?: boolean; ordem?: number }
        Update: { nome?: string; cargo?: string; padrao?: boolean; ordem?: number }
        Relationships: []
      }
      certificado_fundos: {
        Row: { id: string; nome: string; arquivo: string; criado_por: string | null; criado_em: string }
        Insert: { nome: string; arquivo: string }
        Update: { nome?: string }
        Relationships: []
      }
      certificados: {
        Row: {
          id: string
          codigo: string
          aprovado_id: string | null
          calendario_id: string | null
          nome: string
          atividade: string
          data_atividade: string
          horas: number
          texto: string
          assinaturas: string | null
          emitido_por: string | null
          emitido_em: string
        }
        // somente leitura: emita por emitir_certificados
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: []
      }
      // MAIL-03: preenchimentos salvos dos modelos de e-mail (só admin e presidente)
      modelos_email_predefinicoes: {
        Row: {
          id: string
          modelo: string
          nome: string
          campos: Record<string, string>
          assunto: string | null
          criado_por: string | null
          criado_em: string
          atualizado_em: string
          ultimo_uso_em: string
        }
        Insert: {
          id?: string
          modelo: string
          nome: string
          campos?: Record<string, string>
          assunto?: string | null
          criado_por?: string | null
          ultimo_uso_em?: string
        }
        Update: {
          nome?: string
          campos?: Record<string, string>
          assunto?: string | null
          ultimo_uso_em?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      // HIST-03: sugestões de vínculo por nome (só quem gerencia as turmas)
      sugerir_vinculos: {
        Args: { p_turma: string }
        Returns: {
          pessoa_id: string
          pessoa_nome: string
          pessoa_usuario: string
          aprovado_id: string
          aprovado_nome: string
          semelhanca: number
        }[]
      }
      // HIST-03: põe a turma em todo conteúdo sem turma, num período de datas; devolve quantos mudaram
      classificar_conteudo: {
        Args: { p_tipo: 'aula' | 'material'; p_turma: string; p_de: string; p_ate: string }
        Returns: number
      }
      // REU-02: id e nome de quem tem cadastro, só para quem tem cargo
      pessoas_para_reunioes: {
        Args: Record<string, never>
        Returns: { id: string; nome: string }[]
      }
      // PRES-01: leitura da turma (só nomes), para quem pode ver a presença
      presenca_turmas: {
        Args: Record<string, never>
        Returns: { id: string; titulo: string; periodo: string; total: number }[]
      }
      presenca_alunos: {
        Args: { p_processo: string }
        Returns: { aprovado_id: string; nome: string; ordem: number | null; termo_assinado: boolean; link_termo: string | null; termo_dispensado: boolean }[]
      }
      // DOC-01a: checklist de termos (só Administrativo, presidente e admin)
      termos_lista: {
        Args: Record<string, never>
        Returns: {
          aprovado_id: string
          processo_id: string
          turma_codigo: string | null
          turma_titulo: string
          periodo: string
          nome: string
          estado: 'pendente' | 'entregue' | 'dispensado'
          link_termo: string | null
          entregue_em: string | null
          dispensa_motivo: string | null
          atualizado_por: string | null
          atualizado_em: string | null
        }[]
      }
      termo_registrar: {
        Args: { p_aprovado: string; p_estado: 'pendente' | 'entregue' | 'dispensado'; p_link?: string | null; p_motivo?: string | null }
        Returns: undefined
      }
      criar_tarefas: {
        Args: {
          p_titulo: string
          p_destino: 'pessoa' | 'area' | 'time' | 'todos' | 'diretores' | 'presidente'
          p_area?: AreaId | null
          p_pessoa?: string | null
          p_descricao?: string
          p_prazo?: string | null
          p_prioridade?: PrioridadeTarefa
          p_pedir_aprovacao?: boolean
        }
        Returns: Database['public']['Tables']['quadro_tarefas']['Row'][]
      }
      mover_tarefa: {
        Args: {
          p_tarefa: string
          p_acao: AcaoTarefa
          p_responsavel?: string | null
          p_texto?: string | null
        }
        Returns: Database['public']['Tables']['quadro_tarefas']['Row']
      }
      editar_tarefa: {
        Args: {
          p_tarefa: string
          p_titulo: string
          p_descricao: string
          p_prazo: string | null
          p_prioridade: PrioridadeTarefa
          p_responsavel?: string | null
        }
        Returns: Database['public']['Tables']['quadro_tarefas']['Row']
      }
      // TAR-04: direção da área, presidência e admin passam a tarefa para outra pessoa da área
      repassar_tarefa: {
        Args: { p_tarefa: string; p_responsavel: string; p_comentario?: string | null }
        Returns: Database['public']['Tables']['quadro_tarefas']['Row']
      }
      // TAR-07: "posso avisar o responsável por e-mail?" (o envio em si é da função Edge send-email)
      pode_avisar_tarefa: {
        Args: { p_tarefa: string }
        Returns: {
          pode: boolean
          codigo?: 'sem_permissao' | 'nao_encontrada' | 'estado' | 'sem_email' | 'limite'
          motivo?: string
          espera_min?: number
        }
      }
      arquivar_tarefa: {
        Args: { p_tarefa: string }
        Returns: Database['public']['Tables']['quadro_tarefas']['Row']
      }
      restaurar_tarefa: {
        Args: { p_tarefa: string }
        Returns: Database['public']['Tables']['quadro_tarefas']['Row']
      }
      excluir_tarefa: {
        Args: { p_tarefa: string }
        Returns: undefined
      }
      // AUTO-02: registra os certificados (nome, atividade e data vêm do banco) e devolve as linhas com o código
      emitir_certificados: {
        Args: { p_calendario: string; p_aprovados: string[]; p_horas: number; p_texto: string; p_assinaturas?: string[]; p_reemitir?: boolean }
        Returns: Database['public']['Tables']['certificados']['Row'][]
      }
      // AUTO-02 (opcional): verificação pública pelo código
      verificar_certificado: {
        Args: { p_codigo: string }
        Returns: { nome: string; atividade: string; data_atividade: string; horas: number }[]
      }
      // HIST-02: pastas (turmas) que a pessoa pode abrir e se ela vê as pessoas de cada uma
      historico_turmas: {
        Args: Record<string, never>
        Returns: { turma_id: string; ve_pessoas: boolean }[]
      }
      // HIST-02: ids dos membros (por turma) e da diretoria (turma nula) que a pessoa pode ver
      historico_pessoas: {
        Args: Record<string, never>
        Returns: { turma_id: string | null; pessoa_id: string; papel: 'membro' | 'diretoria' }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
  }
}

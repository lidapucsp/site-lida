// MAIL-02: modelos de e-mail do LIDA (HTML compatível com clientes de e-mail + versão em texto puro).
// Módulo puro (sem Deno, sem rede): é usado pela Edge Function send-email e também pela tela do painel
// (a prévia que a pessoa vê é gerada pelo mesmo código que gera o e-mail real).
// Regra de ouro: TODO valor vindo de formulário passa por escapeHtml (ou por validarUrl) antes de entrar no HTML.
import { escapeHtml, umaLinha } from './html.ts'

// MAIL-03: 'imagem' = endereço https de uma imagem (foto); 'lista' = itens de uma linha cada, guardados separados por \n
export type TipoCampo = 'texto' | 'longo' | 'url' | 'opcoes' | 'imagem' | 'lista'

export interface CampoDef {
  chave: string
  rotulo: string
  tipo: TipoCampo
  obrigatorio?: boolean
  opcoes?: string[]
  dica?: string
  /** texto/longo: máximo de caracteres (padrão LIMITE_TEXTO/LIMITE_LONGO); lista: máximo de itens (padrão 10) */
  max?: number
  /** Título do bloco no formulário (campos seguidos com o mesmo grupo aparecem juntos) */
  grupo?: string
}

export type Campos = Record<string, string>
type Trecho = string | { negrito: string }
type Paragrafo = Trecho[]

export interface Conteudo {
  preheader: string
  titulo: string
  abertura: Paragrafo[]
  info: { rotulo: string; valor: string; url?: string }[]
  botao?: { texto: string; url: string }
  destaque?: string
  lista?: { titulo: string; itens: { texto: string; url?: string }[] }
  /** MAIL-03: quem fala (foto, nome, mini-bio, LinkedIn) */
  perfil?: { nome: string; foto?: string; bio?: string; url?: string }
  /** MAIL-03: link discreto abaixo do botão (ex.: materiais de apoio) */
  linkExtra?: { texto: string; url: string }
  depois: Paragrafo[]
  fecho: 'assinatura' | 'ate-ja'
}

export interface ModeloDef {
  id: string
  nome: string
  descricao: string
  campos: CampoDef[]
  assunto: (c: Campos) => string
  montar: (c: Campos, ctx: ContextoEmail) => Conteudo
}

export interface ContextoEmail {
  /** Primeiro nome de quem recebe (vazio = "Olá!") */
  nome?: string
  urlSite: string
  emailContato: string
  /** Opcional: LinkedIn do LIDA para o rodapé */
  urlLinkedinLida?: string
}

export const URL_SITE_PADRAO = 'https://site-lida.vercel.app'
export const LOGO_ARQUIVO = 'LIDA-logo-branco.PNG'
export const LIMITE_TEXTO = 200
export const LIMITE_LONGO = 2000
export const LIMITE_ASSUNTO = 150
export const LIMITE_BIO = 500
export const LIMITE_ITENS_LISTA = 10

const CAMPOS_ASSINATURA: CampoDef[] = [
  { chave: 'assinatura', rotulo: 'Quem assina (seu nome)', tipo: 'texto', obrigatorio: true },
  { chave: 'cargo_remetente', rotulo: 'Cargo de quem assina', tipo: 'texto', dica: 'Ex.: Coordenação' },
]

const FORMATOS = ['Online', 'Presencial', 'Híbrido']

const b = (t: string): Trecho => ({ negrito: t })
const v = (c: Campos, k: string) => c[k] ?? ''

/** Itens de um campo 'lista' (uma linha por item, sem linhas vazias). */
export function itensLista(txt: string): string[] {
  return txt.split('\n').map((l) => l.trim()).filter(Boolean)
}

function linhasLeituras(txt: string): { texto: string; url?: string }[] {
  return txt.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const i = l.lastIndexOf('|')
    if (i > 0) return { texto: l.slice(0, i).trim(), url: l.slice(i + 1).trim() }
    return { texto: l }
  })
}

export const MODELOS: ModeloDef[] = [
  {
    id: 'aula',
    nome: 'Aula da semana',
    descricao: 'Aviso semanal da aula, de 3 a 5 dias antes.',
    campos: [
      { chave: 'data_aula', rotulo: 'Data da aula', tipo: 'texto', obrigatorio: true, dica: 'Ex.: terça, 14/01' },
      { chave: 'horario_aula', rotulo: 'Horário', tipo: 'texto', obrigatorio: true, dica: 'Ex.: 19h' },
      { chave: 'tema_aula', rotulo: 'Tema', tipo: 'texto', obrigatorio: true },
      { chave: 'palestrante', rotulo: 'Nome do professor ou palestrante', tipo: 'texto', obrigatorio: true, grupo: 'Quem dá a aula' },
      { chave: 'foto_palestrante', rotulo: 'Foto (opcional)', tipo: 'imagem', dica: 'Envie uma foto ou cole o endereço (https://) de uma imagem' },
      { chave: 'bio_palestrante', rotulo: 'Mini-bio (opcional)', tipo: 'longo', max: LIMITE_BIO, dica: 'Duas ou três frases sobre quem é a pessoa' },
      { chave: 'linkedin_palestrante', rotulo: 'LinkedIn do palestrante (opcional)', tipo: 'url' },
      { chave: 'formato', rotulo: 'Formato', tipo: 'opcoes', opcoes: FORMATOS, obrigatorio: true, grupo: 'Onde será' },
      { chave: 'local_ou_plataforma', rotulo: 'Local ou plataforma', tipo: 'texto', obrigatorio: true, dica: 'Ex.: Google Meet, ou sala e prédio' },
      { chave: 'link_aula', rotulo: 'Link do Meet (botão "Entrar na aula")', tipo: 'url', obrigatorio: true },
      { chave: 'destaques', rotulo: 'Destaques da aula (opcional)', tipo: 'lista', max: 8, grupo: 'Conteúdo', dica: 'Um ponto por linha. Ex.: O que a lei diz sobre dados pessoais' },
      { chave: 'link_materiais', rotulo: 'Link de materiais (opcional)', tipo: 'url', dica: 'Leitura prévia, pasta com arquivos etc.' },
      ...CAMPOS_ASSINATURA,
    ],
    assunto: (c) => `LIDA · Aula ${v(c, 'data_aula')}: ${v(c, 'tema_aula')}`,
    montar: (c) => ({
      preheader: `${v(c, 'data_aula')}, ${v(c, 'horario_aula')} — ${v(c, 'tema_aula')} com ${v(c, 'palestrante')}.`,
      titulo: v(c, 'tema_aula'),
      abertura: [[`Nesta semana, o LIDA recebe `, b(v(c, 'palestrante')), ` para conversar sobre `, b(v(c, 'tema_aula')), `. A participação é aberta a todos os membros — esperamos você!`]],
      info: [
        { rotulo: 'Data', valor: v(c, 'data_aula') },
        { rotulo: 'Horário', valor: v(c, 'horario_aula') },
        { rotulo: 'Formato', valor: `${v(c, 'formato')} — ${v(c, 'local_ou_plataforma')}` },
        // com foto ou bio, o palestrante ganha o cartão próprio (perfil); sem eles, fica a linha de sempre
        ...(v(c, 'foto_palestrante') || v(c, 'bio_palestrante') ? [] : [{ rotulo: 'Palestrante', valor: v(c, 'palestrante'), url: v(c, 'linkedin_palestrante') || undefined }]),
      ],
      perfil: v(c, 'foto_palestrante') || v(c, 'bio_palestrante')
        ? { nome: v(c, 'palestrante'), foto: v(c, 'foto_palestrante') || undefined, bio: v(c, 'bio_palestrante') || undefined, url: v(c, 'linkedin_palestrante') || undefined }
        : undefined,
      lista: v(c, 'destaques') ? { titulo: 'Nesta aula', itens: itensLista(v(c, 'destaques')).map((texto) => ({ texto })) } : undefined,
      botao: { texto: 'Entrar na aula', url: v(c, 'link_aula') },
      linkExtra: v(c, 'link_materiais') ? { texto: 'Materiais de apoio', url: v(c, 'link_materiais') } : undefined,
      depois: [['Após a aula, enviaremos os materiais por e-mail e na Área de Membros do site.']],
      fecho: 'assinatura',
    }),
  },
  {
    id: 'convite',
    nome: 'Convite de evento ou oficina',
    descricao: 'Abertura da divulgação de evento, oficina ou workshop.',
    campos: [
      { chave: 'nome_evento', rotulo: 'Nome do evento', tipo: 'texto', obrigatorio: true },
      { chave: 'data_evento', rotulo: 'Data', tipo: 'texto', obrigatorio: true },
      { chave: 'horario_evento', rotulo: 'Horário', tipo: 'texto', obrigatorio: true },
      { chave: 'local_evento', rotulo: 'Local', tipo: 'texto', obrigatorio: true },
      { chave: 'formato', rotulo: 'Formato', tipo: 'opcoes', opcoes: FORMATOS, obrigatorio: true },
      { chave: 'descricao_evento', rotulo: 'Descrição (2 a 3 linhas)', tipo: 'longo', obrigatorio: true },
      { chave: 'publico', rotulo: 'Público', tipo: 'texto', obrigatorio: true, dica: 'Ex.: membros e convidados' },
      { chave: 'vagas', rotulo: 'Vagas (opcional)', tipo: 'texto' },
      { chave: 'prazo_inscricao', rotulo: 'Prazo de inscrição', tipo: 'texto', obrigatorio: true },
      { chave: 'link_inscricao', rotulo: 'Link de inscrição', tipo: 'url', obrigatorio: true },
      ...CAMPOS_ASSINATURA,
    ],
    assunto: (c) => `Convite · ${v(c, 'nome_evento')} — ${v(c, 'data_evento')}`,
    montar: (c) => ({
      preheader: `${v(c, 'nome_evento')}, ${v(c, 'data_evento')}. Inscrições até ${v(c, 'prazo_inscricao')}.`,
      titulo: v(c, 'nome_evento'),
      abertura: [['O LIDA convida você para ', b(v(c, 'nome_evento')), '.'], [v(c, 'descricao_evento')]],
      info: [
        { rotulo: 'Data', valor: v(c, 'data_evento') },
        { rotulo: 'Horário', valor: v(c, 'horario_evento') },
        { rotulo: 'Local', valor: `${v(c, 'local_evento')} (${v(c, 'formato')})` },
        { rotulo: 'Público', valor: v(c, 'publico') },
        ...(v(c, 'vagas') ? [{ rotulo: 'Vagas', valor: v(c, 'vagas') }] : []),
      ],
      botao: { texto: 'Quero me inscrever', url: v(c, 'link_inscricao') },
      destaque: `As inscrições vão até ${v(c, 'prazo_inscricao')}.`,
      depois: [['Será um prazer receber você.']],
      fecho: 'assinatura',
    }),
  },
  {
    id: 'lembrete',
    nome: 'Lembrete (véspera ou no dia)',
    descricao: 'Para aula ou evento. Envie só a quem vai participar.',
    campos: [
      { chave: 'momento', rotulo: 'Quando', tipo: 'opcoes', opcoes: ['amanhã', 'hoje'], obrigatorio: true },
      { chave: 'tema_ou_evento', rotulo: 'Tema da aula ou nome do evento', tipo: 'texto', obrigatorio: true },
      { chave: 'horario', rotulo: 'Horário', tipo: 'texto', obrigatorio: true },
      { chave: 'formato', rotulo: 'Formato', tipo: 'opcoes', opcoes: FORMATOS, obrigatorio: true },
      { chave: 'local_ou_plataforma', rotulo: 'Local ou plataforma', tipo: 'texto', obrigatorio: true },
      { chave: 'link_acesso', rotulo: 'Link do botão "Acessar"', tipo: 'url', obrigatorio: true },
      { chave: 'assinatura', rotulo: 'Quem assina (seu nome)', tipo: 'texto', obrigatorio: true },
    ],
    assunto: (c) => v(c, 'momento') === 'hoje'
      ? `Hoje · ${v(c, 'tema_ou_evento')} às ${v(c, 'horario')}`
      : `Lembrete · amanhã, ${v(c, 'tema_ou_evento')}`,
    montar: (c) => ({
      preheader: `${v(c, 'momento')}, às ${v(c, 'horario')}: ${v(c, 'tema_ou_evento')}.`,
      titulo: 'Lembrete',
      abertura: [['Um lembrete rápido: ', b(v(c, 'momento')), ' acontece ', b(v(c, 'tema_ou_evento')), ', às ', b(v(c, 'horario')), ` (${v(c, 'formato')} — ${v(c, 'local_ou_plataforma')}).`]],
      info: [],
      botao: { texto: 'Acessar', url: v(c, 'link_acesso') },
      depois: v(c, 'momento') === 'hoje' ? [['Recomendamos entrar com 10 minutos de antecedência.']] : [],
      fecho: 'ate-ja',
    }),
  },
  {
    id: 'resultado_aprovado',
    nome: 'Resultado do processo seletivo: aprovado',
    descricao: 'Só depois da aprovação da Diretoria. Prefira lista manual com uma pessoa por envio.',
    campos: [
      { chave: 'edicao', rotulo: 'Edição do processo seletivo', tipo: 'texto', obrigatorio: true, dica: 'Ex.: 2027.1' },
      { chave: 'eixo_ou_area', rotulo: 'Eixo ou área (opcional)', tipo: 'texto' },
      { chave: 'prazo_confirmacao', rotulo: 'Prazo para confirmar', tipo: 'texto', obrigatorio: true },
      { chave: 'data_primeira_reuniao', rotulo: 'Data da primeira reunião', tipo: 'texto', obrigatorio: true },
      { chave: 'horario_primeira_reuniao', rotulo: 'Horário da primeira reunião', tipo: 'texto', obrigatorio: true },
      { chave: 'local_ou_plataforma', rotulo: 'Local ou plataforma', tipo: 'texto', obrigatorio: true },
      { chave: 'link_boas_vindas', rotulo: 'Link do botão "Confirmar participação"', tipo: 'url', obrigatorio: true },
      ...CAMPOS_ASSINATURA,
    ],
    assunto: (c) => `LIDA · Resultado do processo seletivo ${v(c, 'edicao')}: bem-vindo(a)!`,
    montar: (c) => ({
      preheader: `Você foi aprovado(a) no processo seletivo ${v(c, 'edicao')} do LIDA.`,
      titulo: 'Bem-vindo(a) ao LIDA!',
      abertura: [
        ['É com alegria que informamos: você foi ', b('aprovado(a)'), ` no processo seletivo ${v(c, 'edicao')} do LIDA`, v(c, 'eixo_ou_area') ? ` (${v(c, 'eixo_ou_area')})` : '', '. Parabéns e seja bem-vindo(a)!'],
        ['Os próximos passos são:'],
      ],
      info: [
        { rotulo: '1. Confirmar', valor: `até ${v(c, 'prazo_confirmacao')}` },
        { rotulo: '2. Acessar', valor: 'sua conta na Área de Membros' },
        { rotulo: '3. Reunião', valor: `${v(c, 'data_primeira_reuniao')}, às ${v(c, 'horario_primeira_reuniao')} (${v(c, 'local_ou_plataforma')})` },
      ],
      botao: { texto: 'Confirmar participação', url: v(c, 'link_boas_vindas') },
      depois: [['Estamos ansiosos para trabalhar com você.']],
      fecho: 'assinatura',
    }),
  },
  {
    id: 'resultado_nao_aprovado',
    nome: 'Resultado do processo seletivo: não aprovado',
    descricao: 'Só depois da aprovação da Diretoria. Envie sempre a uma pessoa por vez (lista manual).',
    campos: [
      { chave: 'edicao', rotulo: 'Edição do processo seletivo', tipo: 'texto', obrigatorio: true },
      { chave: 'proxima_oportunidade', rotulo: 'Próxima oportunidade (opcional)', tipo: 'longo' },
      { chave: 'link_eventos', rotulo: 'Link do botão "Conhecer os próximos eventos"', tipo: 'url', obrigatorio: true },
      ...CAMPOS_ASSINATURA,
    ],
    assunto: (c) => `LIDA · Resultado do processo seletivo ${v(c, 'edicao')}`,
    montar: (c) => ({
      preheader: `Resultado do processo seletivo ${v(c, 'edicao')} do LIDA.`,
      titulo: `Processo seletivo ${v(c, 'edicao')}`,
      abertura: [
        [`Agradecemos o seu interesse e o empenho ao longo do processo seletivo ${v(c, 'edicao')} do LIDA. Nesta edição, não foi possível aprovar a sua candidatura, pois o número de vagas é limitado.`],
        ['Esperamos que você continue conosco: nossos eventos e conteúdos abertos seguem disponíveis para todos.' + (v(c, 'proxima_oportunidade') ? ' ' + v(c, 'proxima_oportunidade') : '')],
      ],
      info: [],
      botao: { texto: 'Conhecer os próximos eventos', url: v(c, 'link_eventos') },
      depois: [['Obrigado por ter participado.']],
      fecho: 'assinatura',
    }),
  },
  {
    id: 'materiais',
    nome: 'Materiais da aula',
    descricao: 'Até 48 horas depois da aula.',
    campos: [
      { chave: 'data_aula', rotulo: 'Data da aula', tipo: 'texto', obrigatorio: true },
      { chave: 'tema_aula', rotulo: 'Tema', tipo: 'texto', obrigatorio: true },
      { chave: 'palestrante', rotulo: 'Palestrante', tipo: 'texto', obrigatorio: true },
      { chave: 'link_gravacao', rotulo: 'Link da gravação (opcional)', tipo: 'url' },
      { chave: 'link_slides', rotulo: 'Link dos slides (opcional)', tipo: 'url' },
      { chave: 'leituras', rotulo: 'Leituras indicadas (opcional)', tipo: 'longo', dica: 'Uma por linha. Para ter link: Título | https://...' },
      { chave: 'proxima_aula', rotulo: 'Próxima aula (opcional)', tipo: 'texto', dica: 'Data e tema' },
      ...CAMPOS_ASSINATURA,
    ],
    assunto: (c) => `Materiais · Aula ${v(c, 'data_aula')}: ${v(c, 'tema_aula')}`,
    montar: (c, ctx) => {
      const itens = [
        ...(v(c, 'link_gravacao') ? [{ texto: 'Gravação', url: v(c, 'link_gravacao') }] : []),
        ...(v(c, 'link_slides') ? [{ texto: 'Slides', url: v(c, 'link_slides') }] : []),
        ...linhasLeituras(v(c, 'leituras')).map((l) => ({ texto: 'Leitura: ' + l.texto, url: l.url })),
      ]
      return {
        preheader: `Materiais da aula ${v(c, 'tema_aula')}.`,
        titulo: 'Materiais da aula',
        abertura: [['Obrigado por participar da aula ', b(v(c, 'tema_aula')), `, com ${v(c, 'palestrante')}. Seguem os materiais:`]],
        info: [],
        lista: itens.length ? { titulo: 'Materiais', itens } : undefined,
        botao: { texto: 'Abrir a Área de Membros', url: `${ctx.urlSite}/membros` },
        depois: [
          ['Tudo também fica disponível na Área de Membros.'],
          ...(v(c, 'proxima_aula') ? [[`Na próxima semana: ${v(c, 'proxima_aula')}.`]] : []),
        ],
        fecho: 'assinatura',
      }
    },
  },
  {
    id: 'comunicado',
    nome: 'Comunicado geral',
    descricao: 'Avisos que não cabem nos outros modelos (mudança de data, recesso, vagas, pesquisa).',
    campos: [
      { chave: 'titulo', rotulo: 'Título', tipo: 'texto', obrigatorio: true },
      { chave: 'paragrafo_1', rotulo: 'Parágrafo 1', tipo: 'longo', obrigatorio: true },
      { chave: 'paragrafo_2', rotulo: 'Parágrafo 2 (opcional)', tipo: 'longo' },
      { chave: 'destaque', rotulo: 'Destaque (opcional)', tipo: 'texto', dica: 'Data ou prazo em evidência' },
      { chave: 'pontos', rotulo: 'Lista de pontos (opcional)', tipo: 'lista', max: 8, dica: 'Um ponto por linha' },
      { chave: 'texto_botao', rotulo: 'Texto do botão (opcional)', tipo: 'texto' },
      { chave: 'link_botao', rotulo: 'Link do botão (opcional)', tipo: 'url' },
      ...CAMPOS_ASSINATURA,
    ],
    assunto: (c) => `LIDA · ${v(c, 'titulo')}`,
    montar: (c) => ({
      preheader: v(c, 'paragrafo_1').slice(0, 110),
      titulo: v(c, 'titulo'),
      abertura: [[v(c, 'paragrafo_1')], ...(v(c, 'paragrafo_2') ? [[v(c, 'paragrafo_2')]] : [])],
      info: [],
      destaque: v(c, 'destaque') || undefined,
      lista: v(c, 'pontos') ? { titulo: 'Em resumo', itens: itensLista(v(c, 'pontos')).map((texto) => ({ texto })) } : undefined,
      botao: v(c, 'texto_botao') && v(c, 'link_botao') ? { texto: v(c, 'texto_botao'), url: v(c, 'link_botao') } : undefined,
      depois: [],
      fecho: 'assinatura',
    }),
  },
]

export function acharModelo(id: unknown): ModeloDef | undefined {
  return typeof id === 'string' ? MODELOS.find((m) => m.id === id) : undefined
}

// ---------- validação ----------

/** Só aceita endereços http(s) simples. Devolve o endereço normalizado ou null. */
export function validarUrl(bruto: string): string | null {
  const s = bruto.trim()
  if (s.length === 0 || s.length > 500 || !/^https?:\/\/[^\s<>"'`\\]+$/i.test(s)) return null
  try {
    const u = new URL(s)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null
  } catch {
    return null
  }
}

/** MAIL-03: como validarUrl, mas só https (links e imagens dos campos do formulário). */
export function validarUrlHttps(bruto: string): string | null {
  const u = validarUrl(bruto)
  return u && u.startsWith('https://') ? u : null
}

function limpar(valor: unknown, longo: boolean): string {
  if (typeof valor !== 'string') return ''
  // tira caracteres de controle (menos \n nos campos longos) e espaços nas pontas
  // eslint-disable-next-line no-control-regex -- a regex remove caracteres de controle de propósito
  const s = valor.replace(longo ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, ' ')
  return s.replace(/\r/g, '').trim()
}

export interface Preparado {
  erros: string[]
  assunto: string
  campos: Campos
}

/** Valida e limpa os campos do formulário. Campos desconhecidos são ignorados. */
export function validarCampos(modelo: ModeloDef, brutos: unknown, assuntoBruto?: unknown): Preparado {
  const erros: string[] = []
  const entrada = (brutos && typeof brutos === 'object' ? brutos : {}) as Record<string, unknown>
  const campos: Campos = {}

  for (const def of modelo.campos) {
    const longo = def.tipo === 'longo'
    const valor = limpar(entrada[def.chave], longo || def.tipo === 'lista')
    if (!valor) {
      if (def.obrigatorio) erros.push(`Preencha: ${def.rotulo}.`)
      continue
    }
    if (def.tipo === 'url' || def.tipo === 'imagem') {
      const u = validarUrlHttps(valor)
      if (!u) { erros.push(`${def.rotulo}: use um endereço que comece com https://.`); continue }
      campos[def.chave] = u
      continue
    }
    if (def.tipo === 'lista') {
      const itens = itensLista(valor)
      const maxItens = def.max ?? LIMITE_ITENS_LISTA
      if (itens.length > maxItens) { erros.push(`${def.rotulo}: no máximo ${maxItens} itens.`); continue }
      if (itens.some((i) => i.length > LIMITE_TEXTO)) { erros.push(`${def.rotulo}: cada item pode ter no máximo ${LIMITE_TEXTO} caracteres.`); continue }
      campos[def.chave] = itens.join('\n')
      continue
    }
    if (def.tipo === 'opcoes' && !def.opcoes?.includes(valor)) {
      erros.push(`${def.rotulo}: escolha uma das opções.`)
      continue
    }
    const limiteChars = def.max ?? (longo ? LIMITE_LONGO : LIMITE_TEXTO)
    if (valor.length > limiteChars) {
      erros.push(`${def.rotulo}: máximo de ${limiteChars} caracteres.`)
      continue
    }
    campos[def.chave] = valor
  }

  // Regras entre campos
  if (modelo.id === 'comunicado' && Boolean(campos.texto_botao) !== Boolean(campos.link_botao)) {
    erros.push('Botão: preencha o texto e o link, ou deixe os dois em branco.')
  }
  if (modelo.id === 'materiais') {
    const ls = linhasLeituras(campos.leituras ?? '')
    if (ls.length > 15) erros.push('Leituras: no máximo 15 linhas.')
    for (const l of ls) {
      if (l.url !== undefined && !validarUrlHttps(l.url)) erros.push(`Leituras: endereço inválido em "${l.texto.slice(0, 40)}" (use https://).`)
      else if (l.url) l.url = validarUrlHttps(l.url)!
    }
    if (!campos.link_gravacao && !campos.link_slides && ls.length === 0) {
      erros.push('Informe ao menos um material: gravação, slides ou leituras.')
    }
    // normaliza as URLs das leituras
    campos.leituras = ls.map((l) => (l.url ? `${l.texto} | ${l.url}` : l.texto)).join('\n')
  }

  const assunto = umaLinha(limpar(assuntoBruto, false) || (erros.length ? '' : modelo.assunto(campos))).trim()
  if (!assunto && !erros.length) erros.push('Preencha o assunto.')
  if (assunto.length > LIMITE_ASSUNTO) erros.push(`Assunto: máximo de ${LIMITE_ASSUNTO} caracteres.`)

  return { erros, assunto, campos }
}

// ---------- renderização ----------

const COR = { navy: '#24416b', navyDeep: '#0a1429', gold: '#c7a975', cream: '#f7f4ee', texto: '#233b5c', mudo: '#667b99' }
const FONTE = "'Plus Jakarta Sans','Segoe UI',Arial,sans-serif"
const FONTE_TIT = "'Space Grotesk','Segoe UI',Arial,sans-serif"

function paraHtml(p: Paragrafo): string {
  return p.map((t) => (typeof t === 'string' ? escapeHtml(t) : `<strong>${escapeHtml(t.negrito)}</strong>`)).join('').replace(/\n/g, '<br>')
}
function paraTexto(p: Paragrafo): string {
  return p.map((t) => (typeof t === 'string' ? t : t.negrito)).join('')
}

function botaoHtml(texto: string, url: string): string {
  const u = escapeHtml(url)
  const t = escapeHtml(texto)
  return `<tr><td align="center" class="btn" style="padding:8px 0 4px 0;">
<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${u}" style="height:48px;v-text-anchor:middle;width:280px;" arcsize="25%" fillcolor="${COR.gold}" stroke="f"><center style="color:${COR.navyDeep};font-family:Arial,sans-serif;font-size:15px;font-weight:bold;">${t}</center></v:roundrect><![endif]-->
<!--[if !mso]><!--><a href="${u}" style="display:inline-block;background-color:${COR.gold};color:${COR.navyDeep};font-family:${FONTE};font-size:15px;font-weight:700;text-decoration:none;padding:14px 40px;border-radius:12px;">${t}</a><!--<![endif]-->
<div class="t-muted" style="font-family:${FONTE};font-size:12px;line-height:18px;color:${COR.mudo};padding-top:12px;">Se o bot&atilde;o n&atilde;o abrir, copie este endere&ccedil;o:<br><a class="t-link" href="${u}" style="color:${COR.navy};word-break:break-all;">${u}</a></div>
</td></tr>`
}

const ESTILO = `
  body, table, td, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
  img { border:0; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic; }
  a { color:${COR.navy}; }
  @media only screen and (max-width:620px) {
    .wrap { width:100% !important; }
    .pad { padding-left:20px !important; padding-right:20px !important; }
    .btn a { display:block !important; }
    h1 { font-size:24px !important; }
  }
  @media (prefers-color-scheme: dark) {
    .bg-outer { background-color:#070e1d !important; }
    .bg-card { background-color:#101c36 !important; }
    .bg-soft { background-color:#16264a !important; border-color:#2a3d63 !important; }
    .bg-foot { background-color:#0a1429 !important; }
    .t-main { color:#e8edf5 !important; }
    .t-muted { color:#a9b6cc !important; }
    .t-title { color:#ffffff !important; }
    .t-link { color:#80aeff !important; }
  }
  [data-ogsc] .t-main { color:#e8edf5 !important; }
  [data-ogsb] .bg-card { background-color:#101c36 !important; }`

/** Gera o HTML do e-mail. `c` vem de validarCampos (já limpo); mesmo assim tudo é escapado aqui. */
export function renderHtml(c: Conteudo, ctx: ContextoEmail, assunto: string, assinatura = ''): string {
  const site = ctx.urlSite.replace(/\/+$/, '')
  const logo = `${site}/${LOGO_ARQUIVO}`
  const saudacao = ctx.nome ? `Olá, ${escapeHtml(ctx.nome)}!` : 'Olá!'
  const p = (txt: string) => `<p class="t-main" style="margin:0 0 14px 0;font-family:${FONTE};font-size:16px;line-height:25px;color:${COR.texto};">${txt}</p>`

  const info = c.info.length
    ? `<tr><td style="padding:4px 0 18px 0;"><table role="presentation" class="bg-soft" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${COR.cream};border:1px solid #e6dfd0;border-radius:12px;"><tr><td style="padding:14px 18px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:${FONTE};font-size:15px;line-height:22px;">
${c.info.map((i) => {
  const val = i.url
    ? `${escapeHtml(i.valor)} &middot; <a class="t-link" href="${escapeHtml(i.url)}" style="color:${COR.navy};">LinkedIn</a>`
    : escapeHtml(i.valor)
  return `<tr><td class="t-muted" valign="top" style="padding:4px 12px 4px 0;font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${COR.mudo};white-space:nowrap;">${escapeHtml(i.rotulo)}</td><td class="t-main" style="padding:4px 0;color:${COR.texto};font-weight:600;">${val}</td></tr>`
}).join('\n')}
</table></td></tr></table></td></tr>`
    : ''

  const lista = c.lista
    ? `<tr><td style="padding:0 0 14px 0;font-family:${FONTE};font-size:15px;line-height:24px;color:${COR.texto};" class="t-main"><strong>${escapeHtml(c.lista.titulo)}</strong><ul style="margin:6px 0 0 0;padding-left:20px;">${c.lista.itens.map((i) => `<li>${i.url ? `<a class="t-link" href="${escapeHtml(i.url)}" style="color:${COR.navy};">${escapeHtml(i.texto)}</a>` : escapeHtml(i.texto)}</li>`).join('')}</ul></td></tr>`
    : ''

  const perfil = c.perfil
    ? `<tr><td style="padding:0 0 18px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${c.perfil.foto ? `<td width="88" valign="top" style="width:88px;padding-right:14px;"><img src="${escapeHtml(c.perfil.foto)}" width="80" height="80" alt="${escapeHtml(c.perfil.nome)}" style="display:block;width:80px;height:80px;border-radius:40px;object-fit:cover;background-color:${COR.cream};"></td>` : ''}<td valign="top" class="t-main" style="font-family:${FONTE};font-size:14px;line-height:22px;color:${COR.texto};"><div class="t-title" style="font-family:${FONTE_TIT};font-size:17px;line-height:22px;font-weight:700;color:${COR.navy};">${escapeHtml(c.perfil.nome)}</div>${c.perfil.bio ? `<div style="padding-top:4px;">${escapeHtml(c.perfil.bio).replace(/\n/g, '<br>')}</div>` : ''}${c.perfil.url ? `<div style="padding-top:6px;"><a class="t-link" href="${escapeHtml(c.perfil.url)}" style="color:${COR.navy};font-weight:600;">LinkedIn</a></div>` : ''}</td></tr></table></td></tr>`
    : ''

  const linkExtra = c.linkExtra
    ? `<tr><td align="center" class="t-main" style="padding:14px 0 0 0;font-family:${FONTE};font-size:14px;line-height:20px;"><a class="t-link" href="${escapeHtml(c.linkExtra.url)}" style="color:${COR.navy};font-weight:600;">${escapeHtml(c.linkExtra.texto)}</a></td></tr>`
    : ''

  const destaque = c.destaque
    ? `<tr><td style="padding:0 0 16px 0;"><div class="t-title" style="font-family:${FONTE_TIT};font-size:17px;font-weight:700;color:${COR.navy};border-left:4px solid ${COR.gold};padding:4px 0 4px 12px;">${escapeHtml(c.destaque)}</div></td></tr>`
    : ''

  const fecho = c.fecho === 'assinatura'
    ? 'Atenciosamente,'
    : 'At&eacute; j&aacute;!'

  const rodape = `<tr><td class="bg-foot pad" align="center" bgcolor="${COR.navyDeep}" style="background-color:${COR.navyDeep};border-radius:0 0 14px 14px;padding:22px 32px;font-family:${FONTE};font-size:12px;line-height:19px;color:#a9b6cc;">
Voc&ecirc; recebe este e-mail porque tem cadastro no LIDA &middot; PUC-SP (Laborat&oacute;rio de Intelig&ecirc;ncia Artificial Aplicada no Direito) ou participa de suas atividades.<br>
D&uacute;vidas ou pedido para n&atilde;o receber mais estes avisos: <a href="mailto:${escapeHtml(ctx.emailContato)}" style="color:#80aeff;">${escapeHtml(ctx.emailContato)}</a><br>
<a href="${escapeHtml(site)}" style="color:#80aeff;text-decoration:none;">Site</a> &nbsp;&middot;&nbsp; <a href="https://instagram.com/lidapucsp" style="color:#80aeff;text-decoration:none;">Instagram</a>${ctx.urlLinkedinLida && validarUrl(ctx.urlLinkedinLida) ? ` &nbsp;&middot;&nbsp; <a href="${escapeHtml(ctx.urlLinkedinLida)}" style="color:#80aeff;text-decoration:none;">LinkedIn</a>` : ''}
</td></tr>`

  return `<!DOCTYPE html>
<html lang="pt-BR" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(assunto)}</title>
<style>${ESTILO}
</style>
</head>
<body class="bg-outer" style="margin:0;padding:0;background-color:${COR.cream};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(c.preheader)}</div>
<table role="presentation" class="bg-outer" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${COR.cream};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
<tr><td align="center" bgcolor="${COR.navyDeep}" style="background-color:${COR.navyDeep};border-radius:14px 14px 0 0;padding:28px 24px 22px 24px;">
<img src="${escapeHtml(logo)}" width="96" alt="LIDA" style="display:block;width:96px;height:auto;margin:0 auto 12px auto;">
<div style="font-family:${FONTE_TIT};font-size:20px;font-weight:700;letter-spacing:3px;color:#ffffff;">LIDA &middot; PUC-SP</div>
<div style="font-family:${FONTE};font-size:12px;line-height:18px;color:#d7c7a7;padding-top:4px;">Laborat&oacute;rio de Intelig&ecirc;ncia Artificial Aplicada no Direito</div>
</td></tr>
<tr><td height="4" style="height:4px;line-height:4px;font-size:0;background-color:${COR.gold};">&nbsp;</td></tr>
<tr><td class="bg-card pad" bgcolor="#ffffff" style="background-color:#ffffff;padding:32px 36px 28px 36px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td class="t-muted" style="font-family:${FONTE};font-size:15px;color:${COR.mudo};padding-bottom:6px;">${saudacao}</td></tr>
<tr><td style="padding-bottom:16px;"><h1 class="t-title" style="margin:0;font-family:${FONTE_TIT};font-size:26px;line-height:32px;font-weight:700;color:${COR.navy};">${escapeHtml(c.titulo)}</h1></td></tr>
<tr><td>${c.abertura.map((a) => p(paraHtml(a))).join('')}</td></tr>
${info}
${perfil}
${lista}
${destaque}
${c.botao ? botaoHtml(c.botao.texto, c.botao.url) : ''}
${linkExtra}
<tr><td style="padding-top:18px;">${c.depois.map((a) => p(paraHtml(a))).join('')}${p(fecho)}${assinatura ? `<p class="t-title" style="margin:0;font-family:${FONTE};font-size:15px;line-height:23px;font-weight:600;color:${COR.navy};">${escapeHtml(assinatura)}</p>` : ''}</td></tr>
</table>
</td></tr>
${rodape}
</table>
</td></tr>
</table>
</body>
</html>`
}

/** Versão em texto puro (para clientes sem HTML e para reduzir spam). */
export function renderTexto(c: Conteudo, ctx: ContextoEmail, assinatura: string): string {
  const site = ctx.urlSite.replace(/\/+$/, '')
  const out: string[] = []
  out.push(ctx.nome ? `Olá, ${ctx.nome}!` : 'Olá!', '', c.titulo.toUpperCase(), '')
  for (const a of c.abertura) out.push(paraTexto(a), '')
  for (const i of c.info) out.push(`${i.rotulo}: ${i.valor}${i.url ? ` (${i.url})` : ''}`)
  if (c.info.length) out.push('')
  if (c.perfil) {
    out.push(`${c.perfil.nome}${c.perfil.bio ? ` — ${c.perfil.bio}` : ''}`)
    if (c.perfil.url) out.push(`LinkedIn: ${c.perfil.url}`)
    out.push('')
  }
  if (c.lista) {
    out.push(c.lista.titulo + ':')
    for (const i of c.lista.itens) out.push(`- ${i.texto}${i.url ? `: ${i.url}` : ''}`)
    out.push('')
  }
  if (c.destaque) out.push(c.destaque, '')
  if (c.botao) out.push(`${c.botao.texto}: ${c.botao.url}`)
  if (c.linkExtra) out.push(`${c.linkExtra.texto}: ${c.linkExtra.url}`)
  if (c.botao || c.linkExtra) out.push('')
  for (const a of c.depois) out.push(paraTexto(a), '')
  out.push(c.fecho === 'assinatura' ? 'Atenciosamente,' : 'Até já!')
  if (assinatura) out.push(assinatura)
  out.push('', '--',
    'Você recebe este e-mail porque tem cadastro no LIDA · PUC-SP (Laboratório de Inteligência Artificial Aplicada no Direito) ou participa de suas atividades.',
    `Dúvidas ou pedido para não receber mais estes avisos: ${ctx.emailContato}`,
    site)
  return out.join('\n')
}

function linhaAssinatura(c: Campos): string {
  return [c.assinatura, c.cargo_remetente, 'LIDA PUC-SP'].filter(Boolean).join(' · ')
}

export interface EmailGerado { assunto: string; html: string; texto: string }

/** Gera assunto, HTML e texto de um e-mail já validado, para um destinatário (ctx.nome). */
export function gerarEmail(modelo: ModeloDef, campos: Campos, assunto: string, ctx: ContextoEmail): EmailGerado {
  const conteudo = modelo.montar(campos, ctx)
  const assin = linhaAssinatura(campos)
  return { assunto, html: renderHtml(conteudo, ctx, assunto, assin), texto: renderTexto(conteudo, ctx, assin) }
}

/** Primeiro nome para a saudação (limpo e curto). */
export function primeiroNome(nome: string | null | undefined): string {
  if (!nome) return ''
  // eslint-disable-next-line no-control-regex -- remove caracteres de controle de propósito
  const n = nome.replace(/[\u0000-\u001f\u007f<>]/g, ' ').trim().split(/\s+/)[0] ?? ''
  return n.slice(0, 40)
}

// ---------- TAR-07: e-mail transacional "tarefa atribuída" ----------
// Fora da lista MODELOS de propósito: não aparece no painel de comunicados nem aceita destinatários do navegador.
// É gerado só pela ação "aviso_tarefa" da função send-email (ver _shared/avisoTarefa.ts).

export interface DadosTarefaEmail {
  titulo: string
  /** Data do prazo como o banco guarda (AAAA-MM-DD) ou vazio */
  prazo: string | null
  /** Nome de quem atribuiu (ou avisou) */
  quemAtribuiu: string
  /** Endereço do cartão no site (https) */
  link: string
}

/** AAAA-MM-DD -> DD/MM/AAAA, sem passar por Date (evita o deslocamento de fuso). */
export function prazoParaTexto(prazo: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(prazo ?? '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : 'Sem prazo'
}

export function assuntoTarefa(titulo: string): string {
  return umaLinha(`LIDA · Tarefa para você: ${titulo}`).trim().slice(0, LIMITE_ASSUNTO)
}

/** Assunto, HTML e texto do aviso de tarefa. Tudo que vem do banco é escapado; o link precisa ser http(s). */
export function gerarEmailTarefa(d: DadosTarefaEmail, ctx: ContextoEmail): EmailGerado {
  const link = validarUrl(d.link)
  if (!link) throw new Error('Endereço do cartão inválido')
  const quem = umaLinha(d.quemAtribuiu).trim() || 'A coordenação do LIDA'
  const titulo = umaLinha(d.titulo).trim()
  const conteudo: Conteudo = {
    preheader: `${quem} atribuiu a você a tarefa "${titulo}".`,
    titulo: 'Você recebeu uma tarefa',
    abertura: [[b(quem), ' atribuiu a você a tarefa ', b(titulo), ' no quadro do LIDA.']],
    info: [
      { rotulo: 'Tarefa', valor: titulo },
      { rotulo: 'Atribuída por', valor: quem },
      { rotulo: 'Prazo', valor: prazoParaTexto(d.prazo) },
    ],
    botao: { texto: 'Abrir a tarefa', url: link },
    depois: [['Você precisa entrar na sua conta para ver o cartão e acompanhar a tarefa.']],
    fecho: 'ate-ja',
  }
  const assunto = assuntoTarefa(titulo)
  return { assunto, html: renderHtml(conteudo, ctx, assunto), texto: renderTexto(conteudo, ctx, '') }
}

// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { MODELOS, acharModelo, gerarEmail, validarCampos, validarUrl } from '../../supabase/functions/_shared/emailModelos'

const ctx = { urlSite: 'https://site-lida.vercel.app', emailContato: 'contato@exemplo.test' }

// Campos fictícios que passam na validação de cada modelo
const base = {
  assinatura: 'Ana Teste', cargo_remetente: 'Coordenação',
  data_aula: 'terça, 14/01', horario_aula: '19h', tema_aula: 'IA e Direito', palestrante: 'Dra. Fulana', formato: 'Online',
  local_ou_plataforma: 'Zoom', link_aula: 'https://exemplo.test/aula',
  nome_evento: 'Oficina X', data_evento: '20/01', horario_evento: '10h', local_evento: 'Sala 1', descricao_evento: 'Descrição\nem duas linhas',
  publico: 'Membros', prazo_inscricao: '15/01', link_inscricao: 'https://exemplo.test/insc',
  momento: 'amanhã', tema_ou_evento: 'Aula Y', horario: '19h', link_acesso: 'https://exemplo.test/x',
  edicao: '2027.1', prazo_confirmacao: '10/02', data_primeira_reuniao: '15/02', horario_primeira_reuniao: '19h',
  link_boas_vindas: 'https://exemplo.test/bv', link_eventos: 'https://exemplo.test/ev',
  link_slides: 'https://exemplo.test/s', leituras: 'Texto A | https://exemplo.test/a\nTexto B',
  titulo: 'Recesso', paragrafo_1: 'Texto do aviso.',
}

describe('modelos de e-mail', () => {
  it('todos os modelos geram HTML, texto e assunto com os campos mínimos', () => {
    for (const m of MODELOS) {
      const p = validarCampos(m, base)
      expect(p.erros, m.id).toEqual([])
      const e = gerarEmail(m, p.campos, p.assunto, { ...ctx, nome: 'Bia' })
      expect(e.html).toContain('Olá, Bia!')
      expect(e.html).toContain('https://site-lida.vercel.app/LIDA-logo-branco.PNG')
      expect(e.html).toContain('prefers-color-scheme: dark')
      expect(e.html).toContain('width="600"')
      expect(e.html).toContain('contato@exemplo.test')
      expect(e.html).toContain('Ana Teste')
      expect(e.texto).toContain('Olá, Bia!')
      expect(e.texto).toContain('contato@exemplo.test')
      expect(e.texto).not.toContain('<')
      expect(e.assunto.length).toBeGreaterThan(3)
    }
  })

  it('sem nome, a saudação é só "Olá!"', () => {
    const m = acharModelo('comunicado')!
    const p = validarCampos(m, base)
    expect(gerarEmail(m, p.campos, p.assunto, ctx).html).toContain('Olá!')
  })

  it('escapa HTML em todos os campos (nada de injeção)', () => {
    const veneno = '<script>alert(1)</script>"\'&<img src=x onerror=alert(2)>'
    for (const m of MODELOS) {
      const campos: Record<string, string> = { ...base, link_botao: 'https://exemplo.test/b' }
      for (const def of m.campos) if (def.tipo === 'texto' || def.tipo === 'longo') campos[def.chave] = veneno.slice(0, 150)
      const p = validarCampos(m, campos)
      expect(p.erros, m.id).toEqual([])
      const e = gerarEmail(m, p.campos, p.assunto, { ...ctx, nome: 'Bia<b>' })
      expect(e.html, m.id).not.toMatch(/<script/i)
      expect(e.html, m.id).not.toMatch(/<img src=x/i)
      expect(e.html, m.id).not.toMatch(/onerror=alert\(2\)>/)
      expect(e.html, m.id).toContain('&lt;script&gt;')
    }
  })

  it('o assunto não aceita quebra de linha (injeção de cabeçalho)', () => {
    const m = acharModelo('comunicado')!
    const p = validarCampos(m, base, 'Oi\r\nBcc: alguem@exemplo.test')
    expect(p.assunto).not.toMatch(/[\r\n]/)
  })

  it('recusa campo obrigatório vazio, link inseguro e opção fora da lista', () => {
    const m = acharModelo('aula')!
    expect(validarCampos(m, { ...base, tema_aula: '' }).erros.join()).toContain('Tema')
    expect(validarCampos(m, { ...base, link_aula: 'javascript:alert(1)' }).erros.join()).toContain('http')
    expect(validarCampos(m, { ...base, formato: 'Telepatia' }).erros.join()).toContain('opções')
    expect(validarCampos(m, { ...base, tema_aula: 'x'.repeat(201) }).erros.join()).toContain('máximo')
    expect(validarCampos(m, { ...base }, 'a'.repeat(151)).erros.join()).toContain('Assunto')
  })

  it('validarUrl só aceita http e https', () => {
    expect(validarUrl('https://exemplo.test/a?b=1')).toBeTruthy()
    expect(validarUrl('ftp://exemplo.test')).toBeNull()
    expect(validarUrl('https://a.test/"onclick="x')).toBeNull()
    expect(validarUrl('data:text/html,<b>')).toBeNull()
  })

  it('comunicado: botão exige texto e link juntos', () => {
    const m = acharModelo('comunicado')!
    expect(validarCampos(m, { ...base, texto_botao: 'Abrir' }).erros.join()).toContain('Botão')
    const ok = validarCampos(m, { ...base, texto_botao: 'Abrir', link_botao: 'https://exemplo.test' })
    expect(ok.erros).toEqual([])
    expect(gerarEmail(m, ok.campos, ok.assunto, ctx).html).toContain('>Abrir</a>')
  })

  it('materiais: precisa de ao menos um material e valida os links das leituras', () => {
    const m = acharModelo('materiais')!
    const vazio = { ...base, link_slides: '', leituras: '' }
    expect(validarCampos(m, vazio).erros.join()).toContain('ao menos um material')
    expect(validarCampos(m, { ...vazio, leituras: 'Texto | nao-e-url' }).erros.join()).toContain('inválido')
  })

  it('ignora campos desconhecidos', () => {
    const m = acharModelo('comunicado')!
    const p = validarCampos(m, { ...base, injetado: '<b>' })
    expect(p.campos).not.toHaveProperty('injetado')
  })
})

// MAIL-03: foto, mini-bio, destaques, link de materiais
describe('modelo da aula com foto, bio e destaques (MAIL-03)', () => {
  const m = acharModelo('aula')!
  const completo = {
    ...base,
    foto_palestrante: 'https://exemplo.test/storage/fotos/prof.jpg',
    bio_palestrante: 'Professora fictícia de Direito Digital.\nPesquisa proteção de dados.',
    linkedin_palestrante: 'https://www.linkedin.com/in/prof-ficticia',
    destaques: 'Primeiro ponto\n  Segundo ponto  \n\nTerceiro ponto',
    link_materiais: 'https://exemplo.test/materiais',
  }

  it('monta o cartão do palestrante, os destaques e o link de materiais no HTML e no texto', () => {
    const p = validarCampos(m, completo)
    expect(p.erros).toEqual([])
    expect(p.campos.destaques).toBe('Primeiro ponto\nSegundo ponto\nTerceiro ponto')
    const e = gerarEmail(m, p.campos, p.assunto, ctx)
    expect(e.html).toContain('src="https://exemplo.test/storage/fotos/prof.jpg"')
    expect(e.html).toContain('Professora fictícia de Direito Digital.<br>Pesquisa')
    expect(e.html).toContain('https://www.linkedin.com/in/prof-ficticia')
    expect(e.html.match(/<li>/g)).toHaveLength(3)
    expect(e.html).toContain('Materiais de apoio')
    expect(e.html).toContain('href="https://exemplo.test/materiais"')
    expect(e.texto).toContain('Primeiro ponto')
    expect(e.texto).toContain('Materiais de apoio: https://exemplo.test/materiais')
    expect(e.texto).toContain('LinkedIn: https://www.linkedin.com/in/prof-ficticia')
    expect(e.texto).not.toContain('<')
  })

  it('sem foto nem bio, continua a linha "Palestrante" de antes; os campos novos são opcionais', () => {
    const p = validarCampos(m, base)
    expect(p.erros).toEqual([])
    const e = gerarEmail(m, p.campos, p.assunto, ctx)
    expect(e.html).toContain('Palestrante')
    expect(e.html).not.toContain('<img src="https://exemplo')
    expect(e.html).not.toContain('Materiais de apoio')
  })

  it('só aceita https (nada de http, javascript:, data: nem endereço com aspas)', () => {
    for (const ruim of ['http://exemplo.test/f.jpg', 'javascript:alert(1)', 'data:image/png;base64,AAAA', 'https://exemplo.test/"onerror="x', '//exemplo.test/f.jpg', 'ftp://exemplo.test/f.jpg']) {
      for (const chave of ['foto_palestrante', 'linkedin_palestrante', 'link_materiais', 'link_aula']) {
        const erros = validarCampos(m, { ...completo, [chave]: ruim }).erros
        expect(erros.length, `${chave} ${ruim}`).toBe(1)
        expect(erros[0]).toContain('https://')
      }
    }
  })

  it('escapa a foto, a bio, o nome e os destaques (nenhum HTML vivo)', () => {
    const veneno = '<script>alert(1)</script><img src=x onerror=alert(2)>"\''
    const p = validarCampos(m, { ...completo, palestrante: veneno.slice(0, 100), bio_palestrante: veneno, destaques: `${veneno}\n<b>negrito</b>` })
    expect(p.erros).toEqual([])
    const e = gerarEmail(m, p.campos, p.assunto, { ...ctx, nome: '<i>Bia</i>' })
    expect(e.html).not.toMatch(/<script/i)
    expect(e.html).not.toMatch(/<img src=x/i)
    expect(e.html).not.toMatch(/<b>negrito/)
    expect(e.html).not.toMatch(/<i>Bia/)
    expect(e.html).toContain('&lt;script&gt;')
    expect(e.html).toContain('&lt;b&gt;negrito&lt;/b&gt;')
  })

  it('limites: bio, itens da lista e tamanho de cada item', () => {
    expect(validarCampos(m, { ...completo, bio_palestrante: 'x'.repeat(501) }).erros.join()).toContain('Mini-bio')
    expect(validarCampos(m, { ...completo, bio_palestrante: 'x'.repeat(500) }).erros).toEqual([])
    const nove = Array.from({ length: 9 }, (_, i) => `Item ${i}`).join('\n')
    expect(validarCampos(m, { ...completo, destaques: nove }).erros.join()).toContain('no máximo 8 itens')
    expect(validarCampos(m, { ...completo, destaques: 'x'.repeat(201) }).erros.join()).toContain('cada item')
    expect(validarCampos(m, { ...completo, destaques: 'a\n'.repeat(8) }).erros).toEqual([])
  })

  it('o formulário e o e-mail usam a mesma definição: todo campo declarado tem tipo conhecido e rótulo', () => {
    const tipos = ['texto', 'longo', 'url', 'opcoes', 'imagem', 'lista']
    for (const mod of MODELOS) {
      const chaves = new Set<string>()
      for (const c of mod.campos) {
        expect(tipos, `${mod.id}.${c.chave}`).toContain(c.tipo)
        expect(c.rotulo.length, `${mod.id}.${c.chave}`).toBeGreaterThan(2)
        expect(chaves.has(c.chave), `chave repetida ${mod.id}.${c.chave}`).toBe(false)
        chaves.add(c.chave)
        if (c.tipo === 'opcoes') expect(c.opcoes?.length).toBeGreaterThan(0)
      }
    }
  })

  it('comunicado: lista de pontos opcional entra no e-mail', () => {
    const c = acharModelo('comunicado')!
    const p = validarCampos(c, { ...base, pontos: 'Ponto A\nPonto B' })
    expect(p.erros).toEqual([])
    const e = gerarEmail(c, p.campos, p.assunto, ctx)
    expect(e.html.match(/<li>/g)).toHaveLength(2)
    expect(e.texto).toContain('- Ponto A')
  })
})


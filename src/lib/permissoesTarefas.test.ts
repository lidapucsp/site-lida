import { describe, expect, it } from 'vitest'
import {
  acaoParaColuna,
  acoesPermitidas,
  candidatosAoRepasse,
  candidatosAResponsavel,
  esperandoPor,
  filtroInicial,
  modoDeCriacao,
  motivoBloqueio,
  motivoColuna,
  motivoEdicao,
  motivoRemocao,
  motivosDoCartao,
  opcoesDeDestino,
  podeCriar,
  podeEditar,
  podeRemover,
  podeVer,
  preverCartoes,
  quemAprovaPedido,
  revisoresDe,
  statusApos,
  tarefasDoQuadro,
  type Destino,
  type Pessoa,
  type Tarefa,
} from './permissoesTarefas'

const p = (id: string, extra: Partial<Pessoa> = {}): Pessoa => ({ id, nome: id, diretorDe: [], colaboradorDe: [], ...extra })

const admin = p('admin', { admin: true, diretorDe: ['tecnologia'] })
const presidente = p('presidente', { presidente: true, diretorDe: ['marketing'] })
const dirAcad = p('dirAcad', { diretorDe: ['academico'] })
const dirAdm = p('dirAdm', { diretorDe: ['administrativo'] })
const colabAcad = p('colabAcad', { colaboradorDe: ['academico'] })
const colabAcad2 = p('colabAcad2', { colaboradorDe: ['academico'] })
const colabAdm = p('colabAdm', { colaboradorDe: ['administrativo'] })
const colabMkt = p('colabMkt', { colaboradorDe: ['marketing'] })
const membro = p('membro')
const pessoas = [admin, presidente, dirAcad, dirAdm, colabAcad, colabAcad2, colabAdm, colabMkt, membro]

const tarefa = (extra: Partial<Tarefa> = {}): Tarefa => ({
  id: 't',
  titulo: 'Tarefa',
  descricao: '',
  prazo: null,
  prioridade: 'media',
  status: 'a_fazer',
  area: 'academico',
  responsavelId: 'colabAcad',
  criadorId: 'dirAcad',
  criadaPara: 'pessoa',
  ...extra,
})

/** Pedido da diretoria acadêmica para o Administrativo. */
const pedido = tarefa({ status: 'pendente', area: 'administrativo', responsavelId: null, criadaPara: 'area' })

describe('quem vê', () => {
  it('admin e presidente veem tudo', () => {
    for (const u of [admin, presidente]) expect(podeVer(u, tarefa())).toBe(true)
  })

  it('diretor vê a própria área e não a dos outros', () => {
    expect(podeVer(dirAcad, tarefa())).toBe(true)
    expect(podeVer(dirAdm, tarefa())).toBe(false)
  })

  it('colaborador vê só as próprias tarefas', () => {
    expect(podeVer(colabAcad, tarefa())).toBe(true)
    expect(podeVer(colabAcad2, tarefa())).toBe(false)
  })

  it('colaborador não vê pedido ainda não aprovado, mesmo indicado nele', () => {
    expect(podeVer(colabAdm, { ...pedido, responsavelId: 'colabAdm' })).toBe(false)
  })

  it('membro não vê nada', () => {
    expect(podeVer(membro, tarefa())).toBe(false)
  })

  it('diretor acompanha o pedido que fez a outra área', () => {
    expect(podeVer(dirAcad, pedido)).toBe(true)
  })
})

describe('quem cria para quem', () => {
  it('colaborador e membro não criam', () => {
    for (const u of [colabAcad, membro]) {
      expect(podeCriar(u)).toBe(false)
      expect(opcoesDeDestino(u, pessoas)).toEqual([])
      expect(() => preverCartoes(u, { tipo: 'pessoa', pessoaId: u.id, area: 'academico' }, pessoas)).toThrow()
    }
  })

  it('diretor cria para si e para o time, direto em A fazer', () => {
    for (const pessoaId of ['dirAcad', 'colabAcad']) {
      const [t] = preverCartoes(dirAcad, { tipo: 'pessoa', pessoaId, area: 'academico' }, pessoas)
      expect(t).toMatchObject({ status: 'a_fazer', responsavelId: pessoaId })
    }
  })

  it('diretor cria para todo o time, um cartão por pessoa', () => {
    const cartoes = preverCartoes(dirAcad, { tipo: 'time', area: 'academico' }, pessoas)
    expect(cartoes.map((t) => t.responsavelId)).toEqual(['colabAcad', 'colabAcad2'])
    expect(cartoes.every((t) => t.status === 'a_fazer')).toBe(true)
  })

  it('a opção de time inteiro aparece mesmo com uma pessoa só', () => {
    expect(opcoesDeDestino(dirAdm, pessoas).map((o) => o.valor)).toContain('time:administrativo')
    expect(preverCartoes(dirAdm, { tipo: 'time', area: 'administrativo' }, pessoas)).toHaveLength(1)
  })

  it('diretor não cria direto para pessoa de outra área, nem para grupos', () => {
    expect(() => preverCartoes(dirAcad, { tipo: 'pessoa', pessoaId: 'colabAdm', area: 'administrativo' }, pessoas)).toThrow()
    expect(() => preverCartoes(dirAcad, { tipo: 'todos' }, pessoas)).toThrow()
    expect(() => preverCartoes(dirAcad, { tipo: 'diretores' }, pessoas)).toThrow()
  })

  it('pedido de diretor para outra área nasce pendente, mesmo sem pedir aprovação', () => {
    const cartoes = preverCartoes(dirAcad, { tipo: 'area', area: 'administrativo' }, pessoas, { pedirAprovacao: false })
    expect(cartoes).toHaveLength(1)
    expect(cartoes[0]).toMatchObject({ status: 'pendente', responsavelId: null, area: 'administrativo' })
  })

  it('presidente escolhe entre pedir aprovação e criar direto em área que não é a dela', () => {
    const destino = { tipo: 'area', area: 'academico' } as const
    expect(modoDeCriacao(presidente, destino)).toBe('escolhe')
    expect(preverCartoes(presidente, destino, pessoas, { pedirAprovacao: true })[0].status).toBe('pendente')
    const direto = preverCartoes(presidente, destino, pessoas)
    expect(direto.map((t) => t.responsavelId)).toEqual(['dirAcad', 'colabAcad', 'colabAcad2'])
    expect(direto.every((t) => t.status === 'a_fazer')).toBe(true)
  })

  it('na própria área a presidente cria direto; admin também cria direto em qualquer uma', () => {
    expect(modoDeCriacao(presidente, { tipo: 'area', area: 'marketing' })).toBe('direto')
    expect(modoDeCriacao(admin, { tipo: 'area', area: 'academico' })).toBe('direto')
  })

  it('várias pessoas geram um cartão para cada uma', () => {
    expect(preverCartoes(admin, { tipo: 'diretores' }, pessoas).map((t) => t.responsavelId)).toEqual([
      'presidente',
      'dirAcad',
      'dirAdm',
    ])
    // todos, menos quem criou e quem é só membro
    expect(preverCartoes(presidente, { tipo: 'todos' }, pessoas)).toHaveLength(7)
  })

  it('admin cria só para a presidente', () => {
    const cartoes = preverCartoes(admin, { tipo: 'presidente' }, pessoas)
    expect(cartoes).toHaveLength(1)
    expect(cartoes[0].responsavelId).toBe('presidente')
  })
})

describe('pedido para outra área', () => {
  it('aprovam o diretor de destino, a presidente ou o admin, e mais ninguém', () => {
    for (const u of [dirAdm, presidente, admin]) expect(acoesPermitidas(u, pedido, pessoas)).toContain('aprovar_pedido')
    for (const u of [dirAcad, colabAdm, membro]) expect(acoesPermitidas(u, pedido, pessoas)).not.toContain('aprovar_pedido')
  })

  it('os candidatos a responsável são da área de destino', () => {
    expect(candidatosAResponsavel(pedido, pessoas).map((x) => x.id)).toEqual(['dirAdm', 'colabAdm'])
  })

  it('recusado, só quem pediu (ou a presidência e o admin) envia de novo', () => {
    const recusada: Tarefa = { ...pedido, status: 'recusada', motivoRecusa: 'Sem agenda' }
    expect(acoesPermitidas(dirAcad, recusada, pessoas)).toEqual(['reenviar'])
    expect(acoesPermitidas(dirAdm, recusada, pessoas)).toEqual([])
    expect(statusApos('reenviar', recusada)).toBe('pendente')
  })

  it('o diretor de destino edita; quem pediu edita só enquanto é pedido', () => {
    expect(podeEditar(dirAdm, pedido)).toBe(true)
    expect(podeEditar(dirAcad, pedido)).toBe(true)
    const aprovada: Tarefa = { ...pedido, status: 'a_fazer', responsavelId: 'colabAdm' }
    expect(podeEditar(dirAcad, aprovada)).toBe(false)
    expect(podeRemover(dirAcad, aprovada)).toBe(false)
  })

  it('quem pediu não reabre a tarefa concluída na outra área', () => {
    const concluida: Tarefa = { ...pedido, status: 'concluido', responsavelId: 'colabAdm' }
    expect(acoesPermitidas(dirAcad, concluida, pessoas)).toEqual([])
    expect(acoesPermitidas(dirAdm, concluida, pessoas)).toEqual(['reabrir'])
  })

  it('pedido da presidente espera a direção de destino, não ela mesma', () => {
    const dela: Tarefa = { ...pedido, criadorId: 'presidente' }
    expect(esperandoPor(presidente, [dela], pessoas)).toEqual([])
    expect(esperandoPor(dirAdm, [dela], pessoas)).toHaveLength(1)
    expect(quemAprovaPedido(dela.area, dela.criadorId, pessoas)).toBe('a direção de Administrativo')
    expect(quemAprovaPedido(pedido.area, pedido.criadorId, pessoas)).toBe('a direção de Administrativo ou a presidência')
  })
})

describe('quem aprova a revisão', () => {
  it('criou para si mesma: ninguém, vai direto para Concluído', () => {
    const t = tarefa({ status: 'em_andamento', responsavelId: 'dirAcad', criadorId: 'dirAcad' })
    expect(revisoresDe(t, pessoas)).toEqual([])
    expect(statusApos('finalizar', t)).toBe('concluido')
  })

  it('criada para uma pessoa específica: quem criou', () => {
    expect(revisoresDe(tarefa({ criadorId: 'presidente' }), pessoas)).toEqual(['presidente'])
  })

  it('tarefa de colaborador criada para a área: o diretor da área', () => {
    expect(revisoresDe(tarefa({ criadorId: 'presidente', criadaPara: 'area' }), pessoas)).toEqual(['dirAcad'])
  })

  it('tarefa de diretor criada para o grupo ou área: a presidente', () => {
    for (const criadaPara of ['area', 'grupo'] as const) {
      expect(revisoresDe(tarefa({ responsavelId: 'dirAcad', criadorId: 'admin', criadaPara }), pessoas)).toEqual(['presidente'])
    }
  })

  it('presidente não revisa a própria entrega: volta para quem criou', () => {
    const t = tarefa({ area: 'marketing', responsavelId: 'presidente', criadorId: 'admin', criadaPara: 'grupo' })
    expect(revisoresDe(t, pessoas)).toEqual(['admin'])
  })

  it('aprovam ou devolvem o revisor, a presidente e o admin', () => {
    const t = tarefa({ status: 'revisao' })
    expect(acoesPermitidas(dirAcad, t, pessoas)).toEqual(['aprovar_entrega', 'devolver'])
    for (const u of [presidente, admin]) expect(acoesPermitidas(u, t, pessoas)).toContain('aprovar_entrega')
    for (const u of [colabAcad, colabAcad2, dirAdm]) expect(acoesPermitidas(u, t, pessoas)).toEqual([])
    expect(statusApos('devolver', t)).toBe('em_andamento')
  })
})

describe('mover e editar', () => {
  it('quem termina envia para Revisão, sem pular direto para Concluído', () => {
    const t = tarefa({ status: 'em_andamento' })
    expect(acaoParaColuna(colabAcad, t, 'revisao', pessoas)).toBe('finalizar')
    expect(acaoParaColuna(colabAcad, t, 'concluido', pessoas)).toBeNull()
  })

  it('o diretor não envia para revisão no lugar de quem faz', () => {
    expect(acoesPermitidas(dirAcad, tarefa({ status: 'em_andamento' }), pessoas)).toEqual(['voltar_a_fazer'])
  })

  it('colaborador move a própria tarefa mas não edita nem exclui', () => {
    expect(acoesPermitidas(colabAcad, tarefa(), pessoas)).toEqual(['iniciar'])
    expect(podeEditar(colabAcad, tarefa())).toBe(false)
    expect(podeRemover(colabAcad, tarefa())).toBe(false)
    expect(acoesPermitidas(colabAcad2, tarefa(), pessoas)).toEqual([])
  })

  it('diretor redistribui só dentro da própria área', () => {
    expect(candidatosAResponsavel(tarefa(), pessoas).map((x) => x.id)).toEqual(['dirAcad', 'colabAcad', 'colabAcad2'])
  })
})

describe('admin e presidente podem tudo', () => {
  it('agem em qualquer tarefa, mas sem pular etapas (o banco recusa)', () => {
    for (const u of [admin, presidente]) {
      expect(acoesPermitidas(u, tarefa(), pessoas)).toEqual(['iniciar'])
      expect(acoesPermitidas(u, tarefa({ status: 'em_andamento' }), pessoas)).toEqual(['finalizar', 'voltar_a_fazer'])
      expect(acoesPermitidas(u, tarefa({ status: 'revisao' }), pessoas)).toEqual(['aprovar_entrega', 'devolver'])
      expect(acoesPermitidas(u, tarefa({ status: 'concluido' }), pessoas)).toEqual(['reabrir'])
    }
  })

  it('o arraste explica o caminho quando não há atalho', () => {
    expect(motivoColuna(admin, tarefa(), 'concluido', pessoas)).toBe('Comece a tarefa primeiro: leve para Em andamento.')
    expect(motivoColuna(admin, tarefa({ status: 'revisao' }), 'a_fazer', pessoas)).toMatch(/Devolva para ajustes/)
    expect(motivoColuna(admin, tarefa({ status: 'concluido' }), 'a_fazer', pessoas)).toMatch(/Reabra primeiro/)
    expect(motivoColuna(admin, tarefa({ status: 'concluido' }), 'revisao', pessoas)).toMatch(/não volta para revisão/)
    expect(motivoColuna(admin, tarefa({ status: 'em_andamento' }), 'concluido', pessoas)).toBe(
      'Antes de concluir, envie para revisão. Quem aprova é dirAcad.',
    )
  })

  it('editam até tarefa concluída', () => {
    expect(podeEditar(admin, tarefa({ status: 'concluido' }))).toBe(true)
    expect(podeEditar(dirAcad, tarefa({ status: 'concluido' }))).toBe(false)
  })

  it('o admin pode aprovar mas não é cobrado por isso', () => {
    expect(esperandoPor(admin, [pedido, tarefa({ status: 'revisao' })], pessoas)).toEqual([])
  })
})

describe('motivos', () => {
  it('diz quem pode enviar para revisão', () => {
    const t = tarefa({ status: 'em_andamento' })
    expect(motivosDoCartao(dirAcad, t, pessoas)).toEqual([
      'Só o responsável (colabAcad), a presidência ou o admin podem enviar para revisão.',
    ])
    expect(motivoColuna(dirAcad, t, 'revisao', pessoas)).toBe(motivosDoCartao(dirAcad, t, pessoas)[0])
  })

  it('explica por que o cartão não pula etapas', () => {
    expect(motivoColuna(colabAcad, tarefa(), 'revisao', pessoas)).toBe('Comece a tarefa primeiro: leve para Em andamento.')
    expect(motivoColuna(colabAcad, tarefa({ status: 'em_andamento' }), 'concluido', pessoas)).toBe(
      'Antes de concluir, envie para revisão. Quem aprova é dirAcad.',
    )
    expect(motivoColuna(admin, pedido, 'concluido', pessoas)).toMatch(/Aprove o pedido primeiro/)
  })

  it('diz quem aprova e quem edita', () => {
    expect(motivoBloqueio(colabAcad, tarefa({ status: 'revisao' }), 'aprovar_entrega', pessoas)).toBe(
      'Só dirAcad, a presidência ou o admin podem aprovar ou devolver esta entrega.',
    )
    expect(motivoEdicao(colabAcad, tarefa())).toBe('Só a direção de Acadêmico, a presidência ou o admin podem editar.')
    expect(motivoRemocao(colabAcad, tarefa(), pessoas)).toBe(
      'Só quem criou (dirAcad), a presidência ou o admin podem arquivar, restaurar ou excluir.',
    )
    expect(motivoRemocao(dirAcad, tarefa({ criadorId: 'presidente' }), pessoas)).toBe(
      'Só a presidência ou o admin podem arquivar, restaurar ou excluir.',
    )
  })

  it('não há motivo quando a ação é permitida', () => {
    expect(motivoBloqueio(colabAcad, tarefa(), 'iniciar', pessoas)).toBeNull()
    expect(motivosDoCartao(colabAcad, tarefa(), pessoas)).toEqual([])
    expect(motivoColuna(colabAcad, tarefa(), 'a_fazer', pessoas)).toBeNull()
  })
})

describe('arquivo', () => {
  it('arquiva, restaura e exclui: admin, presidência, a direção que criou, ou quem pediu enquanto é pedido', () => {
    for (const u of [admin, presidente, dirAcad]) expect(podeRemover(u, tarefa())).toBe(true)
    for (const u of [colabAcad, dirAdm]) expect(podeRemover(u, tarefa())).toBe(false)
    expect(podeRemover(dirAcad, tarefa({ criadorId: 'presidente' }))).toBe(false)
    expect(podeRemover(dirAcad, pedido)).toBe(true)
  })

  it('arquivada não anda, não é editada nem cobrada, mas pode ser excluída', () => {
    const t = tarefa({ status: 'revisao', arquivada: true })
    expect(acoesPermitidas(admin, t, pessoas)).toEqual([])
    expect(podeEditar(admin, t)).toBe(false)
    expect(esperandoPor(dirAcad, [t], pessoas)).toEqual([])
    expect(motivoColuna(admin, t, 'concluido', pessoas)).toMatch(/Restaure/)
    expect(podeRemover(admin, t)).toBe(true)
  })

  it('sai do quadro e aparece no filtro de arquivadas', () => {
    const lista = [tarefa({ id: 'a' }), tarefa({ id: 'z', arquivada: true })]
    const filtro = filtroInicial(dirAcad)
    expect(tarefasDoQuadro(dirAcad, lista, filtro, pessoas).map((t) => t.id)).toEqual(['a'])
    expect(tarefasDoQuadro(dirAcad, lista, filtro, pessoas, { arquivadas: true }).map((t) => t.id)).toEqual(['z'])
  })
})

describe('tarefa da presidência (sem área)', () => {
  const dela = tarefa({ area: null, responsavelId: 'presidente', criadorId: 'admin', status: 'revisao' })

  it('nenhuma direção vê, mesmo a da área dela', () => {
    for (const u of [dirAcad, dirAdm, colabMkt]) expect(podeVer(u, dela)).toBe(false)
  })

  it('aparece na "minha área" de quem a recebeu, mas não em outra área', () => {
    const ids = (area: 'marketing' | 'academico') =>
      tarefasDoQuadro(presidente, [dela], { tipo: 'geral', area, pessoaId: null }, pessoas).map((t) => t.id)
    expect(filtroInicial(presidente)).toEqual({ tipo: 'geral', area: 'marketing', pessoaId: null })
    expect(ids('marketing')).toEqual(['t'])
    expect(ids('academico')).toEqual([])
  })

  it('só passa para outra presidente e é criada sem área', () => {
    expect(candidatosAResponsavel(dela, pessoas).map((x) => x.id)).toEqual(['presidente'])
    expect(preverCartoes(admin, { tipo: 'presidente' }, pessoas)[0].area).toBeNull()
  })

  it('quem revisa é quem criou', () => {
    expect(revisoresDe(dela, pessoas)).toEqual(['admin'])
  })
})

describe('filtros', () => {
  const tarefas = [
    tarefa({ id: 'a' }),
    tarefa({ id: 'b', responsavelId: 'dirAcad', criadorId: 'presidente' }),
    tarefa({ id: 'c', area: 'marketing', responsavelId: 'colabMkt', criadorId: 'presidente' }),
    { ...pedido, id: 'd' },
  ]
  const ids = (u: Pessoa, f = filtroInicial(u)) => tarefasDoQuadro(u, tarefas, f, pessoas).map((t) => t.id)

  it('cada um abre no recorte certo', () => {
    expect(ids(admin)).toEqual(['a', 'b', 'c', 'd'])
    expect(ids(presidente)).toEqual(['c'])
    expect(ids(dirAcad)).toEqual(['a', 'b', 'd'])
    expect(ids(colabAcad)).toEqual(['a'])
    expect(ids(membro)).toEqual([])
  })

  it('filtros do diretor', () => {
    expect(ids(dirAcad, { tipo: 'minhas' })).toEqual(['b'])
    expect(ids(dirAcad, { tipo: 'meu_time' })).toEqual(['a'])
    expect(ids(dirAcad, { tipo: 'pessoa_do_time', pessoaId: 'colabAcad2' })).toEqual([])
  })

  it('filtro por área e por pessoa de admin e presidente', () => {
    expect(ids(presidente, { tipo: 'geral', area: 'academico', pessoaId: null })).toEqual(['a', 'b'])
    expect(ids(presidente, { tipo: 'geral', area: null, pessoaId: 'colabMkt' })).toEqual(['c'])
  })

  it('um filtro nunca mostra mais do que a pessoa pode ver', () => {
    expect(ids(colabAcad, { tipo: 'geral', area: null, pessoaId: null })).toEqual(['a'])
  })

  it('esperando por mim reúne pedidos e revisões', () => {
    const lista = [{ ...pedido, id: 'd' }, tarefa({ id: 'r', status: 'revisao' })]
    expect(esperandoPor(dirAcad, lista, pessoas).map((t) => t.id)).toEqual(['r'])
    expect(esperandoPor(dirAdm, lista, pessoas).map((t) => t.id)).toEqual(['d'])
  })
})

describe('repasse (TAR-04)', () => {
  const ids = (usuario: Pessoa, t: Tarefa) => candidatosAoRepasse(usuario, t, pessoas).map((x) => x.id)

  it('a direção da área passa para si ou para colaborador, nunca para o mesmo responsável', () => {
    expect(ids(dirAcad, tarefa())).toEqual(['dirAcad', 'colabAcad2'])
  })

  it('presidência e admin passam para qualquer pessoa da área, até para outro diretor', () => {
    const t = tarefa({ responsavelId: 'colabAcad' })
    expect(ids(presidente, t)).toEqual(expect.arrayContaining(['dirAcad', 'colabAcad2']))
    expect(ids(admin, t)).toEqual(expect.arrayContaining(['dirAcad', 'colabAcad2']))
    expect(ids(admin, t)).not.toContain('colabAdm')
  })

  it('colaborador, membro e direção de outra área não repassam', () => {
    expect(ids(colabAcad, tarefa())).toEqual([])
    expect(ids(membro, tarefa())).toEqual([])
    expect(ids(dirAdm, tarefa())).toEqual([])
  })

  it('só repassa o que está a fazer, em andamento ou em revisão e não arquivado', () => {
    for (const status of ['pendente', 'recusada', 'concluido'] as const) {
      expect(ids(dirAcad, tarefa({ status }))).toEqual([])
    }
    expect(ids(dirAcad, tarefa({ status: 'em_andamento' })).length).toBeGreaterThan(0)
    expect(ids(dirAcad, tarefa({ status: 'revisao' })).length).toBeGreaterThan(0)
    expect(ids(dirAcad, tarefa({ arquivada: true }))).toEqual([])
  })

  it('tarefa da presidência (sem área) só vai para presidente', () => {
    const t = tarefa({ area: null, responsavelId: 'outraPres' })
    const todos = [...pessoas, p('outraPres', { presidente: true })]
    expect(candidatosAoRepasse(presidente, t, todos).map((x) => x.id)).toEqual(['presidente'])
    expect(candidatosAoRepasse(dirAcad, t, todos)).toEqual([])
  })
})

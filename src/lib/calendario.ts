import type { Database } from '@/types/database'

type ItemCalendario = Database['public']['Tables']['calendario']['Row']
export type CategoriaCalendario = NonNullable<ItemCalendario['categoria']>

export const categoriasCalendario: Array<{ valor: CategoriaCalendario; rotulo: string }> = [
  { valor: 'aula', rotulo: 'Aulas' },
  { valor: 'oficina', rotulo: 'Oficinas' },
  { valor: 'evento', rotulo: 'Eventos' },
]

// Aba de quem não tem categoria escolhida no admin. Para mudar o padrão, basta editar aqui.
const categoriaPorTipo: Record<ItemCalendario['tipo'], CategoriaCalendario> = {
  Reunião: 'aula',
  Estudo: 'aula',
  Prazo: 'evento',
  Evento: 'evento',
  Seletivo: 'evento',
}

export const categoriaPadrao = (tipo: ItemCalendario['tipo']) => categoriaPorTipo[tipo] ?? 'evento'

export const categoriaDe = (item: ItemCalendario) => item.categoria ?? categoriaPadrao(item.tipo)

export const rotuloCategoria = (valor: CategoriaCalendario) =>
  categoriasCalendario.find((c) => c.valor === valor)?.rotulo ?? valor

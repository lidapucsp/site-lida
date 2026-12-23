import Layout from "@/components/layout/Layout";
import PageHero from "@/components/layout/PageHero";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar as CalIcon, Loader2 } from "lucide-react";
import { useCalendario } from "@/hooks/useCalendario";
import { categoriaDe, categoriasCalendario, type CategoriaCalendario } from "@/lib/calendario";
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import type { Database } from "@/types/database";

type Item = Database['public']['Tables']['calendario']['Row'];

const tipoColor: Record<string, string> = {
  Reunião: "bg-navy/10 text-navy",
  Estudo: "bg-purple-100 text-purple-800",
  Prazo: "bg-red-100 text-red-800",
  Evento: "bg-gold/15 text-gold-dark",
  Seletivo: "bg-blue-100 text-blue-800",
};

const textoVazio: Record<CategoriaCalendario, string> = {
  aula: "Nenhuma aula registrada ainda.",
  oficina: "Nenhuma oficina registrada ainda.",
  evento: "Nenhum evento registrado ainda.",
};

// Mantém a ordem em que os itens chegam
const agruparPorMes = (itens: Item[]) => {
  const meses = new Map<string, Item[]>();
  for (const item of itens) {
    const mesAno = format(parseISO(item.data), "MMMM 'de' yyyy", { locale: ptBR });
    meses.set(mesAno, [...(meses.get(mesAno) ?? []), item]);
  }
  return [...meses];
};

const ListaPorMes = ({ itens }: { itens: Item[] }) => (
  <div className="space-y-8">
    {agruparPorMes(itens).map(([mes, doMes]) => (
      <div key={mes}>
        <h3 className="text-base font-display font-bold uppercase tracking-[0.12em] mb-4 flex items-center gap-3 text-navy">
          <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-navy to-navy-light flex items-center justify-center"><CalIcon className="w-4 h-4 text-gold" /></span> {mes}
        </h3>
        <div className="space-y-3">
          {doMes.map((e) => (
            <div key={e.id} className="group bg-white rounded-xl border border-navy/10 p-4 flex items-center gap-4 hover:border-gold/60 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300">
              <div className="w-12 h-12 shrink-0 rounded-xl bg-gold/10 border border-gold/30 flex items-center justify-center font-display font-bold text-navy group-hover:bg-gold transition-colors duration-300">{format(parseISO(e.data), "dd")}</div>
              {/* No celular o selo vai para baixo do texto */}
              <div className="flex-1 min-w-0 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
                <div className="w-full sm:w-auto sm:flex-1 min-w-0">
                  <p className="font-medium text-sm [overflow-wrap:anywhere]">{e.titulo}</p>
                  {e.descricao && (
                    <p className="text-xs text-muted-foreground mt-1 [overflow-wrap:anywhere]">{e.descricao}</p>
                  )}
                </div>
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${tipoColor[e.tipo] || "bg-muted text-muted-foreground"}`}>{e.tipo}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
);

const Vazio = ({ texto }: { texto: string }) => (
  <div className="bg-white rounded-2xl border border-navy/10 p-12 text-center">
    <CalIcon className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-30" />
    <p className="text-muted-foreground">{texto}</p>
  </div>
);

// Link para assinar o calendário do LIDA (opcional). Sem ele, o cartão do Google Agenda não aparece.
const LINK_GOOGLE_AGENDA = (import.meta.env.VITE_GOOGLE_CALENDAR_URL as string | undefined)?.trim() || '';

const Calendario = () => {
  const { eventos, loading, error } = useCalendario();

  const hoje = format(new Date(), "yyyy-MM-dd");
  // Abre na primeira aba que tem conteúdo
  const abaInicial = categoriasCalendario.find((c) => eventos.some((e) => categoriaDe(e) === c.valor))?.valor ?? 'aula';

  return (
    <Layout>
      <PageHero eyebrow="Agenda" title="Calendário" subtitle="Aulas, oficinas e eventos do LIDA: o que vem por aí e o que já aconteceu." />

      <section className="section-padding bg-cream">
        <div className="container mx-auto max-w-3xl space-y-10">
          {loading ? (
            <div className="flex justify-center items-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-gold" />
            </div>
          ) : error ? (
            <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
              <p className="text-red-600">Erro ao carregar eventos do calendário.</p>
            </div>
          ) : (
            <Tabs defaultValue={abaInicial}>
              <div className="flex justify-center mb-8">
                <TabsList>
                  {categoriasCalendario.map((c) => (
                    <TabsTrigger key={c.valor} value={c.valor} className="px-4 sm:px-6">{c.rotulo}</TabsTrigger>
                  ))}
                </TabsList>
              </div>

              {categoriasCalendario.map((c) => {
                const itens = eventos.filter((e) => categoriaDe(e) === c.valor);
                const proximos = itens.filter((e) => e.data >= hoje);
                const passados = itens.filter((e) => e.data < hoje).reverse();

                return (
                  <TabsContent key={c.valor} value={c.valor} className="space-y-14">
                    {itens.length === 0 ? (
                      <Vazio texto={textoVazio[c.valor]} />
                    ) : (
                      <>
                        {proximos.length > 0 && (
                          <div>
                            <h2 className="text-2xl font-display font-bold mb-6 text-navy">Em breve</h2>
                            <ListaPorMes itens={proximos} />
                          </div>
                        )}
                        {passados.length > 0 && (
                          <div>
                            <h2 className="text-2xl font-display font-bold mb-6 text-navy">Já aconteceu</h2>
                            <ListaPorMes itens={passados} />
                          </div>
                        )}
                      </>
                    )}
                  </TabsContent>
                );
              })}
            </Tabs>
          )}

          {LINK_GOOGLE_AGENDA && (
            <div className="bg-white rounded-2xl border border-navy/10 p-8 text-center reveal">
              <h3 className="font-display font-bold text-lg mb-2 text-navy">Google Calendar</h3>
              <p className="text-sm text-muted-foreground mb-4">Adicione o calendário do LIDA ao seu Google Calendar para não perder nenhum evento.</p>
              <a href={LINK_GOOGLE_AGENDA} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-navy underline hover:text-gold-dark">
                Adicionar ao Google Calendar
              </a>
            </div>
          )}
        </div>
      </section>
    </Layout>
  );
};

export default Calendario;

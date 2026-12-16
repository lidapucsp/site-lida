import Layout from "@/components/layout/Layout";
import PageHero from "@/components/layout/PageHero";
import { Button } from "@/components/ui/button";
import { Calendar, MapPin, ExternalLink, Loader2 } from "lucide-react";
import { parseISO } from "date-fns";
import { useEventos } from "@/hooks/useEventos";
import type { Database } from "@/types/database";

type Evento = Database["public"]["Tables"]["eventos"]["Row"];

const rotuloParticipacao = {
  organizador: "Organizado pelo LIDA",
  participante: "Participação do LIDA",
  parceiro: "Parceria do LIDA",
};

const SeloParticipacao = ({ evento }: { evento: Evento }) =>
  evento.participacao_lida ? (
    <span
      className={`text-xs font-bold px-2.5 py-1 rounded-full ${
        evento.participacao_lida === "organizador" ? "text-navy bg-gold" : "text-cream bg-navy"
      }`}
    >
      {rotuloParticipacao[evento.participacao_lida]}
    </span>
  ) : null;

// parseISO lê "AAAA-MM-DD" no fuso local; new Date() mostraria o dia anterior no Brasil
const formatarData = (data: string, opcoes: Intl.DateTimeFormatOptions) =>
  parseISO(data).toLocaleDateString("pt-BR", opcoes);

const CardProximo = ({ evento: e }: { evento: Evento }) => (
  <div className={`card-light group reveal ${e.participacao_lida ? "!border-l-4 !border-l-gold" : ""}`}>
    <div className="flex flex-wrap gap-2">
      <SeloParticipacao evento={e} />
      <span className="text-xs font-bold text-gold-dark bg-gold/10 px-2.5 py-1 rounded-full">{e.tipo}</span>
    </div>
    <h3 className="text-xl font-display font-bold mt-3 mb-2 text-navy group-hover:text-gold-dark transition-colors">{e.titulo}</h3>
    <p className="text-sm text-muted-foreground mb-3">{e.descricao}</p>
    <div className="flex flex-wrap gap-4 text-sm text-muted-foreground mb-4">
      <span className="flex items-center gap-1">
        <Calendar className="w-4 h-4" /> {formatarData(e.data_evento, { day: "2-digit", month: "short", year: "numeric" })}
        {e.horario && ` · ${e.horario}`}
      </span>
      {e.local && (
        <span className="flex items-center gap-1"><MapPin className="w-4 h-4" /> {e.local}</span>
      )}
    </div>
    {e.url_inscricao ? (
      <Button variant="hero" size="sm" asChild className="btn-sweep">
        <a href={e.url_inscricao} target="_blank" rel="noopener noreferrer">Inscrever-se</a>
      </Button>
    ) : (
      <Button variant="hero" size="sm">Inscrever-se</Button>
    )}
  </div>
);

const CardPassado = ({ evento: e }: { evento: Evento }) => (
  <div className={`reveal bg-white rounded-2xl border border-navy/10 p-6 hover:border-gold/50 hover:shadow-lg transition-all duration-300 ${e.participacao_lida ? "!border-l-4 !border-l-gold" : ""}`}>
    {e.participacao_lida && (
      <div className="mb-3"><SeloParticipacao evento={e} /></div>
    )}
    <h3 className="font-bold mb-1 text-navy">{e.titulo}</h3>
    <p className="text-xs text-muted-foreground mb-2">{formatarData(e.data_evento, { month: "short", year: "numeric" })}</p>
    <p className="text-sm text-muted-foreground mb-3">{e.descricao}</p>
    {e.possui_materiais && e.url_materiais && (
      <div className="flex gap-2">
        <Button variant="outline" size="sm" asChild>
          <a href={e.url_materiais} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="w-3 h-3 mr-1" /> Acessar Materiais
          </a>
        </Button>
      </div>
    )}
  </div>
);

const Titulo = ({ eyebrow, titulo }: { eyebrow: string; titulo: string }) => (
  <div className="mb-10 reveal">
    <span className="eyebrow eyebrow-light mb-4">{eyebrow}</span>
    <h2 className="section-title text-navy">{titulo}</h2>
  </div>
);

const Eventos = () => {
  const { eventos: agendados, loading: loadingAgendados } = useEventos({ status: 'agendado' });
  const { eventos: realizados, loading: loadingRealizados } = useEventos({ status: 'realizado' });

  const loading = loadingAgendados || loadingRealizados;

  // Sem nenhum evento classificado, a página mostra uma lista só (sem divisão)
  const doLida = [...agendados, ...realizados].filter((e) => e.participacao_lida);
  const temDestaque = doLida.length > 0;
  const proximos = agendados.filter((e) => !e.participacao_lida);
  const passados = realizados.filter((e) => !e.participacao_lida);
  // Com destaque, subseções vazias são omitidas
  const mostrarProximos = !temDestaque || proximos.length > 0;
  const mostrarPassados = !temDestaque || passados.length > 0;

  return (
    <Layout>
      <PageHero eyebrow="Agenda" title="Eventos e atividades" subtitle="Seminários, workshops, palestras e outras atividades ligadas ao LIDA." />

      {loading ? (
        <section className="section-padding bg-cream">
          <div className="flex justify-center items-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-gold" />
          </div>
        </section>
      ) : (
        <>
          {temDestaque && (
            <section className="section-padding bg-white">
              <div className="container mx-auto max-w-4xl">
                <Titulo eyebrow="Em destaque" titulo="Com o LIDA" />
                <div className="space-y-5 reveal-grid">
                  {doLida.map((e) =>
                    e.status === 'realizado'
                      ? <CardPassado key={e.id} evento={e} />
                      : <CardProximo key={e.id} evento={e} />
                  )}
                </div>
              </div>
            </section>
          )}

          {(mostrarProximos || mostrarPassados) && (
            <section className="section-padding bg-cream">
              <div className="container mx-auto max-w-4xl space-y-24">
                {mostrarProximos && (
                  <div>
                    <Titulo eyebrow={temDestaque ? "Eventos gerais" : "Agenda"} titulo="Próximos Eventos" />
                    <div className="space-y-5 reveal-grid">
                      {proximos.length === 0 ? (
                        <p className="text-center text-muted-foreground py-10">Nenhum evento agendado no momento.</p>
                      ) : (
                        proximos.map((e) => <CardProximo key={e.id} evento={e} />)
                      )}
                    </div>
                  </div>
                )}

                {mostrarPassados && (
                  <div>
                    <Titulo eyebrow={temDestaque ? "Eventos gerais" : "Histórico"} titulo="Eventos Passados" />
                    <div className="space-y-4 reveal-grid">
                      {passados.length === 0 ? (
                        <p className="text-center text-muted-foreground py-10">Nenhum evento realizado ainda.</p>
                      ) : (
                        passados.map((e) => <CardPassado key={e.id} evento={e} />)
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </Layout>
  );
};

export default Eventos;

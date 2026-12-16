import { useState } from "react";
import { parseISO } from "date-fns";
import Layout from "@/components/layout/Layout";
import PageHero from "@/components/layout/PageHero";
import { Button } from "@/components/ui/button";
import { FileText, Download, Loader2 } from "lucide-react";
import { usePublicacoes } from "@/hooks/usePublicacoes";

const Publicacoes = () => {
  const [eixo, setEixo] = useState("Todos");
  const [ano, setAno] = useState("Todos");
  const [showCitacao, setShowCitacao] = useState<string | null>(null);

  const { publicacoes, loading, error } = usePublicacoes({ eixo, ano });

  // Extrair eixos e anos únicos dos dados
  const eixosFilter = ["Todos", ...new Set(publicacoes.map((p) => p.eixo_nome).filter(Boolean))];
  const anosFilter = ["Todos", ...new Set(publicacoes.map((p) => String(p.ano)))];

  if (error) {
    return (
      <Layout>
        <section className="section-padding">
          <div className="container mx-auto max-w-3xl text-center">
            <p className="text-red-500">Erro ao carregar publicações: {error.message}</p>
          </div>
        </section>
      </Layout>
    );
  }

  return (
    <Layout>
      <PageHero eyebrow="Produção intelectual" title="Publicações" subtitle="Produção intelectual do LIDA: artigos, notas técnicas, relatórios e guias." />

      <section className="section-padding bg-cream">
        <div className="container mx-auto max-w-5xl">
          <div className="flex flex-wrap gap-4 mb-10 p-5 rounded-2xl bg-white border border-navy/10 shadow-sm reveal">
            <div>
              <label className="text-xs font-bold uppercase tracking-[0.15em] text-gold-dark mb-1.5 block">Eixo</label>
              <select value={eixo} onChange={(e) => setEixo(e.target.value)} className="rounded-lg border border-navy/15 bg-cream px-3 py-2 text-sm focus:outline-none focus:border-gold focus:ring-2 focus:ring-gold/20 transition-all">
                {eixosFilter.map((e) => <option key={e}>{e}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold uppercase tracking-[0.15em] text-gold-dark mb-1.5 block">Ano</label>
              <select value={ano} onChange={(e) => setAno(e.target.value)} className="rounded-lg border border-navy/15 bg-cream px-3 py-2 text-sm focus:outline-none focus:border-gold focus:ring-2 focus:ring-gold/20 transition-all">
                {anosFilter.map((a) => <option key={a}>{a}</option>)}
              </select>
            </div>
          </div>

          <div className="space-y-5 reveal-grid">
            {loading ? (
              <div className="flex justify-center items-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-gold" />
              </div>
            ) : publicacoes.length === 0 ? (
              <p className="text-center text-muted-foreground py-10">Nenhuma publicação encontrada.</p>
            ) : (
              publicacoes.map((p) => {
                const dataFormatada = parseISO(p.data_publicacao).toLocaleDateString('pt-BR', { 
                  year: 'numeric', 
                  month: '2-digit' 
                });
                return (
                  <div key={p.id} className="card-light group reveal">
                    <div className="flex items-center gap-2 mb-3">
                      <FileText className="w-4 h-4 text-gold" />
                      <span className="text-xs font-bold text-gold-dark bg-gold/10 px-2.5 py-0.5 rounded-full">{p.tipo}</span>
                      <span className="text-xs text-muted-foreground">{dataFormatada}</span>
                    </div>
                    <h2 className="text-xl font-display font-bold mb-1 text-navy group-hover:text-gold-dark transition-colors">{p.titulo}</h2>
                    <p className="text-sm text-muted-foreground mb-2">{p.autores}</p>
                    <p className="text-sm text-muted-foreground mb-4">{p.resumo}</p>
                    <div className="flex flex-wrap gap-2">
                      {p.arquivo_url && (
                        <Button variant="outline" size="sm" asChild>
                          <a href={p.arquivo_url} target="_blank" rel="noopener noreferrer">
                            <Download className="w-3 h-3 mr-1" /> Baixar PDF
                          </a>
                        </Button>
                      )}
                      {p.citacao?.trim() && (
                        <Button variant="ghost" size="sm" onClick={() => setShowCitacao(showCitacao === p.id ? null : p.id)}>
                          Citação sugerida
                        </Button>
                      )}
                    </div>
                    {showCitacao === p.id && (
                      <div className="mt-3 p-4 bg-cream border-l-4 border-gold rounded-md text-xs text-muted-foreground font-mono">
                        {p.citacao}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default Publicacoes;

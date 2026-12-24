import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ScrollToTop } from "@/components/ScrollToTop";
import Index from "./pages/Index";
import Sobre from "./pages/Sobre";
import Eixos from "./pages/Eixos";
import Publicacoes from "./pages/Publicacoes";
import Eventos from "./pages/Eventos";
import ProcessoSeletivo from "./pages/ProcessoSeletivo";
import Calendario from "./pages/Calendario";
import Contato from "./pages/Contato";
import Links from "./pages/Links";
import Conceitos from "./pages/Conceitos";
import Privacidade from "./pages/Privacidade";
import Cookies from "./pages/Cookies";
import Termos from "./pages/Termos";
import Login from "./pages/Login";
import EsqueciSenha from "./pages/EsqueciSenha";
import RedefinirSenha from "./pages/RedefinirSenha";
import Admin from "./pages/Admin";
import GerenciarTarefas from "./pages/GerenciarTarefas";
import GerenciarContatos from "./pages/GerenciarContatos";
import GerenciarEcossistema from "./pages/GerenciarEcossistema";
import AreaMembros from "./pages/AreaMembros";
import NotFound from "./pages/NotFound";

// Sistema interno novo: carregado só quando acessado.
const Quadro = lazy(() => import("./pages/quadro/Quadro"));
const Pessoas = lazy(() => import("./pages/quadro/Pessoas"));
const Presenca = lazy(() => import("./pages/Presenca"));
const TermosAdesao = lazy(() => import("./pages/TermosAdesao"));
const Turmas = lazy(() => import("./pages/Turmas"));
const Historico = lazy(() => import("./pages/Historico"));
const VerificarCertificado = lazy(() => import("./pages/VerificarCertificado"));
const ReunioesInternas = lazy(() => import("./pages/reunioes/ReunioesInternas"));
const ReuniaoDetalhe = lazy(() => import("./pages/reunioes/ReuniaoDetalhe"));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/sobre" element={<Sobre />} />
          <Route path="/eixos" element={<Eixos />} />
          <Route path="/publicacoes" element={<Publicacoes />} />
          <Route path="/eventos" element={<Eventos />} />
          <Route path="/processo-seletivo" element={<ProcessoSeletivo />} />
          <Route path="/calendario" element={<Calendario />} />
          <Route path="/contato" element={<Contato />} />
          <Route path="/links" element={<Links />} />
          <Route path="/conceitos" element={<Conceitos />} />
          <Route path="/privacidade" element={<Privacidade />} />
          <Route path="/cookies" element={<Cookies />} />
          <Route path="/termos" element={<Termos />} />
          <Route path="/verificar/:codigo" element={<Suspense fallback={null}><VerificarCertificado /></Suspense>} />
          <Route path="/login" element={<Login />} />
          <Route path="/esqueci-senha" element={<EsqueciSenha />} />
          <Route path="/redefinir-senha" element={<RedefinirSenha />} />
          <Route 
            path="/admin" 
            element={
              <ProtectedRoute requirePainel>
                <Admin />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/admin/tarefas" 
            element={
              <ProtectedRoute requireAdmin>
                <GerenciarTarefas />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/admin/contatos" 
            element={
              <ProtectedRoute requireAdmin>
                <GerenciarContatos />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/admin/ecossistema" 
            element={
              <ProtectedRoute requireAdmin>
                <GerenciarEcossistema />
              </ProtectedRoute>
            } 
          />
          <Route 
            path="/membros" 
            element={
              <ProtectedRoute>
                <AreaMembros />
              </ProtectedRoute>
            } 
          />
          <Route
            path="/membros/historico"
            element={
              <ProtectedRoute>
                <Suspense fallback={null}>
                  <Historico />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/quadro"
            element={
              <ProtectedRoute>
                <Suspense fallback={null}>
                  <Quadro />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/quadro/pessoas"
            element={
              <ProtectedRoute>
                <Suspense fallback={null}>
                  <Pessoas />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/reunioes-internas"
            element={
              <ProtectedRoute>
                <Suspense fallback={null}>
                  <ReunioesInternas />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/reunioes-internas/:id"
            element={
              <ProtectedRoute>
                <Suspense fallback={null}>
                  <ReuniaoDetalhe />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/presenca"
            element={
              <ProtectedRoute>
                <Suspense fallback={null}>
                  <Presenca />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/termos-de-adesao"
            element={
              <ProtectedRoute>
                <Suspense fallback={null}>
                  <TermosAdesao />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route
            path="/turmas"
            element={
              <ProtectedRoute>
                <Suspense fallback={null}>
                  <Turmas />
                </Suspense>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

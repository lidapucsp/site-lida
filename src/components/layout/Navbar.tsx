import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Menu, X, User } from "lucide-react";
import { Button } from "@/components/ui/button";

const navLinks = [
  { label: "Início", path: "/" },
  { label: "Sobre", path: "/sobre" },
  { label: "Eixos", path: "/eixos" },
  { label: "Publicações", path: "/publicacoes" },
  { label: "Eventos e atividades", path: "/eventos" },
  { label: "Seletivo", path: "/processo-seletivo" },
  { label: "Calendário", path: "/calendario" },
  { label: "Conceitos", path: "/conceitos" },
  { label: "Contato", path: "/contato" },
];

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const location = useLocation();

  return (
    <header className={`fixed top-0 left-0 right-0 ${open ? "z-[60] xl:z-50" : "z-50"} bg-navy-deep/80 backdrop-blur-xl border-b border-gold/15 shadow-xl`}>
      <div className="container mx-auto flex items-center justify-between h-20 px-4">
        <Link to="/" className="flex items-center group">
          <img 
            src="/LIDA-logo-branco.PNG" 
            alt="LIDA Logo" 
            className="h-12 w-auto object-contain group-hover:scale-105 transition-transform duration-300" 
          />
        </Link>

        {/* Desktop */}
        <nav className="hidden xl:flex items-center gap-0.5 2xl:gap-1">
          {navLinks.map((l) => (
            <Link
              key={l.path}
              to={l.path}
              className={`relative whitespace-nowrap px-2 py-2.5 text-xs font-semibold uppercase tracking-wide transition-colors duration-300 2xl:px-2.5 2xl:text-[13px] after:absolute after:left-2 after:right-2 after:bottom-1 after:h-0.5 after:rounded-full after:bg-gold after:origin-left after:transition-transform after:duration-300 ${
                location.pathname === l.path
                  ? "text-gold after:scale-x-100"
                  : "text-primary-foreground/75 hover:text-gold after:scale-x-0 hover:after:scale-x-100"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <Button variant="hero" size="sm" className="hidden xl:inline-flex shadow-lg shadow-gold/20" asChild>
          <Link to="/membros">
            <User className="w-4 h-4 mr-2" />
            Área de Membros
          </Link>
        </Button>

        {/* Mobile toggle */}
        <button
          onClick={() => setOpen(!open)}
          className="xl:hidden text-primary-foreground p-2 hover:bg-primary-foreground/10 rounded-lg transition-colors"
          aria-label="Menu"
        >
          {open ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile menu */}
      {open && (
        <nav className="xl:hidden max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain glass-dark border-t border-gold/10 animate-fade-in shadow-2xl">
          <div className="container mx-auto px-4 py-6 flex flex-col gap-2">
            {navLinks.map((l) => (
              <Link
                key={l.path}
                to={l.path}
                onClick={() => setOpen(false)}
                className={`px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                  location.pathname === l.path
                    ? "text-gold bg-gold/10 shadow-lg"
                    : "text-primary-foreground/80 hover:bg-primary-foreground/5"
                }`}
              >
                {l.label}
              </Link>
            ))}
            <Button variant="hero" size="sm" className="mt-3 shadow-lg shadow-gold/20" asChild>
              <Link to="/membros" onClick={() => setOpen(false)}>
                <User className="w-4 h-4 mr-2" />
                Área de Membros
              </Link>
            </Button>
          </div>
        </nav>
      )}
    </header>
  );
};

export default Navbar;

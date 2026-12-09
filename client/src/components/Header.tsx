import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Menu, X, Phone, Mail, MapPin, Sparkles } from "lucide-react";
import { useQuote } from "@/hooks/use-quote";
import { useConfig } from "@/hooks/use-config";
import { API_URL } from "@/lib/api";
import { Link, useLocation } from "react-router-dom";

const navItems = [
  { label: "Accueil", href: "/" },
  { label: "Services", href: "/#services" },
  { label: "Projets", href: "/#projects" },
  { label: "À Propos", href: "/#about" },
  { label: "Opportunités", href: "/opportunites" },
  { label: "Blog", href: "/blog" },
  { label: "Contact", href: "/#contact" },
];

const Header = () => {
  const { config } = useConfig();
  const { openQuote } = useQuote();
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();

  const phone = config?.branding?.phone || "+257 79 92 88 64";
  const email = config?.branding?.email || "kandekedonald@gmail.com";
  const address = config?.branding?.address || "Bujumbura, Burundi";
  const brandName = config?.branding?.name || "Kora Agency";

  return (
    <header className="sticky top-0 z-50 w-full shadow-sm">
      <div className="bg-slate-900 text-slate-300 text-xs py-2 px-4 md:px-8 border-b border-slate-800 hidden sm:block">
        <div className="container mx-auto flex justify-between items-center max-w-7xl">
          <div className="flex items-center gap-6">
            <a href={`tel:${phone.replace(/\s+/g, "")}`} className="flex items-center gap-1.5 hover:text-amber-400 transition-colors">
              <Phone className="w-3.5 h-3.5 text-amber-400" />
              {phone}
            </a>
            <a href={`mailto:${email}`} className="flex items-center gap-1.5 hover:text-amber-400 transition-colors">
              <Mail className="w-3.5 h-3.5 text-amber-400" />
              {email}
            </a>
            <span className="flex items-center gap-1.5 text-slate-400">
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              {address}
            </span>
          </div>
          <div className="text-[11px] font-semibold tracking-wider uppercase text-slate-400">
            <span className="text-amber-400 font-bold">● Devis & audits ouverts</span>
          </div>
        </div>
      </div>

      <nav className="bg-white/95 backdrop-blur-md border-b border-slate-200/90">
        <div className="container mx-auto px-4 md:px-8 py-3 flex items-center justify-between max-w-7xl">
          <Link to="/admin" className="flex items-center gap-2.5 hover:opacity-95 transition-opacity py-1" aria-label="Ouvrir l'administration">
            {config?.branding?.logoPath && (
              <img
                src={config.branding.logoPath.startsWith("http") ? config.branding.logoPath : `${API_URL}${config.branding.logoPath}`}
                alt={brandName}
                className="h-9 sm:h-10 w-auto object-contain"
              />
            )}
            <span className="font-display font-extrabold text-lg sm:text-xl text-slate-900 tracking-tight">
              {brandName}
            </span>
          </Link>

          <div className="hidden lg:flex items-center gap-7">
            {navItems.map((item) => {
              const isActive = location.pathname === item.href || (item.href === "/" && location.pathname === "/");
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className={`relative font-body text-xs font-bold uppercase tracking-wider transition-all duration-200 py-2 ${
                    isActive
                      ? "text-blue-900 font-extrabold after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-amber-500 after:rounded-full"
                      : "text-slate-600 hover:text-blue-900 hover:after:absolute hover:after:bottom-0 hover:after:left-0 hover:after:right-0 hover:after:h-0.5 hover:after:bg-amber-400"
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </div>

          <div className="hidden md:flex items-center gap-3">
            <Button
              variant="cta"
              size="sm"
              className="font-bold tracking-wide rounded-xl uppercase text-xs gap-2 shadow-md"
              onClick={() => openQuote()}
            >
              <Sparkles className="w-4 h-4 text-amber-200" />
              Demander un Devis
            </Button>
          </div>

          <button
            className="lg:hidden p-2.5 rounded-xl text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
            onClick={() => setIsOpen(!isOpen)}
            aria-label="Menu"
          >
            {isOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {isOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-6 py-5 space-y-3 shadow-xl animate-in slide-in-from-top-2">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setIsOpen(false)}
                className="block font-body font-bold text-slate-700 hover:text-blue-900 py-2.5 border-b border-slate-100 text-sm uppercase tracking-wider"
              >
                {item.label}
              </a>
            ))}
            <Button
              variant="cta"
              size="sm"
              className="w-full mt-2 font-bold rounded-xl uppercase text-xs"
              onClick={() => {
                setIsOpen(false);
                openQuote();
              }}
            >
              Demander un Devis
            </Button>
          </div>
        )}
      </nav>
    </header>
  );
};

export default Header;

import { Heart } from "lucide-react";
import { useQuote } from "@/hooks/use-quote";
import { useConfig } from "@/hooks/use-config";
import { API_URL } from "@/lib/api";

const Footer = () => {
  const { openQuote } = useQuote();
  const { config } = useConfig();
  const brandName = config?.branding?.name || "Kora Agency";

  return (
    <footer className="bg-slate-900 text-slate-300 py-12 border-t border-slate-800">
      <div className="container mx-auto px-4 md:px-8 max-w-7xl">
        <div className="grid sm:grid-cols-3 gap-8 text-center sm:text-left">
          <div className="sm:col-span-1 flex flex-col items-center sm:items-start">
            <div className="flex items-center gap-2.5 mb-3">
              {config?.branding?.logoPath && (
                <img
                  src={config.branding.logoPath.startsWith("http") ? config.branding.logoPath : `${API_URL}${config.branding.logoPath}`}
                  alt={brandName}
                  className="h-9 w-auto object-contain"
                />
              )}
              <h3 className="font-display font-extrabold text-xl text-white">
                {brandName}
              </h3>
            </div>
            <p className="font-body text-sm text-slate-400 max-w-xs">
              {config?.branding?.description || "Communication, tech et solutions digitales"}
            </p>
          </div>

          <div>
            <h4 className="font-display font-semibold text-sm uppercase tracking-wider mb-3 text-amber-400">Contact</h4>
            <ul className="space-y-2 font-body text-sm text-slate-400">
              {config?.branding?.email && (
                <li>
                  <a href={`mailto:${config.branding.email}`} className="hover:text-amber-400 transition-colors">
                    {config.branding.email}
                  </a>
                </li>
              )}
              {config?.branding?.phone && (
                <li>
                  <a href={`tel:${config.branding.phone.replace(/\s+/g, "")}`} className="hover:text-amber-400 transition-colors">
                    {config.branding.phone}
                  </a>
                </li>
              )}
              {config?.branding?.address && <li>{config.branding.address}</li>}
            </ul>
          </div>

          <div>
            <h4 className="font-display font-semibold text-sm uppercase tracking-wider mb-3 text-amber-400">Navigation</h4>
            <ul className="space-y-2 font-body text-sm text-slate-400">
              <li><a href="/" className="hover:text-amber-400 transition-colors">Accueil</a></li>
              <li><a href="/#services" className="hover:text-amber-400 transition-colors">Nos Services</a></li>
              <li><button onClick={() => openQuote()} className="hover:text-amber-400 transition-colors text-left">Obtenir un Devis</button></li>
              <li><a href="/#about" className="hover:text-amber-400 transition-colors">À Propos</a></li>
              <li><a href="/#contact" className="hover:text-amber-400 transition-colors">Contact</a></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 mt-10 pt-6 flex items-center justify-center gap-1.5 font-body text-xs text-slate-500">
          <span>Fait avec</span>
          <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
          <span>pour {brandName} © {new Date().getFullYear()}</span>
        </div>
      </div>
    </footer>
  );
};

export default Footer;

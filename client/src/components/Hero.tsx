import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Award, ArrowRight, ChevronLeft, ChevronRight, Rocket, Zap, BarChart3 } from "lucide-react";
import { useConfig } from "@/hooks/use-config";
import { useQuote } from "@/hooks/use-quote";
import { API_URL, getMediaUrl, extractBlogImage } from "@/lib/api";
import axios from "axios";

const defaultCarousel = [
  {
    url: "/media/communication-digitale.png",
    caption: "Stratégie digitale & croissance",
    badge: "Marketing",
    link: "/blog",
  },
  {
    url: "/media/projet-umurerwa.png",
    caption: "Plateformes Web & SaaS d'entreprise",
    badge: "Ingénierie Web",
    link: "/blog",
  },
  {
    url: "/media/kukasoko-banner.png",
    caption: "E-Commerce & Paiements Mobiles (AfriPay)",
    badge: "Fintech",
    link: "/blog",
  },
  {
    url: "/media/agashop-mobile.png",
    caption: "Applications Mobiles Android Natives & Hybrides",
    badge: "Mobile",
    link: "/blog",
  },
];

const Hero = () => {
  const { config, loading } = useConfig();
  const { openQuote } = useQuote();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [blogs, setBlogs] = useState<any[]>([]);

  useEffect(() => {
    const fetchBlogs = async () => {
      try {
        const { data } = await axios.get(`${API_URL}/api/blogs`);
        if (Array.isArray(data) && data.length > 0) {
          setBlogs(data);
        }
      } catch (err) {
        console.error("Erreur chargement blogs dans Hero:", err);
      }
    };
    fetchBlogs();
  }, []);

  const hero = config?.hero || {
    badge: "Kora Agency",
    title: "KORA AGENCY Des idées qui deviennent des solutions",
    description: "Solutions innovantes de marketing digital et automatisation IA au Burundi.",
    stats: [],
    imagePath: "",
  };

  const stats = Array.isArray(hero.stats) ? hero.stats : [];

  // Carrousel connecté dynamiquement à 100% sur les vrais articles de blog
  const carouselItems = blogs.length > 0
    ? blogs.map((blog) => {
        const extractedImg = extractBlogImage(blog.content);
        const service = config?.services?.items?.find((s: any) => s.id === blog.serviceId || s.id === blog.slug);
        const finalImg = extractedImg || blog.image || service?.imagePath || "/media/communication-digitale.png";
        
        return {
          url: getMediaUrl(finalImg),
          caption: blog.title,
          badge: blog.tags?.[0] || service?.category || "Article & Expertise",
          link: `/blog/${blog.slug || blog.serviceId || blog.id}`,
        };
      })
    : defaultCarousel.map((item) => ({
        ...item,
        url: getMediaUrl(item.url),
      }));

  useEffect(() => {
    if (carouselItems.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % carouselItems.length);
    }, 4500);
    return () => clearInterval(interval);
  }, [carouselItems.length]);

  if (loading || !config) {
    return <div className="min-h-[70vh] bg-gradient-to-b from-slate-50 via-white to-slate-100" />;
  }

  return (
    <section
      id="accueil"
      className="relative overflow-hidden bg-gradient-to-b from-slate-50 via-white to-slate-100 py-12 md:py-20 border-b border-slate-200/60"
    >
      <div className="container mx-auto px-4 md:px-8 max-w-7xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 text-left">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-900/10 text-blue-900 font-body font-bold text-xs uppercase tracking-wider">
              <Award className="w-4 h-4 text-blue-700" />
              <span>{hero.badge || "Agence digitale & IA"}</span>
            </div>

            <h1 className="font-display font-extrabold leading-tight text-slate-900 text-3xl sm:text-4xl lg:text-5xl">
              {hero.title}
            </h1>

            <p className="text-slate-600 font-body leading-relaxed text-base md:text-lg max-w-xl">
              {hero.description}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a
                href="#services"
                className="inline-flex items-center gap-3 bg-blue-900 hover:bg-blue-800 text-white font-body font-bold px-8 py-4 rounded-2xl text-base transition-all shadow-md hover:shadow-lg"
              >
                Nos Services <ArrowRight className="w-5 h-5 text-amber-300" />
              </a>
              <button
                type="button"
                onClick={openQuote}
                className="inline-flex items-center gap-2 bg-slate-200/80 hover:bg-slate-300/80 text-slate-800 font-body font-bold px-6 py-4 rounded-2xl text-base transition-all"
              >
                Demander un Devis
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-200">
              {stats.length > 0 ? (
                stats.slice(0, 3).map((stat: { value?: string; label?: string }) => (
                  <div key={stat.label} className="space-y-1">
                    <p className="font-display font-extrabold text-2xl text-blue-900">{stat.value}</p>
                    <p className="font-body text-xs font-bold text-slate-600 uppercase tracking-wider">{stat.label}</p>
                  </div>
                ))
              ) : (
                <>
                  <div className="flex items-center gap-2.5">
                    <Rocket className="w-5 h-5 text-blue-800 shrink-0" />
                    <span className="font-body text-xs font-bold text-slate-700">Croissance digitale</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Zap className="w-5 h-5 text-indigo-700 shrink-0" />
                    <span className="font-body text-xs font-bold text-slate-700">Automation IA</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <BarChart3 className="w-5 h-5 text-emerald-700 shrink-0" />
                    <span className="font-body text-xs font-bold text-slate-700">Data & résultats</span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 relative">
            <div className="relative rounded-3xl overflow-hidden shadow-2xl border-4 border-white aspect-[4/3] group bg-slate-900">
              {carouselItems.map((item, idx) => (
                <Link
                  key={idx}
                  to={item.link}
                  className={`absolute inset-0 transition-opacity duration-1000 ease-in-out block ${
                    idx === currentIndex ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
                  }`}
                >
                  <img src={item.url} alt={item.caption} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent flex flex-col justify-end p-6 md:p-8 text-white">
                    <span className="inline-block bg-blue-900 text-amber-300 text-xs font-body font-bold px-3.5 py-1 rounded-full w-max mb-2.5 uppercase tracking-wider shadow-sm">
                      {item.badge}
                    </span>
                    <h3 className="font-display text-xl md:text-2xl font-bold leading-snug hover:text-amber-300 transition-colors">
                      {item.caption}
                    </h3>
                  </div>
                </Link>
              ))}

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setCurrentIndex((prev) => (prev - 1 + carouselItems.length) % carouselItems.length);
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 z-20 bg-white/90 hover:bg-white text-slate-900 p-2.5 rounded-full shadow-lg backdrop-blur-sm transition-all"
                aria-label="Précédent"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setCurrentIndex((prev) => (prev + 1) % carouselItems.length);
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 z-20 bg-white/90 hover:bg-white text-slate-900 p-2.5 rounded-full shadow-lg backdrop-blur-sm transition-all"
                aria-label="Suivant"
              >
                <ChevronRight className="w-6 h-6" />
              </button>

              <div className="absolute bottom-4 right-6 z-20 flex gap-2">
                {carouselItems.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setCurrentIndex(idx);
                    }}
                    className={`h-2 rounded-full transition-all ${
                      idx === currentIndex ? "w-8 bg-amber-400" : "w-2 bg-white/60"
                    }`}
                    aria-label={`Slide ${idx + 1}`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;

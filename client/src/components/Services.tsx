import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Brain, Cog, Lightbulb, Palette, MessageSquare,
  Calendar, Hash, Smartphone, MapPin, Home,
  Video, Rocket, Zap, FileText, Settings, ChevronRight,
  Share2, Globe, Store, BarChart3, Package
} from "lucide-react";
import { useConfig } from "@/hooks/use-config";
import { useQuote } from "@/hooks/use-quote";
import { API_URL, getMediaUrl, extractBlogImage } from "@/lib/api";
import axios from "axios";

const IconMap: Record<string, any> = {
  Brain, Cog, Lightbulb, Palette, MessageSquare,
  Calendar, Hash, Smartphone, MapPin, Home,
  Video, Rocket, Zap, FileText, Settings,
  Share2, Globe, Store, BarChart3, Package
};

const Services = () => {
  const { config, loading } = useConfig();
  const { openQuote } = useQuote();
  const [blogs, setBlogs] = useState<any[]>([]);

  useEffect(() => {
    const fetchBlogs = async () => {
      try {
        const { data } = await axios.get(`${API_URL}/api/blogs`);
        if (Array.isArray(data)) {
          setBlogs(data);
        }
      } catch (e) {
        console.error("Erreur chargement blogs dans Services:", e);
      }
    };
    fetchBlogs();
  }, []);

  if (loading || !config) return null;

  const { services = {
    title: "Nos Services",
    subtitle: "Kora Agency",
    description: "Chargement des services...",
    items: []
  } } = config;

  const serviceItems = Array.isArray(services.items) ? services.items : [];

  return (
    <section id="services" className="relative overflow-hidden py-16 md:py-24 bg-section-alt">
      <div className="container mx-auto px-4 md:px-8 max-w-7xl relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-14"
        >
          <span className="text-amber-800 font-body font-bold text-xs uppercase tracking-widest bg-amber-500/10 border border-amber-500/20 px-4 py-1.5 rounded-full inline-block mb-3">
            {services.subtitle}
          </span>
          <h2 className="font-display font-extrabold text-3xl md:text-5xl text-slate-900 mt-2">{services.title}</h2>
          <p className="font-body text-slate-600 mt-4 max-w-2xl mx-auto text-lg">
            {services.description}
          </p>
        </motion.div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
          {serviceItems.map((service: any, i: number) => {
            const Icon = IconMap[service.icon] || Brain;
            const isPremium = service.price >= 1000000;
            const sId = service.id || `service-${i}`;

            const dedicatedBlog = blogs.find((b: any) => b.slug === sId || b.serviceId === sId);
            const dedicatedImg = extractBlogImage(dedicatedBlog?.content);

            let extractedBlogImg: string | null = dedicatedImg;
            if (!extractedBlogImg) {
              const matchingBlogs = blogs.filter((b: any) => b.serviceId === sId || b.slug === sId);
              for (const b of matchingBlogs) {
                const img = extractBlogImage(b.content);
                if (img) {
                  extractedBlogImg = img;
                  break;
                }
              }
            }

            const articleImageUrl = service.imagePath || extractedBlogImg || null;

            return (
              <motion.div
                key={sId}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.05 }}
                className={`bg-white rounded-3xl p-6 md:p-8 transition-all duration-500 group relative overflow-hidden flex flex-col border shadow-sm hover:shadow-xl hover:-translate-y-1 ${
                  isPremium ? "border-amber-400/50 ring-1 ring-amber-400/20" : "border-slate-200 hover:border-blue-900/20"
                }`}
              >
                {isPremium && (
                  <div className="absolute top-0 right-0 bg-blue-900 text-amber-300 text-[10px] font-bold px-3 py-1 rounded-bl-xl uppercase tracking-tighter">
                    Recommandé
                  </div>
                )}

                <Link to={`/blog/${sId}`} className="relative z-10 flex-grow block">
                  {articleImageUrl ? (
                    <div className="w-full h-40 rounded-2xl overflow-hidden mb-6 group-hover:scale-[1.02] transition-transform duration-300 shadow-md">
                      <img
                        src={getMediaUrl(articleImageUrl)}
                        alt={service.title}
                        className="w-full h-full object-cover"
                        onError={(event) => {
                          const fallbackImage = extractedBlogImg && articleImageUrl !== extractedBlogImg
                            ? getMediaUrl(extractedBlogImg)
                            : '';
                          if (fallbackImage && event.currentTarget.src !== fallbackImage) {
                            event.currentTarget.src = fallbackImage;
                          } else {
                            event.currentTarget.style.display = 'none';
                          }
                        }}
                      />
                    </div>
                  ) : (
                    <div className={`w-14 h-14 rounded-2xl ${isPremium ? "bg-amber-500/15" : "bg-blue-900/10"} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform duration-300`}>
                      <Icon className={isPremium ? "text-amber-600" : "text-blue-800"} size={28} />
                    </div>
                  )}
                  <h3 className="font-display font-bold text-xl text-slate-900 mb-3 group-hover:text-blue-800 transition-colors flex items-center gap-2">
                    {service.title}
                    <ChevronRight size={18} className="opacity-0 group-hover:opacity-100 transition-all -translate-x-2 group-hover:translate-x-0 text-amber-500" />
                  </h3>
                  <p className="font-body text-sm text-slate-600 leading-relaxed mb-6">{service.description}</p>
                </Link>

                <div className="relative z-10 mt-auto pt-6 border-t border-slate-100">
                  <button
                    onClick={() => openQuote(sId)}
                    className={`w-full py-3.5 rounded-2xl font-body font-bold text-sm transition-all ${
                      isPremium
                        ? "bg-blue-900 text-white hover:bg-blue-800 shadow-md"
                        : "bg-slate-100 text-slate-800 hover:bg-slate-200"
                    }`}
                  >
                    {Number(service.price) > 0 ? "Demander l'expertise" : "Demander un devis"}
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default Services;

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Clock, Tag, ArrowRight, BookOpen, Sparkles } from "lucide-react";
import axios from "axios";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { useConfig } from "@/hooks/use-config";
import { API_URL, getMediaUrl, extractBlogImage } from "@/lib/api";

const BlogList = () => {
  const { config } = useConfig();
  const [blogs, setBlogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    window.scrollTo(0, 0);
    const fetchBlogs = async () => {
      try {
        const { data } = await axios.get(`${API_URL}/api/blogs`);
        setBlogs(data);
      } catch (err) {
        console.error("Erreur chargement des blogs:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchBlogs();
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between pb-12">
      <Header />

        <main className="w-full max-w-7xl mx-auto pb-16 sm:pb-20 px-4 sm:px-6 lg:px-8 py-8 sm:py-16 overflow-hidden">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-10 sm:mb-16"
        >
          <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 font-body font-bold text-amber-800 text-xs tracking-widest uppercase mb-4">
            <BookOpen size={14} /> Kora Agency Insights
          </span>
          <h1 className="font-display font-extrabold text-3xl sm:text-5xl text-slate-900 mt-3 leading-tight break-words">
            Blog & Expertises Digitales
          </h1>
          <p className="font-body text-slate-600 mt-4 max-w-2xl mx-auto text-sm sm:text-base leading-relaxed px-1">
            Découvrez nos derniers articles, études de cas et guides sur l'Intelligence Artificielle, le développement mobile, la communication et la data au Burundi.
          </p>
        </motion.div>

        {loading ? (
          <div className="flex justify-center items-center py-20">
            <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
          </div>
        ) : blogs.length === 0 ? (
          <div className="text-center py-16 border border-dashed border-slate-200 rounded-3xl bg-white/50 shadow-sm">
            <p className="text-slate-500 font-bold">Aucun article publié pour le moment.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6 lg:gap-8">
            {blogs.map((blog) => {
              // Extraction intelligente de la 1ère image (Markdown custom, Markdown standard ou HTML)
              const imageInContent = extractBlogImage(blog.content);
              
              // Fallback sur l'image du service associé si l'article n'a pas d'image dans son texte
              const service = config?.services?.items?.find((s: any) => s.id === blog.serviceId || s.id === blog.slug);
              const imageUrl = imageInContent || service?.imagePath || null;
              const tagsArray = Array.isArray(blog.tags) ? blog.tags : (typeof blog.tags === 'string' ? blog.tags.split(',') : []);

              return (
                <motion.article
                  key={blog.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  className="w-full min-w-0 rounded-3xl border border-slate-200/80 bg-white shadow-sm hover:shadow-xl hover:border-primary/40 transition-all duration-300 overflow-hidden flex flex-col group"
                >
                  <div className="relative aspect-video overflow-hidden bg-slate-100">
                    {imageUrl ? (
                      <img
                        src={getMediaUrl(imageUrl)}
                        alt={blog.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                        onError={(event) => { event.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-100 via-slate-200 to-slate-300 flex items-center justify-center">
                        <span className="text-4xl opacity-40">📝</span>
                      </div>
                    )}
                  </div>

                  <div className="p-4 sm:p-7 flex flex-col flex-grow min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mb-3">
                      <span className="flex items-center gap-1 font-semibold text-primary">
                        <Clock size={13} /> {blog.readingTime || 5} min
                      </span>
                      <span>•</span>
                      <span className="text-slate-500 font-bold uppercase tracking-wider text-[11px]">
                        {blog.author || 'Kora Agency'}
                      </span>
                    </div>

                    <h2 className="font-display font-bold text-lg sm:text-xl text-slate-900 group-hover:text-primary transition-colors line-clamp-3 mb-3 leading-snug break-words">
                      {blog.title}
                    </h2>

                    <div className="flex flex-wrap gap-1.5 mb-6">
                      {tagsArray.slice(0, 3).map((tag: string) => (
                        <span key={tag} className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-700">
                          #{tag.trim()}
                        </span>
                      ))}
                    </div>

                    <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between">
                      <Link
                        to={`/blog/${blog.slug || blog.serviceId}`}
                        className="inline-flex items-center gap-2 text-xs font-bold text-primary group-hover:text-accent transition-colors uppercase tracking-wider"
                      >
                        Lire l'article <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                      </Link>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
};

export default BlogList;

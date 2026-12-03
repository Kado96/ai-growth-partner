import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, TrendingUp, Play } from "lucide-react";
import { useConfig } from "@/hooks/use-config";
import { getMediaUrl } from "@/lib/api";

const defaultProjects = [
  {
    title: "Assistant IA — Gestion des Réservations",
    client: "Chaîne de restaurants semi-gastronomiques",
    description: "Agent IA multicanal (WhatsApp + site web) pour réservations, commandes à emporter, FAQ.",
    impact: "+40% de réservations automatisées, -60% d'appels entrants",
    youtubeId: "dQw4w9WgXcQ",
  },
  {
    title: "Scoring de Leads IA",
    client: "Agence de génération de leads B2B",
    description: "Modèle IA de qualification automatique des prospects.",
    impact: "+70% de taux de conversion, meilleure priorisation",
    youtubeId: "dQw4w9WgXcQ",
  },
  {
    title: "Agent Conversationnel WhatsApp",
    client: "Sites web & e-commerce",
    description: "Agent conversationnel autonome pour gérer 80% des requêtes utilisateurs ou prospects.",
    impact: "Temps de réponse 3x plus rapide, -50% charge support",
    youtubeId: "dQw4w9WgXcQ",
  },
];

const ProjectsCarousel = () => {
  const { config } = useConfig();
  const projects = config?.projects?.items && config.projects.items.length > 0
    ? config.projects.items
    : defaultProjects;
  const sectionTitle = config?.projects?.title || "Nos Projets en Action";
  const sectionSubtitle = config?.projects?.subtitle || "Démonstrations Pro";

  const [current, setCurrent] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const next = useCallback(() => {
    setCurrent((c) => (c + 1) % projects.length);
    setIsPlaying(false);
    setProgress(0);
  }, [projects.length]);

  const prev = () => {
    setCurrent((c) => (c - 1 + projects.length) % projects.length);
    setIsPlaying(false);
    setProgress(0);
  };

  useEffect(() => {
    if (isPlaying || projects.length === 0) return;
    const interval = setInterval(() => {
      setProgress((p) => {
        if (p >= 100) {
          next();
          return 0;
        }
        return p + 4;
      });
    }, 200);
    return () => clearInterval(interval);
  }, [next, isPlaying, projects.length]);

  if (!projects || projects.length === 0) return null;
  const project = projects[current] || projects[0];

  return (
    <section id="projects" className="bg-slate-900 relative overflow-hidden border-y border-slate-800">
      <div className="container mx-auto px-4 md:px-8 max-w-7xl py-16 md:py-24 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="text-center mb-12"
        >
          <span className="text-amber-400 font-body font-bold text-xs uppercase tracking-widest bg-amber-500/10 border border-amber-500/20 px-4 py-1.5 rounded-full inline-block mb-3">
            {sectionSubtitle}
          </span>
          <h2 className="font-display font-extrabold text-3xl md:text-5xl text-white mt-2">{sectionTitle}</h2>
        </motion.div>

        <div className="relative">
          <AnimatePresence mode="wait">
            <motion.div
              key={current}
              initial={{ opacity: 0, x: 60 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -60 }}
              transition={{ duration: 0.5 }}
              className="grid lg:grid-cols-2 gap-8 items-center"
            >
              <div className="rounded-3xl overflow-hidden relative group aspect-video bg-slate-950 shadow-2xl border border-slate-700">
                {isPlaying && project.youtubeId ? (
                  <iframe
                    src={`https://www.youtube.com/embed/${project.youtubeId}?autoplay=1`}
                    className="absolute inset-0 w-full h-full"
                    allow="autoplay; encrypted-media"
                    allowFullScreen
                  />
                ) : (
                  <div
                    className={`relative w-full h-full ${project.youtubeId ? "cursor-pointer" : ""}`}
                    onClick={() => {
                      if (project.youtubeId) setIsPlaying(true);
                    }}
                  >
                    <img
                      src={
                        project.imagePath
                          ? getMediaUrl(project.imagePath)
                          : project.youtubeId
                            ? `https://img.youtube.com/vi/${project.youtubeId}/hqdefault.jpg`
                            : getMediaUrl("/media/projet-umurerwa.png")
                      }
                      alt={project.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = getMediaUrl("/media/projet-umurerwa.png");
                      }}
                    />
                    {project.youtubeId && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="w-20 h-20 rounded-full bg-amber-500 flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform duration-300">
                          <Play className="text-slate-950 ml-1" size={32} fill="currentColor" />
                        </div>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                  </div>
                )}
              </div>

              <div>
                <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 font-body text-xs text-amber-300 font-medium mb-3">
                  {project.client}
                </span>
                <h3 className="font-display font-bold text-2xl text-white mt-2 mb-4">{project.title}</h3>
                <p className="font-body text-slate-300 mb-6 leading-relaxed">{project.description}</p>
                <div className="inline-flex items-center gap-3 bg-slate-800/80 border border-slate-700 px-6 py-4 rounded-2xl">
                  <TrendingUp className="text-amber-400" size={24} />
                  <div>
                    <p className="text-amber-400 font-display font-black text-lg leading-none">
                      {project.impact.split(" ")[0]}
                    </p>
                    <p className="text-[10px] text-slate-400 uppercase tracking-widest mt-1">
                      {project.impact.split(" ").slice(1).join(" ")}
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          <div className="flex items-center justify-between mt-12">
            <div className="flex gap-3">
              <button
                onClick={prev}
                className="w-12 h-12 rounded-2xl border border-slate-700 bg-slate-800/80 flex items-center justify-center hover:bg-amber-500 hover:text-slate-950 hover:border-amber-500 transition-all text-white"
                aria-label="Projet précédent"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                onClick={next}
                className="w-12 h-12 rounded-2xl border border-slate-700 bg-slate-800/80 flex items-center justify-center hover:bg-amber-500 hover:text-slate-950 hover:border-amber-500 transition-all text-white"
                aria-label="Projet suivant"
              >
                <ChevronRight size={20} />
              </button>
            </div>

            <div className="flex gap-2 items-center">
              {projects.map((_, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setCurrent(i);
                    setProgress(0);
                    setIsPlaying(false);
                  }}
                  className="relative w-16 h-1.5 bg-slate-700 rounded-full overflow-hidden cursor-pointer"
                  aria-label={`Projet ${i + 1}`}
                >
                  {i === current && (
                    <div
                      className="absolute inset-y-0 left-0 bg-amber-400 rounded-full transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  )}
                  {i < current && <div className="absolute inset-0 bg-amber-400/40 rounded-full" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProjectsCarousel;

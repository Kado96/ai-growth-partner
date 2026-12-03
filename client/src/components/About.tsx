import { motion } from "framer-motion";
import { Search, Cpu, PenTool, BarChart3, Quote } from "lucide-react";
import { useConfig } from "@/hooks/use-config";

const MethodIconMap: Record<string, any> = {
  "Audit & Analyse": Search,
  "Stratégie IA": Cpu,
  "Exécution Créative": PenTool,
  "Suivi & Rapports": BarChart3,
  "Idée & Analyse": Search,
  "Conception & Design": PenTool,
  "Développement & Déploiement": Cpu,
  "Com, Data & S&E": BarChart3
};

const About = () => {
  const { config, loading } = useConfig();

  if (loading || !config) return null;

  const { about = {
    title: "Notre Vision",
    motto: "L'intelligence artificielle au service de l'humain.",
    text: "Chargement...",
    methodology: []
  } } = config;

  const methodology = Array.isArray(about.methodology) ? about.methodology : [];

  return (
    <section id="about" className="py-16 md:py-24 relative overflow-hidden bg-white border-y border-slate-100">
      <div className="container mx-auto px-4 md:px-8 max-w-7xl relative z-10">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center mb-16">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
          >
            <span className="text-amber-800 font-body font-bold text-xs uppercase tracking-widest bg-amber-500/10 border border-amber-500/20 px-4 py-1.5 rounded-full inline-block mb-4">
              {about.title}
            </span>
            <h2 className="font-display font-extrabold text-3xl md:text-5xl text-slate-900 mb-6 leading-tight">
              {about.motto}
            </h2>
            <p className="font-body text-lg text-slate-600 leading-relaxed">
              {about.text}
            </p>
          </motion.div>

          <div className="grid sm:grid-cols-2 gap-4 md:gap-5">
            {methodology.map((item: any, i: number) => {
              const Icon = MethodIconMap[item.title] || Search;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  className="bg-slate-50 border border-slate-200 rounded-3xl p-6 hover:border-blue-900/20 hover:shadow-md transition-all"
                >
                  <div className="w-12 h-12 rounded-2xl bg-blue-900/10 flex items-center justify-center mb-4">
                    <Icon className="text-blue-800" size={24} />
                  </div>
                  <h4 className="font-display font-bold text-slate-900 mb-2">{item.title}</h4>
                  <p className="font-body text-sm text-slate-600">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="bg-slate-50 border border-slate-200 rounded-3xl p-8 sm:p-12 relative overflow-hidden"
        >
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-900 via-amber-400 to-blue-900 rounded-t-3xl" />
          <Quote className="text-blue-900/15 absolute top-6 left-6" size={48} />
          <blockquote className="font-body text-lg md:text-xl text-slate-800 italic text-center relative z-10 leading-relaxed max-w-3xl mx-auto">
            "{config.tagline || "Kora Agency combine communication digitale, développement technologique, intelligence artificielle, collecte et analyse de données et suivi-évaluation pour créer des solutions numériques adaptées aux entreprises, organisations et à la population."}"
          </blockquote>
          <p className="font-display font-semibold text-blue-900 text-center mt-6 uppercase tracking-wider">— Kora Agency</p>
        </motion.div>
      </div>
    </section>
  );
};

export default About;

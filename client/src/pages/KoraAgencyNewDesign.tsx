import React, { useState } from "react";
import {
  ArrowRight, Star, Users, Briefcase, BarChart3, Globe, Smartphone,
  Cpu, Database, Bot, Mail, Phone, MapPin, CheckCircle,
  Linkedin, Twitter, Youtube, ChevronRight, Quote,
  Lightbulb, Target, Code2, Rocket, ExternalLink
} from "lucide-react";

/* ─────────────────────── DESIGN TOKENS ─────────────────────── */
const C = {
  primary: "#0052FF",
  primaryDark: "#0045D8",
  primaryLight: "#EEF3FF",
  bg: "#F8FAFC",
  white: "#FFFFFF",
  text: "#0F172A",
  muted: "#64748B",
  border: "#E2E8F0",
};

/* ─────────────────────── HELPERS ─────────────────────── */
const Badge: React.FC<{ label: string }> = ({ label }) => (
  <span
    style={{
      display: "inline-block",
      padding: "6px 16px",
      borderRadius: "999px",
      background: C.primaryLight,
      color: C.primary,
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "1.5px",
      textTransform: "uppercase",
    }}
  >
    {label}
  </span>
);

/* ═══════════════════════════════════════════════════════════════
   COMPOSANT PRINCIPAL
═══════════════════════════════════════════════════════════════ */
export const KoraAgencyNewDesign: React.FC = () => {
  const [formData, setFormData] = useState({ nom: "", email: "", sujet: "", message: "" });
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSent(true);
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: C.bg,
        color: C.text,
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
        WebkitFontSmoothing: "antialiased",
      }}
    >
      {/* ══════════════════════════════
          1. HEADER / NAV
      ══════════════════════════════ */}
      <header
        style={{
          position: "sticky",
          top: 0,
          zIndex: 50,
          background: "rgba(255,255,255,0.85)",
          backdropFilter: "blur(16px)",
          borderBottom: `1px solid ${C.border}`,
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            padding: "0 32px",
            height: 72,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          {/* Logo */}
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: C.primary,
                color: C.white,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 900,
                fontSize: 20,
                boxShadow: `0 4px 14px ${C.primary}40`,
              }}
            >
              K
            </div>
            <span style={{ fontSize: 18, fontWeight: 900, color: C.text, letterSpacing: "-0.5px" }}>
              KORA AGENCY
            </span>
          </div>

          {/* Nav */}
          <nav style={{ display: "flex", alignItems: "center", gap: 32 }}>
            {["accueil", "services", "realisations", "apropos", "contact"].map((id) => (
              <a
                key={id}
                href={`#${id}`}
                style={{
                  color: C.muted,
                  textDecoration: "none",
                  fontSize: 14,
                  fontWeight: 600,
                  textTransform: "capitalize",
                  transition: "color 0.2s",
                }}
                onMouseOver={(e) => ((e.target as HTMLElement).style.color = C.primary)}
                onMouseOut={(e) => ((e.target as HTMLElement).style.color = C.muted)}
              >
                {id === "apropos" ? "À propos" : id.charAt(0).toUpperCase() + id.slice(1)}
              </a>
            ))}
          </nav>

          <a
            href="#contact"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: C.primary,
              color: C.white,
              fontWeight: 700,
              fontSize: 14,
              padding: "12px 24px",
              borderRadius: 12,
              textDecoration: "none",
              boxShadow: `0 6px 20px ${C.primary}30`,
              transition: "background 0.2s",
            }}
          >
            Parlons de votre projet <ArrowRight size={16} />
          </a>
        </div>
      </header>

      {/* ══════════════════════════════
          2. HERO
      ══════════════════════════════ */}
      <section id="accueil" style={{ padding: "80px 32px 100px", position: "relative", overflow: "hidden" }}>
        {/* Background glow */}
        <div
          style={{
            position: "absolute",
            top: -120,
            right: -120,
            width: 600,
            height: 600,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${C.primary}18 0%, transparent 70%)`,
            pointerEvents: "none",
          }}
        />
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 80,
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            <Badge label="Agence Technologique • Bujumbura, Burundi" />

            <h1
              style={{
                margin: 0,
                fontSize: 56,
                fontWeight: 900,
                lineHeight: 1.12,
                letterSpacing: "-1px",
                color: C.text,
              }}
            >
              Nous transformons vos données et vos idées en{" "}
              <span style={{ color: C.primary }}>solutions digitales.</span>
            </h1>

            <p style={{ margin: 0, fontSize: 18, color: C.muted, lineHeight: 1.7, maxWidth: 480 }}>
              Collecte de données, création de sites web, développement d'applications mobiles
              et automatisation : une agence technologique d'élite à vos côtés.
            </p>

            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <a
                href="#contact"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  background: C.primary,
                  color: C.white,
                  fontWeight: 700,
                  padding: "16px 32px",
                  borderRadius: 14,
                  textDecoration: "none",
                  fontSize: 15,
                  boxShadow: `0 10px 30px ${C.primary}35`,
                }}
              >
                Démarrer un projet <ArrowRight size={18} />
              </a>
              <a
                href="#services"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  background: C.white,
                  border: `1px solid ${C.border}`,
                  color: C.text,
                  fontWeight: 700,
                  padding: "16px 32px",
                  borderRadius: 14,
                  textDecoration: "none",
                  fontSize: 15,
                }}
              >
                Découvrir nos services
              </a>
            </div>

            {/* KPIs */}
            <div
              style={{
                paddingTop: 28,
                borderTop: `1px solid ${C.border}`,
                display: "flex",
                gap: 40,
              }}
            >
              {[
                { icon: <Users size={28} color={C.primary} />, val: "250+", label: "Clients satisfaits" },
                { icon: <Briefcase size={28} color={C.primary} />, val: "100+", label: "Projets réalisés" },
                { icon: <Star size={28} color="#F59E0B" fill="#F59E0B" />, val: "4.9/5", label: "Avis clients" },
              ].map((kpi, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  {kpi.icon}
                  <div>
                    <div style={{ fontSize: 24, fontWeight: 900, color: C.text }}>{kpi.val}</div>
                    <div style={{ fontSize: 12, color: C.muted, fontWeight: 500 }}>{kpi.label}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Visual */}
          <div style={{ position: "relative" }}>
            <div
              style={{
                position: "absolute",
                inset: -24,
                background: `linear-gradient(135deg, ${C.primary}25, #00D2FF20)`,
                borderRadius: 36,
                filter: "blur(32px)",
                zIndex: 0,
              }}
            />
            <div
              style={{
                position: "relative",
                zIndex: 1,
                background: C.white,
                borderRadius: 28,
                border: `1px solid ${C.border}`,
                boxShadow: "0 24px 80px rgba(0,0,0,0.12)",
                padding: 16,
                overflow: "hidden",
              }}
            >
              {/* Dashboard preview mock */}
              <div style={{ background: C.bg, borderRadius: 20, padding: 24, minHeight: 320 }}>
                {/* Top bar */}
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 20 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>Dashboard Analytique</div>
                  <div
                    style={{
                      background: "#10b98120",
                      color: "#059669",
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "4px 10px",
                      borderRadius: 999,
                    }}
                  >
                    ● En direct
                  </div>
                </div>
                {/* Stats cards */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 20 }}>
                  {[
                    { label: "Ventes", val: "+38%", color: C.primary },
                    { label: "Leads", val: "1 240", color: "#8B5CF6" },
                    { label: "NPS", val: "94", color: "#10B981" },
                  ].map((s, i) => (
                    <div
                      key={i}
                      style={{
                        background: C.white,
                        borderRadius: 12,
                        padding: 14,
                        border: `1px solid ${C.border}`,
                        textAlign: "center",
                      }}
                    >
                      <div style={{ fontSize: 20, fontWeight: 900, color: s.color }}>{s.val}</div>
                      <div style={{ fontSize: 11, color: C.muted }}>{s.label}</div>
                    </div>
                  ))}
                </div>
                {/* Bar chart mock */}
                <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 80 }}>
                  {[40, 65, 50, 80, 55, 90, 70, 85, 60, 95, 75, 100].map((h, i) => (
                    <div
                      key={i}
                      style={{
                        flex: 1,
                        height: `${h}%`,
                        background: i === 11 ? C.primary : `${C.primary}30`,
                        borderRadius: "6px 6px 0 0",
                      }}
                    />
                  ))}
                </div>
                <div style={{ marginTop: 12, fontSize: 11, color: C.muted, textAlign: "center" }}>
                  Croissance mensuelle — Kora Agency clients 2025
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════
          3. SERVICES
      ══════════════════════════════ */}
      <section id="services" style={{ padding: "96px 32px", background: C.white, borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 64 }}>
            <Badge label="Nos Services" />
            <h2
              style={{
                margin: "16px 0 16px",
                fontSize: 44,
                fontWeight: 900,
                letterSpacing: "-1px",
                color: C.text,
              }}
            >
              La technologie au service de votre croissance
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 28 }}>
            {[
              { icon: <BarChart3 size={30} color={C.primary} />, title: "Collecte & analyse de données", desc: "Transformez vos données brutes en indicateurs décisionnels actionnables et exploitables." },
              { icon: <Globe size={30} color={C.primary} />, title: "Création de sites web", desc: "Des plateformes modernes, ultra-rapides et pensées pour convertir vos visiteurs en clients." },
              { icon: <Smartphone size={30} color={C.primary} />, title: "Applications mobiles", desc: "Solutions Android & iOS réactives, fluides et parfaitement sécurisées pour votre métier." },
              { icon: <Cpu size={30} color={C.primary} />, title: "Automatisation des processus", desc: "Déléguez les tâches répétitives et gagnez un temps précieux chaque jour." },
              { icon: <Database size={30} color={C.primary} />, title: "Systèmes informatiques sur mesure", desc: "Architectures robustes et évolutives bâties pour votre modèle d'affaires." },
              { icon: <Bot size={30} color={C.primary} />, title: "Intelligence artificielle & intégration", desc: "Agents autonomes, concierges WhatsApp et modèles prédictifs adaptés à vos besoins." },
            ].map((srv, i) => (
              <div
                key={i}
                style={{
                  padding: 32,
                  borderRadius: 20,
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 16,
                  transition: "box-shadow 0.2s, border-color 0.2s",
                  cursor: "default",
                }}
                onMouseOver={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = `${C.primary}50`;
                  (e.currentTarget as HTMLElement).style.boxShadow = `0 8px 32px ${C.primary}10`;
                }}
                onMouseOut={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = C.border;
                  (e.currentTarget as HTMLElement).style.boxShadow = "none";
                }}
              >
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 14,
                    background: C.white,
                    border: `1px solid ${C.border}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
                  }}
                >
                  {srv.icon}
                </div>
                <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: C.text }}>{srv.title}</h3>
                <p style={{ margin: 0, fontSize: 14, color: C.muted, lineHeight: 1.65 }}>{srv.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════
          4. RÉALISATIONS
      ══════════════════════════════ */}
      <section id="realisations" style={{ padding: "96px 32px", background: C.bg }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 64 }}>
            <Badge label="Nos Réalisations" />
            <h2 style={{ margin: "16px 0 16px", fontSize: 44, fontWeight: 900, letterSpacing: "-1px", color: C.text }}>
              Des solutions concrètes, des résultats mesurables
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 32 }}>
            {[
              {
                label: "Site web institutionnel",
                tags: ["Performance", "Design", "SEO"],
                color: C.primary,
                desc: "Refonte complète avec optimisation SEO et taux de conversion ×3.",
                bg: `linear-gradient(135deg, ${C.primary}15 0%, #00D2FF15 100%)`,
                icon: <Globe size={48} color={C.primary} />,
              },
              {
                label: "Application mobile",
                tags: ["UI", "Performance", "Sécurité"],
                color: "#8B5CF6",
                desc: "App Android & iOS livrée en 6 semaines, 10 000 téléchargements le premier mois.",
                bg: "linear-gradient(135deg, #8B5CF615 0%, #EC489915 100%)",
                icon: <Smartphone size={48} color="#8B5CF6" />,
              },
              {
                label: "Tableau de bord analytique",
                tags: ["Data", "Visualisation", "Impact"],
                color: "#10B981",
                desc: "Dashboard temps réel connecté à 5 sources de données, réduction des décisions erronées de 40%.",
                bg: "linear-gradient(135deg, #10B98115 0%, #06B6D415 100%)",
                icon: <BarChart3 size={48} color="#10B981" />,
              },
            ].map((p, i) => (
              <div
                key={i}
                style={{
                  borderRadius: 24,
                  overflow: "hidden",
                  background: C.white,
                  border: `1px solid ${C.border}`,
                  boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
                }}
              >
                {/* Visual */}
                <div
                  style={{
                    height: 200,
                    background: p.bg,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {p.icon}
                </div>
                {/* Content */}
                <div style={{ padding: 24 }}>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                    {p.tags.map((t) => (
                      <span
                        key={t}
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          color: p.color,
                          background: `${p.color}15`,
                          padding: "3px 10px",
                          borderRadius: 999,
                        }}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <h3 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 800, color: C.text }}>{p.label}</h3>
                  <p style={{ margin: "0 0 16px", fontSize: 13, color: C.muted, lineHeight: 1.6 }}>{p.desc}</p>
                  <a
                    href="#contact"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 13,
                      fontWeight: 700,
                      color: p.color,
                      textDecoration: "none",
                    }}
                  >
                    Voir le projet <ChevronRight size={14} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════
          5. À PROPOS
      ══════════════════════════════ */}
      <section id="apropos" style={{ padding: "96px 32px", background: C.white, borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }}>
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 80,
            alignItems: "center",
          }}
        >
          {/* Visual team */}
          <div style={{ position: "relative" }}>
            <div
              style={{
                borderRadius: 28,
                overflow: "hidden",
                background: `linear-gradient(135deg, ${C.primary}20 0%, #00D2FF20 100%)`,
                height: 420,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                border: `1px solid ${C.border}`,
              }}
            >
              {/* Team illustration */}
              <div style={{ textAlign: "center", padding: 40 }}>
                <div style={{ display: "flex", justifyContent: "center", gap: 16, marginBottom: 24 }}>
                  {["#0052FF", "#8B5CF6", "#10B981"].map((color, i) => (
                    <div
                      key={i}
                      style={{
                        width: 72,
                        height: 72,
                        borderRadius: "50%",
                        background: `${color}20`,
                        border: `3px solid ${color}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 28,
                      }}
                    >
                      {["👨‍💻", "👩‍🎨", "🧑‍📊"][i]}
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: 48, fontWeight: 900, color: C.primary, marginBottom: 8 }}>5+</div>
                <div style={{ fontSize: 16, color: C.muted, fontWeight: 600 }}>Experts en technologie</div>
                <div style={{ marginTop: 24, display: "flex", justifyContent: "center", gap: 20 }}>
                  {[
                    { val: "3+", label: "Ans d'expérience" },
                    { val: "🇧🇮", label: "Basé à Bujumbura" },
                    { val: "24/7", label: "Support client" },
                  ].map((item, i) => (
                    <div key={i} style={{ textAlign: "center" }}>
                      <div style={{ fontSize: 20, fontWeight: 900, color: C.text }}>{item.val}</div>
                      <div style={{ fontSize: 11, color: C.muted }}>{item.label}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            {/* Floating badge */}
            <div
              style={{
                position: "absolute",
                bottom: -16,
                right: -16,
                background: C.primary,
                color: C.white,
                borderRadius: 16,
                padding: "12px 20px",
                fontWeight: 800,
                fontSize: 13,
                boxShadow: `0 8px 24px ${C.primary}40`,
              }}
            >
              🏆 Top Agence Burundi 2025
            </div>
          </div>

          {/* Content */}
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <Badge label="À propos de Kora Agency" />
            <h2 style={{ margin: 0, fontSize: 44, fontWeight: 900, letterSpacing: "-1px", lineHeight: 1.15, color: C.text }}>
              Votre partenaire pour accélérer votre transformation digitale
            </h2>
            <p style={{ margin: 0, fontSize: 17, color: C.muted, lineHeight: 1.75 }}>
              Chez KORA AGENCY, nous combinons expertise technologique, créativité et stratégie
              pour concevoir des solutions digitales innovantes et durables, adaptées à vos objectifs
              business sur le marché burundais et est-africain.
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {[
                "Équipe pluridisciplinaire basée à Bujumbura",
                "Solutions 100% sur mesure, zéro template générique",
                "Accompagnement continu après livraison",
                "Expertise reconnue en IA & automatisation",
              ].map((item, i) => (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <CheckCircle size={20} color={C.primary} fill={`${C.primary}20`} />
                  <span style={{ fontSize: 15, color: C.text, fontWeight: 500 }}>{item}</span>
                </div>
              ))}
            </div>
            <a
              href="#contact"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                background: C.primary,
                color: C.white,
                fontWeight: 700,
                padding: "14px 28px",
                borderRadius: 12,
                textDecoration: "none",
                fontSize: 15,
                width: "fit-content",
                boxShadow: `0 6px 20px ${C.primary}30`,
              }}
            >
              En savoir plus <ArrowRight size={16} />
            </a>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════
          6. NOTRE MÉTHODE
      ══════════════════════════════ */}
      <section id="methode" style={{ padding: "96px 32px", background: C.bg }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 64 }}>
            <Badge label="Notre Méthode" />
            <h2 style={{ margin: "16px 0 16px", fontSize: 44, fontWeight: 900, letterSpacing: "-1px", color: C.text }}>
              Une approche claire, de l'idée à l'impact
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 24 }}>
            {[
              {
                num: "01",
                icon: <Lightbulb size={32} color={C.primary} />,
                title: "Écoute",
                desc: "Comprendre vos besoins et vos objectifs métier en profondeur.",
                color: C.primary,
              },
              {
                num: "02",
                icon: <Target size={32} color="#8B5CF6" />,
                title: "Stratégie",
                desc: "Définir la meilleure approche et l'architecture pour votre projet.",
                color: "#8B5CF6",
              },
              {
                num: "03",
                icon: <Code2 size={32} color="#10B981" />,
                title: "Développement",
                desc: "Créer des solutions robustes et évolutives selon les standards du marché.",
                color: "#10B981",
              },
              {
                num: "04",
                icon: <Rocket size={32} color="#F59E0B" />,
                title: "Accompagnement",
                desc: "Vous accompagner sur le long terme avec support et évolutions.",
                color: "#F59E0B",
              },
            ].map((step, i) => (
              <div
                key={i}
                style={{
                  padding: 32,
                  borderRadius: 20,
                  background: C.white,
                  border: `1px solid ${C.border}`,
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                {/* Number background */}
                <div
                  style={{
                    position: "absolute",
                    top: -10,
                    right: 16,
                    fontSize: 80,
                    fontWeight: 900,
                    color: `${step.color}10`,
                    lineHeight: 1,
                    pointerEvents: "none",
                    userSelect: "none",
                  }}
                >
                  {step.num}
                </div>
                <div
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 14,
                    background: `${step.color}15`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBottom: 20,
                  }}
                >
                  {step.icon}
                </div>
                <div style={{ fontSize: 12, fontWeight: 800, color: step.color, marginBottom: 8, letterSpacing: "1px" }}>
                  ÉTAPE {step.num}
                </div>
                <h3 style={{ margin: "0 0 10px", fontSize: 20, fontWeight: 800, color: C.text }}>{step.title}</h3>
                <p style={{ margin: 0, fontSize: 14, color: C.muted, lineHeight: 1.65 }}>{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════
          7. TÉMOIGNAGES
      ══════════════════════════════ */}
      <section style={{ padding: "96px 32px", background: C.white, borderTop: `1px solid ${C.border}`, borderBottom: `1px solid ${C.border}` }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: 64 }}>
            <Badge label="Témoignages" />
            <h2 style={{ margin: "16px 0 0", fontSize: 44, fontWeight: 900, letterSpacing: "-1px", color: C.text }}>
              Ils nous font confiance
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 28 }}>
            {[
              {
                name: "Sophie Martin",
                role: "Directrice Marketing, NovaTech",
                quote: "KORA AGENCY a dépassé nos attentes. Une équipe professionnelle et à l'écoute.",
                avatar: "SM",
                color: C.primary,
              },
              {
                name: "Thémus Serrard",
                role: "CEO, TechStart",
                quote: "Des solutions innovantes et un accompagnement au top. Je recommande !",
                avatar: "TS",
                color: "#8B5CF6",
              },
              {
                name: "Camille Dubois",
                role: "Fondatrice, Bloom",
                quote: "Un partenaire fiable pour tous nos projets digitaux. Résultats concrets et rapides.",
                avatar: "CD",
                color: "#10B981",
              },
            ].map((t, i) => (
              <div
                key={i}
                style={{
                  padding: 32,
                  borderRadius: 24,
                  background: C.bg,
                  border: `1px solid ${C.border}`,
                  display: "flex",
                  flexDirection: "column",
                  gap: 20,
                  position: "relative",
                }}
              >
                <Quote size={32} color={`${t.color}30`} style={{ position: "absolute", top: 20, right: 20 }} />
                {/* Stars */}
                <div style={{ display: "flex", gap: 4 }}>
                  {Array(5).fill(0).map((_, si) => (
                    <Star key={si} size={16} color="#F59E0B" fill="#F59E0B" />
                  ))}
                </div>
                <p style={{ margin: 0, fontSize: 15, color: C.text, lineHeight: 1.7, fontStyle: "italic" }}>
                  « {t.quote} »
                </p>
                <div style={{ display: "flex", alignItems: "center", gap: 14, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: "50%",
                      background: `${t.color}20`,
                      border: `2px solid ${t.color}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 13,
                      fontWeight: 800,
                      color: t.color,
                    }}
                  >
                    {t.avatar}
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 800, color: C.text }}>{t.name}</div>
                    <div style={{ fontSize: 12, color: C.muted }}>{t.role}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════
          8. CONTACT
      ══════════════════════════════ */}
      <section id="contact" style={{ padding: "96px 32px", background: C.bg }}>
        <div
          style={{
            maxWidth: 1200,
            margin: "0 auto",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 80,
            alignItems: "start",
          }}
        >
          {/* Info côté gauche */}
          <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            <Badge label="Contact" />
            <h2 style={{ margin: 0, fontSize: 44, fontWeight: 900, letterSpacing: "-1px", lineHeight: 1.15, color: C.text }}>
              Parlons de votre prochain projet
            </h2>
            <p style={{ margin: 0, fontSize: 17, color: C.muted, lineHeight: 1.75 }}>
              Une question ? Un projet de digitalisation au Burundi ? Notre équipe locale est à votre entière disposition.
            </p>

            {[
              { icon: <Phone size={22} color={C.primary} />, label: "Téléphone / WhatsApp", val: "+257 79 92 88 64", href: "tel:+25779928864" },
              { icon: <Mail size={22} color={C.primary} />, label: "Email direct", val: "kandekedonald@gmail.com", href: "mailto:kandekedonald@gmail.com" },
              { icon: <MapPin size={22} color={C.primary} />, label: "Localisation", val: "Bujumbura, Burundi", href: undefined },
            ].map((item, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 20,
                  padding: 20,
                  borderRadius: 16,
                  background: C.white,
                  border: `1px solid ${C.border}`,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                }}
              >
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 12,
                    background: C.primaryLight,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {item.icon}
                </div>
                <div>
                  <div style={{ fontSize: 11, color: C.muted, fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px" }}>{item.label}</div>
                  {item.href ? (
                    <a href={item.href} style={{ fontSize: 16, fontWeight: 800, color: C.text, textDecoration: "none" }}>{item.val}</a>
                  ) : (
                    <div style={{ fontSize: 16, fontWeight: 800, color: C.text }}>{item.val}</div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Formulaire */}
          <div
            style={{
              background: C.white,
              padding: 40,
              borderRadius: 28,
              border: `1px solid ${C.border}`,
              boxShadow: "0 16px 60px rgba(0,0,0,0.08)",
            }}
          >
            {sent ? (
              <div style={{ textAlign: "center", padding: "40px 0" }}>
                <CheckCircle size={56} color="#10B981" style={{ marginBottom: 16 }} />
                <h3 style={{ margin: "0 0 8px", fontSize: 24, fontWeight: 900, color: C.text }}>Message envoyé !</h3>
                <p style={{ margin: 0, color: C.muted, fontSize: 15 }}>Nous vous répondrons sous 24h.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                  {[
                    { label: "Nom complet *", placeholder: "Votre nom", type: "text", key: "nom" },
                    { label: "Email *", placeholder: "votre@email.com", type: "email", key: "email" },
                  ].map((field) => (
                    <div key={field.key} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <label style={{ fontSize: 11, fontWeight: 800, color: C.text, textTransform: "uppercase", letterSpacing: "0.5px" }}>
                        {field.label}
                      </label>
                      <input
                        id={`contact-${field.key}`}
                        name={field.key}
                        type={field.type}
                        placeholder={field.placeholder}
                        value={(formData as any)[field.key]}
                        onChange={(e) => setFormData((f) => ({ ...f, [field.key]: e.target.value }))}
                        required
                        style={{
                          padding: "12px 16px",
                          borderRadius: 12,
                          border: `1px solid ${C.border}`,
                          fontSize: 14,
                          color: C.text,
                          outline: "none",
                          fontFamily: "inherit",
                        }}
                      />
                    </div>
                  ))}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <label style={{ fontSize: 11, fontWeight: 800, color: C.text, textTransform: "uppercase", letterSpacing: "0.5px" }}>Sujet</label>
                  <select
                    id="contact-subject"
                    name="subject"
                    value={formData.sujet}
                    onChange={(e) => setFormData((f) => ({ ...f, sujet: e.target.value }))}
                    style={{
                      padding: "12px 16px",
                      borderRadius: 12,
                      border: `1px solid ${C.border}`,
                      fontSize: 14,
                      color: C.text,
                      background: C.white,
                      outline: "none",
                      fontFamily: "inherit",
                    }}
                  >
                    <option value="">Sélectionnez un sujet</option>
                    <option>Création de site web</option>
                    <option>Application mobile</option>
                    <option>Automatisation & Intelligence Artificielle</option>
                    <option>Collecte et analyse de données</option>
                    <option>Autre projet</option>
                  </select>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <label style={{ fontSize: 11, fontWeight: 800, color: C.text, textTransform: "uppercase", letterSpacing: "0.5px" }}>Votre message *</label>
                  <textarea
                    id="contact-message"
                    name="message"
                    rows={4}
                    placeholder="Décrivez votre besoin ou votre projet..."
                    value={formData.message}
                    onChange={(e) => setFormData((f) => ({ ...f, message: e.target.value }))}
                    required
                    style={{
                      padding: "12px 16px",
                      borderRadius: 12,
                      border: `1px solid ${C.border}`,
                      fontSize: 14,
                      color: C.text,
                      outline: "none",
                      resize: "none",
                      fontFamily: "inherit",
                    }}
                  />
                </div>

                <button
                  type="submit"
                  style={{
                    padding: "16px",
                    borderRadius: 14,
                    background: C.primary,
                    color: C.white,
                    fontWeight: 800,
                    fontSize: 16,
                    border: "none",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    boxShadow: `0 8px 24px ${C.primary}30`,
                    transition: "background 0.2s",
                  }}
                >
                  Envoyer le message <ArrowRight size={18} />
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* ══════════════════════════════
          9. FOOTER
      ══════════════════════════════ */}
      <footer style={{ background: C.text, color: C.white, padding: "48px 32px 32px" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: 48, marginBottom: 48 }}>
            {/* Brand */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: C.primary,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 900,
                    fontSize: 18,
                  }}
                >
                  K
                </div>
                <span style={{ fontSize: 18, fontWeight: 900 }}>KORA AGENCY</span>
              </div>
              <p style={{ margin: 0, fontSize: 14, color: "#94A3B8", lineHeight: 1.65, maxWidth: 280 }}>
                Votre partenaire technologique à Bujumbura. Innover. Construire. Grandir.
              </p>
              <div style={{ display: "flex", gap: 12 }}>
                {[
                  { icon: <Linkedin size={18} />, href: "https://linkedin.com", label: "LinkedIn" },
                  { icon: <Twitter size={18} />, href: "https://twitter.com", label: "Twitter / X" },
                  { icon: <Youtube size={18} />, href: "https://youtube.com", label: "YouTube" },
                ].map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={s.label}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      background: "rgba(255,255,255,0.08)",
                      border: "1px solid rgba(255,255,255,0.1)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "#94A3B8",
                      textDecoration: "none",
                      transition: "background 0.2s",
                    }}
                    onMouseOver={(e) => ((e.currentTarget as HTMLElement).style.background = C.primary)}
                    onMouseOut={(e) => ((e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.08)")}
                  >
                    {s.icon}
                  </a>
                ))}
              </div>
            </div>

            {/* Links */}
            {[
              {
                title: "Services",
                links: ["Sites Web", "Applications Mobiles", "Automatisation", "Intelligence Artificielle", "Analyse de Données"],
              },
              {
                title: "Entreprise",
                links: ["À propos", "Notre Méthode", "Réalisations", "Blog", "Carrières"],
              },
              {
                title: "Contact",
                links: ["+257 79 92 88 64", "kandekedonald@gmail.com", "Bujumbura, Burundi", "koragency.netlify.app"],
              },
            ].map((col) => (
              <div key={col.title} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <div style={{ fontSize: 13, fontWeight: 800, textTransform: "uppercase", letterSpacing: "1px", color: C.white }}>
                  {col.title}
                </div>
                {col.links.map((link) => (
                  <a
                    key={link}
                    href="#"
                    style={{ fontSize: 14, color: "#94A3B8", textDecoration: "none", transition: "color 0.2s" }}
                    onMouseOver={(e) => ((e.target as HTMLElement).style.color = C.white)}
                    onMouseOut={(e) => ((e.target as HTMLElement).style.color = "#94A3B8")}
                  >
                    {link}
                  </a>
                ))}
              </div>
            ))}
          </div>

          {/* Bottom bar */}
          <div
            style={{
              paddingTop: 24,
              borderTop: "1px solid rgba(255,255,255,0.08)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: 13,
              color: "#64748B",
            }}
          >
            <span>© 2025 KORA AGENCY. Tous droits réservés.</span>
            <div style={{ display: "flex", gap: 24 }}>
              <a href="#" style={{ color: "#64748B", textDecoration: "none" }}>Confidentialité</a>
              <a href="#" style={{ color: "#64748B", textDecoration: "none" }}>Conditions d'utilisation</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default KoraAgencyNewDesign;

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { 
  ArrowLeft, 
  Building2, 
  ExternalLink, 
  MapPin, 
  Calendar, 
  Clock, 
  Sparkles, 
  FileText, 
  Share2, 
  CheckCircle2, 
  ShieldCheck, 
  AlertCircle,
  Briefcase
} from 'lucide-react';
import { hiremeApi } from '@/lib/hiremeApi';
import { Button } from '@/components/ui/button';

type Offer = {
  id: string;
  title: string;
  organization?: string;
  location?: string;
  contractType?: string;
  category?: string;
  description?: string;
  qualifications?: string;
  experienceRequired?: string;
  deadlineAt?: string;
  publishedAt?: string;
  applyUrl?: string;
  sourceName?: string;
  imageUrl?: string;
  rawPayload?: Record<string, any>;
};

const AVATAR_COLORS = [
  'bg-emerald-600',
  'bg-amber-600',
  'bg-blue-600',
  'bg-indigo-600',
  'bg-rose-600',
  'bg-teal-600',
  'bg-purple-600',
  'bg-orange-600',
];

function getOrgColor(name?: string) {
  if (!name) return 'bg-slate-700';
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export default function HireMeOfferDetail() {
  const { id } = useParams();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!id) return;
    hiremeApi
      .offer(id)
      .then((d) => setOffer(d.offer))
      .catch((e) => setError(e.message || 'Offre introuvable'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleShare = () => {
    if (navigator.share) {
      navigator.share({
        title: offer?.title || 'Offre Opportunités Burundi',
        url: window.location.href,
      }).catch(() => undefined);
    } else {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center space-y-3">
        <div className="w-10 h-10 border-4 border-amber-700 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-500 font-medium">Chargement des détails de l&apos;offre...</p>
      </div>
    );
  }

  if (error || !offer) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center max-w-lg mx-auto space-y-4">
        <AlertCircle className="mx-auto h-10 w-10 text-red-600" />
        <h2 className="text-lg font-bold text-red-900">Opportunité introuvable</h2>
        <p className="text-sm text-red-700">{error || "Cette offre n'existe plus ou a été retirée."}</p>
        <Button asChild className="bg-amber-700 hover:bg-amber-800">
          <Link to="/opportunites">Retour au catalogue des offres</Link>
        </Button>
      </div>
    );
  }

  const orgInitial = (offer.organization || offer.title || 'K').charAt(0).toUpperCase();
  const avatarColor = getOrgColor(offer.organization);

  // Calcul du nombre de jours restants avant la deadline
  let daysRemaining: number | null = null;
  if (offer.deadlineAt) {
    const deadline = new Date(offer.deadlineAt).getTime();
    const now = new Date().getTime();
    const diff = Math.ceil((deadline - now) / (1000 * 60 * 60 * 24));
    daysRemaining = diff;
  }

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* Navigation retour */}
      <div className="flex items-center justify-between">
        <Button asChild variant="ghost" size="sm" className="-ml-2 text-slate-600 hover:text-slate-900">
          <Link to="/opportunites">
            <ArrowLeft className="h-4 w-4 mr-1.5" /> Retour au catalogue
          </Link>
        </Button>
        <Button variant="outline" size="sm" onClick={handleShare} className="text-xs font-semibold gap-1.5">
          <Share2 className="h-3.5 w-3.5" />
          {copied ? 'Lien copié !' : 'Partager'}
        </Button>
      </div>

      {/* En-tête Principal de l'Offre */}
      <header className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row items-start gap-5">
          {/* Avatar / Logo Entreprise */}
          {offer.imageUrl ? (
            <img
              src={offer.imageUrl}
              alt={offer.organization || 'Entreprise'}
              className="h-20 w-20 rounded-2xl object-contain border border-slate-100 p-2 shadow-sm shrink-0"
            />
          ) : (
            <div
              className={`w-20 h-20 rounded-2xl ${avatarColor} text-white flex items-center justify-center text-3xl font-black shadow-inner shrink-0`}
            >
              {orgInitial}
            </div>
          )}

          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              {offer.category && (
                <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                  {offer.category}
                </span>
              )}
              {offer.contractType && (
                <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-semibold text-slate-700">
                  {offer.contractType}
                </span>
              )}
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight">
              {offer.title}
            </h1>

            <div className="flex flex-wrap gap-4 text-sm font-medium text-slate-600 pt-1">
              {offer.organization && (
                <span className="inline-flex items-center gap-1.5 text-slate-800 font-semibold">
                  <Building2 className="h-4 w-4 text-amber-700" /> {offer.organization}
                </span>
              )}
              {offer.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-slate-400" /> {offer.location}
                </span>
              )}
              {offer.publishedAt && (
                <span className="inline-flex items-center gap-1.5 text-slate-500 text-xs">
                  <Clock className="h-3.5 w-3.5 text-slate-400" /> Publié le {new Date(offer.publishedAt).toLocaleDateString('fr-BI')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Cartouches d'infos clés (Key Facts) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl">
            <span className="text-slate-500 font-semibold uppercase tracking-wider block text-[10px]">Type de contrat</span>
            <span className="font-bold text-slate-800 text-sm mt-0.5 block">{offer.contractType || 'Non précisé'}</span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <span className="text-slate-500 font-semibold uppercase tracking-wider block text-[10px]">Lieu d&apos;affectation</span>
            <span className="font-bold text-slate-800 text-sm mt-0.5 block">{offer.location || 'Burundi'}</span>
          </div>
          <div className="p-3 bg-amber-50/70 border border-amber-200/60 rounded-xl">
            <span className="text-amber-800 font-semibold uppercase tracking-wider block text-[10px]">Date limite</span>
            <span className="font-bold text-amber-950 text-sm mt-0.5 block">
              {offer.deadlineAt ? new Date(offer.deadlineAt).toLocaleDateString('fr-BI') : 'Ouverte'}
            </span>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl">
            <span className="text-slate-500 font-semibold uppercase tracking-wider block text-[10px]">Délai restant</span>
            <span className={`font-bold text-sm mt-0.5 block ${daysRemaining !== null && daysRemaining <= 3 ? 'text-red-600' : 'text-slate-800'}`}>
              {daysRemaining !== null 
                ? daysRemaining > 0 
                  ? `${daysRemaining} jour(s)` 
                  : 'Expirée'
                : 'En cours'}
            </span>
          </div>
        </div>
      </header>

      {/* BANNIÈRE PROMOTIONNELLE INTELLIGENTE : ADAPTATION DE CV PAR IA */}
      <section className="rounded-3xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-amber-100/40 to-white p-6 sm:p-7 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div className="space-y-1.5 flex-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-900 bg-amber-200/60 px-2.5 py-0.5 rounded-full">
            <Sparkles className="h-3.5 w-3.5 text-amber-800" />
            Optimisation Candidature IA
          </div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900">
            Augmentez vos chances d&apos;être retenu pour ce poste
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-xl leading-relaxed">
            Notre IA analyse la fiche de poste de <strong>{offer.organization || 'cette entreprise'}</strong> et réorganise 
            votre CV et votre lettre pour matcher exactement avec leurs critères d&apos;embauche.
          </p>
        </div>
        <Button asChild className="bg-amber-700 hover:bg-amber-800 text-white font-bold px-6 py-2.5 rounded-xl shadow-md shrink-0">
          <Link to={`/opportunites/dashboard?targetOfferId=${offer.id}`}>
            <Sparkles className="h-4 w-4 mr-2" />
            Générer mon CV adapté pour ce poste
          </Link>
        </Button>
      </section>

      {/* Corps du Contenu : 2 Colonnes (Détails à gauche + Action postuler à droite) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Colonne Principale (Missions & Profil) */}
        <div className="lg:col-span-2 space-y-6">
          {offer.description && (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4 shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <FileText className="h-5 w-5 text-amber-700" />
                <h2 className="font-display font-bold text-lg text-slate-900">Description du poste & Missions</h2>
              </div>
              <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed font-sans space-y-2">
                {offer.description}
              </div>
            </section>
          )}

          {(offer.qualifications || offer.experienceRequired) && (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5 shadow-sm">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <h2 className="font-display font-bold text-lg text-slate-900">Profil & Compétences requises</h2>
              </div>
              {offer.qualifications && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Qualifications & Diplômes</h3>
                  <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-100">
                    {offer.qualifications}
                  </div>
                </div>
              )}
              {offer.experienceRequired && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Expérience demandée</h3>
                  <div className="text-sm text-slate-700 bg-slate-50 p-4 rounded-2xl border border-slate-100 font-medium">
                    {offer.experienceRequired}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Colonne Latérale : Encadré Postuler & Sécurité */}
        <div className="lg:col-span-1 space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5 sticky top-6">
            <div>
              <h3 className="font-display font-bold text-base text-slate-900">Comment postuler ?</h3>
              <p className="text-xs text-slate-500 mt-1">
                Cette opportunité est certifiée et vérifiée par la veille Kora Opportunités Burundi.
              </p>
            </div>

            {offer.applyUrl ? (
              <div className="space-y-3">
                <Button asChild className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-11 rounded-xl shadow-md">
                  <a href={offer.applyUrl} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2">
                    Postuler sur le site officiel <ExternalLink className="h-4 w-4" />
                  </a>
                </Button>
                <p className="text-[11px] text-center text-slate-500">
                  Vous serez redirigé directement vers le portail de l&apos;employeur ou le dossier officiel.
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p className="font-semibold">Consignes de candidature :</p>
                <p>Consultez la description ci-contre pour l&apos;adresse email ou les modalités de dépôt physique.</p>
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 space-y-3 text-xs text-slate-600">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Annonce authentifiée et protégée contre les fraudes au recrutement.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <Briefcase className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <span>Source : {offer.sourceName || 'Veille Emploi Burundi'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  Briefcase, 
  MapPin, 
  Building2, 
  ExternalLink, 
  Search, 
  Calendar,
  Layers, 
  FileText, 
  GraduationCap, 
  Award, 
  BookOpen, 
  Bell, 
  ChevronRight,
  ChevronDown,
  Building,
  Filter,
  RotateCcw,
  Sparkles,
  ArrowUpDown
} from 'lucide-react';
import { hiremeApi } from '@/lib/hiremeApi';
import { useHireMeAuth } from '@/hooks/use-hireme-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Offer = {
  id: string;
  title: string;
  organization?: string;
  location?: string;
  contractType?: string;
  category?: string;
  deadlineAt?: string;
  applyUrl?: string;
  publishedAt?: string;
  imageUrl?: string;
};

// Catégories structurelles (Barre latérale)
const CATEGORIES = [
  { id: 'all', label: "TOUTES LES OFFRES", icon: Layers, query: '' },
  { id: 'emploi', label: "OFFRE D'EMPLOI", icon: Briefcase, query: "emploi" },
  { id: 'appel-offre', label: "APPEL D'OFFRE", icon: FileText, query: "appel d'offre" },
  { id: 'stage', label: "STAGE", icon: GraduationCap, query: "stage" },
  { id: 'consultance', label: "CONSULTANCE", icon: Award, query: "consultance" },
  { id: 'bourse', label: "BOURSE", icon: BookOpen, query: "bourse" },
  { id: 'formation', label: "FORMATION", icon: BookOpen, query: "formation" },
  { id: 'communique', label: "COMMUNIQUÉ", icon: Bell, query: "communique" },
];

// Domaines / Filières Métiers (Catégories des postes)
const DOMAINS = [
  { label: 'Tous les domaines', value: '' },
  { label: 'Comptabilité & Finance', value: 'comptab' },
  { label: 'Ressources Humaines (RH)', value: 'ressources humaines' },
  { label: 'Administration & Gestion', value: 'administrat' },
  { label: 'Informatique & Télécoms', value: 'informat' },
  { label: 'Santé, Médical & Nutrition', value: 'santé' },
  { label: 'Logistique & Achats', value: 'logist' },
  { label: 'Suivi & Évaluation (M&E)', value: 'suivi' },
  { label: 'Communication & Marketing', value: 'communicat' },
  { label: 'Coordination & Gestion de projet', value: 'projet' },
  { label: 'Enseignement & Éducation', value: 'enseign' },
  { label: 'Droit & Juridique', value: 'jurid' },
  { label: 'Audit & Contrôle', value: 'audit' },
];

// Villes & Provinces du Burundi
const LOCATIONS = [
  { label: 'Toutes les localisations', value: '' },
  { label: 'Bujumbura (Mairie)', value: 'bujumbura' },
  { label: 'Gitega', value: 'gitega' },
  { label: 'Ngozi', value: 'ngozi' },
  { label: 'Rumonge', value: 'rumonge' },
  { label: 'Kayanza', value: 'kayanza' },
  { label: 'Muyinga', value: 'muyinga' },
  { label: 'Bururi', value: 'bururi' },
  { label: 'En province / Terrain', value: 'burundi' },
];

// Types de contrats
const CONTRACT_TYPES = [
  { label: 'Tous types de contrat', value: '' },
  { label: 'CDI (Durée indéterminée)', value: 'cdi' },
  { label: 'CDD (Durée déterminée)', value: 'cdd' },
  { label: 'Consultance / Prestation', value: 'consultance' },
  { label: 'Stage', value: 'stage' },
  { label: 'Plein temps / Temps plein', value: 'plein' },
];

// Pays de destination / exercice
const COUNTRIES = [
  { label: 'Burundi (Par défaut)', value: 'Burundi' },
  { label: 'Rwanda', value: 'Rwanda' },
  { label: 'RDC (Congo)', value: 'RDC' },
  { label: 'Kenya', value: 'Kenya' },
  { label: 'Tanzanie', value: 'Tanzanie' },
  { label: 'Ouganda', value: 'Ouganda' },
  { label: 'International / Télétravail', value: 'International' },
];

// Options de tri
const SORT_OPTIONS = [
  { label: 'Plus récentes en premier', value: 'recent' },
  { label: 'Date limite imminente (Urgent)', value: 'deadline' },
  { label: 'Titre alphabétique (A-Z)', value: 'title' },
];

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

export default function HireMeOffers() {
  const { user } = useHireMeAuth();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [q, setQ] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDomain, setSelectedDomain] = useState<string>('');
  const [selectedLocation, setSelectedLocation] = useState<string>('');
  const [selectedCountry, setSelectedCountry] = useState<string>('Burundi');
  const [selectedContract, setSelectedContract] = useState<string>('');
  const [selectedSort, setSelectedSort] = useState<string>('recent');

  // Filtrage personnalisé basé sur les postes cibles choisis à l'inscription
  const userTargetRoles: string[] = user?.profile?.preferences?.targetRoles || [];
  const [onlyTargetRoles, setOnlyTargetRoles] = useState<boolean>(true);

  // Filtrage des offres : si l'utilisateur est connecté et a des postes cibles et le filtre est actif
  const displayedOffers = offers.filter((offer) => {
    if (!user || userTargetRoles.length === 0 || !onlyTargetRoles) {
      return true;
    }
    const titleAndDesc = `${offer.title} ${offer.organization || ''} ${offer.category || ''}`.toLowerCase();
    return userTargetRoles.some((role) => {
      // Extraire mots clés significatifs (ex: "Informatique & Dev" -> "informatique", "dev")
      const keywords = role.toLowerCase().split(/[\s,&/]+/).filter((w) => w.length > 3);
      if (keywords.length === 0) return titleAndDesc.includes(role.toLowerCase());
      return keywords.some((kw) => titleAndDesc.includes(kw));
    });
  });

  const [page, setPage] = useState(1);
  const [pageSize] = useState(24);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const load = async (
    pageToLoad: number,
    append = false,
    filters?: {
      category?: string;
      domain?: string;
      location?: string;
      country?: string;
      contract?: string;
      sort?: string;
      query?: string;
    }
  ) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    try {
      const activeCat = filters?.category !== undefined ? filters.category : selectedCategory;
      const catConfig = CATEGORIES.find((c) => c.id === activeCat);
      const catQuery = catConfig && catConfig.id !== 'all' ? catConfig.query : undefined;

      const activeDomain = filters?.domain !== undefined ? filters.domain : selectedDomain;
      const activeLoc = filters?.location !== undefined ? filters.location : selectedLocation;
      const activeCountry = filters?.country !== undefined ? filters.country : selectedCountry;
      const activeContract = filters?.contract !== undefined ? filters.contract : selectedContract;
      const activeSort = filters?.sort !== undefined ? filters.sort : selectedSort;
      const activeQuery = filters?.query !== undefined ? filters.query : q.trim();

      const data = await hiremeApi.offers({
        q: activeQuery || undefined,
        category: catQuery,
        domain: activeDomain || undefined,
        location: activeLoc || undefined,
        country: activeCountry || undefined,
        contractType: activeContract || undefined,
        sort: activeSort || undefined,
        page: pageToLoad,
        limit: pageSize,
      });

      const newOffers: Offer[] = data.offers || [];

      setOffers((prev) => {
        const combined = append ? [...prev, ...newOffers] : newOffers;
        const seen = new Set<string>();
        const uniqueList: Offer[] = [];
        for (const item of combined) {
          const key = `${(item.title || '').trim().toLowerCase()}:::${(item.organization || '').trim().toLowerCase()}`;
          if (!seen.has(key)) {
            seen.add(key);
            uniqueList.push(item);
          }
        }
        return uniqueList;
      });

      setTotal(data.total || 0);
      setPage(pageToLoad);
      setLastRefresh(new Date());
    } catch (err) {
      console.error(err);
      if (!append) setOffers([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    load(1, false);
    const id = setInterval(() => {
      load(1, false);
    }, 5 * 60 * 1000);
    return () => clearInterval(id);
  }, []);

  const handleCategorySelect = (catId: string) => {
    setSelectedCategory(catId);
    load(1, false, { category: catId });
  };

  const handleDomainChange = (domain: string) => {
    setSelectedDomain(domain);
    load(1, false, { domain });
  };

  const handleLocationChange = (location: string) => {
    setSelectedLocation(location);
    load(1, false, { location });
  };

  const handleCountryChange = (country: string) => {
    setSelectedCountry(country);
    load(1, false, { country });
  };

  const handleContractChange = (contract: string) => {
    setSelectedContract(contract);
    load(1, false, { contract });
  };

  const handleSortChange = (sort: string) => {
    setSelectedSort(sort);
    load(1, false, { sort });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    load(1, false, { query: q.trim() });
  };

  const handleResetFilters = () => {
    setSelectedCategory('all');
    setSelectedDomain('');
    setSelectedLocation('');
    setSelectedContract('');
    setSelectedSort('recent');
    setQ('');
    load(1, false, {
      category: 'all',
      domain: '',
      location: '',
      contract: '',
      sort: 'recent',
      query: '',
    });
  };

  const handleLoadMore = () => {
    load(page + 1, true);
  };

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    Boolean(selectedDomain) ||
    Boolean(selectedLocation) ||
    Boolean(selectedContract) ||
    Boolean(q.trim());

  const hasMore = offers.length < total;

  return (
    <div className="space-y-8">
      {/* En-tête & Barre de recherche */}
      <section className="space-y-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-800">Opportunités Burundi</p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Emplois, stages, bourses et formations
          </h1>
          <p className="text-slate-600 max-w-3xl text-sm sm:text-base leading-relaxed">
            Consultez toutes les opportunités vérifiées au Burundi avec filtrage précis par poste, catégorie et ville.
          </p>
          {lastRefresh && (
            <p className="text-xs text-slate-400">
              Dernière actualisation : {lastRefresh.toLocaleTimeString('fr-BI')}
            </p>
          )}
        </div>

        <form className="flex gap-2 max-w-xl pt-2" onSubmit={handleSearchSubmit}>
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9 bg-white border-slate-200 focus:border-amber-700"
              placeholder="Rechercher un poste (ex: comptable, RH, chauffeur, logisticien...)"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <Button type="submit" className="bg-amber-700 hover:bg-amber-800 text-white font-semibold">
            Chercher
          </Button>
        </form>
      </section>

      {/* BANDEAU DE FILTRES AVANCÉS (OPTION A : Horizontal & Moderne) */}
      {/* Bannière de Postes Cibles Personnalisés pour le Candidat */}
      {user && userTargetRoles.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                <Briefcase className="h-3.5 w-3.5 text-amber-800" />
                Vos Postes Cibles Sélectionnés :
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {userTargetRoles.map((role) => (
                <span
                  key={role}
                  className="inline-flex items-center text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white text-amber-900 border border-amber-300 shadow-2xs"
                >
                  {role}
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onlyTargetRoles ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setOnlyTargetRoles(false)}
                className="bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border-slate-300 flex items-center gap-1.5 shadow-2xs"
              >
                <span>Voir plus / Tous les postes</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => setOnlyTargetRoles(true)}
                className="bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Revenir à mes postes cibles</span>
              </Button>
            )}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
            <Filter className="h-4 w-4 text-amber-700" />
            Filtres avancés
          </div>
          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 hover:text-amber-900 transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Réinitialiser tous les filtres
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
          {/* Filtre 0 : Pays */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Pays
            </label>
            <div className="relative">
              <select
                id="offers-country"
                name="country"
                aria-label="Pays"
                value={selectedCountry}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-600 appearance-none pr-8 cursor-pointer"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Filtre 1 : Catégorie des Postes (Filières Métiers) */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Domaine / Métier du poste
            </label>
            <div className="relative">
              <select
                id="offers-domain"
                name="domain"
                aria-label="Domaine / Métier du poste"
                value={selectedDomain}
                onChange={(e) => handleDomainChange(e.target.value)}
                className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-600 appearance-none pr-8 cursor-pointer"
              >
                {DOMAINS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Filtre 2 : Localisation (Bujumbura / Provinces) */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Localisation / Ville
            </label>
            <div className="relative">
              <select
                id="offers-location"
                name="location"
                aria-label="Localisation / Ville"
                value={selectedLocation}
                onChange={(e) => handleLocationChange(e.target.value)}
                className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-600 appearance-none pr-8 cursor-pointer"
              >
                {LOCATIONS.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Filtre 3 : Type de Contrat */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Type de contrat
            </label>
            <div className="relative">
              <select
                id="offers-contract"
                name="contract"
                aria-label="Type de contrat"
                value={selectedContract}
                onChange={(e) => handleContractChange(e.target.value)}
                className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-600 appearance-none pr-8 cursor-pointer"
              >
                {CONTRACT_TYPES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Filtre 4 : Tri Rapide */}
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
              Trier par
            </label>
            <div className="relative">
              <select
                id="offers-sort"
                name="sort"
                aria-label="Trier par"
                value={selectedSort}
                onChange={(e) => handleSortChange(e.target.value)}
                className="w-full text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-600 appearance-none pr-8 cursor-pointer"
              >
                {SORT_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <ArrowUpDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>
          </div>
        </div>
      </section>

      {/* Disposition principale : Sidebar Catégories à gauche + Grille d'offres à droite */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
        {/* Colonne Gauche : CATÉGORIES */}
        <aside className="lg:col-span-1 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-6">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b pb-2 mb-3">
              Catégories
            </h2>
            <nav className="space-y-1">
              {CATEGORIES.map((cat) => {
                const IconComponent = cat.icon;
                const isActive = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    onClick={() => handleCategorySelect(cat.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all text-left ${
                      isActive
                        ? 'bg-amber-50 text-amber-900 border border-amber-200 shadow-sm'
                        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <IconComponent className={`h-4 w-4 ${isActive ? 'text-amber-700' : 'text-slate-400'}`} />
                      {cat.label}
                    </span>
                    {isActive && <ChevronRight className="h-3.5 w-3.5 text-amber-700" />}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <button
              onClick={handleResetFilters}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-600 hover:text-amber-800 transition-colors"
            >
              <Building className="h-4 w-4 text-slate-400" />
              Toutes les entreprises
            </button>
          </div>
        </aside>

        {/* Colonne Droite : Grille des Offres (Format Cartes / Vignettes) */}
        <main className="lg:col-span-3 space-y-6">
          <div className="flex items-center justify-between border-b pb-3 border-slate-200">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {CATEGORIES.find((c) => c.id === selectedCategory)?.label || "OFFRES"}
                {selectedDomain && ` • ${DOMAINS.find((d) => d.value === selectedDomain)?.label}`}
                {selectedLocation && ` • ${LOCATIONS.find((l) => l.value === selectedLocation)?.label}`}
              </span>
              <p className="text-sm font-semibold text-slate-800">
                {offers.length} offre(s) affichée(s) sur {total}
              </p>
            </div>
            {offers.length > 0 && (
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                Page {page}
              </span>
            )}
          </div>

          {loading ? (
            <div className="py-24 flex flex-col items-center justify-center space-y-3">
              <div className="w-10 h-10 border-4 border-amber-700 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-slate-500">Chargement des opportunités selon vos critères...</p>
            </div>
          ) : displayedOffers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <Briefcase className="mx-auto h-12 w-12 text-slate-300 mb-3" />
              <p className="font-semibold text-slate-700 text-lg">
                {user && userTargetRoles.length > 0 && onlyTargetRoles
                  ? "Aucune offre récente pour vos postes cibles spécifiques"
                  : "Aucune offre trouvée pour ces critères"}
              </p>
              <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                {user && userTargetRoles.length > 0 && onlyTargetRoles
                  ? `Vous pouvez consulter l'ensemble des ${offers.length} autres opportunités disponibles sur la plateforme.`
                  : "Essayez d'élargir vos filtres (domaine du poste, localisation ou catégorie)."}
              </p>
              {user && userTargetRoles.length > 0 && onlyTargetRoles ? (
                <Button
                  onClick={() => setOnlyTargetRoles(false)}
                  className="mt-4 bg-amber-700 hover:bg-amber-800 text-white font-semibold flex items-center gap-2 mx-auto"
                >
                  <span>Voir tous les autres postes ({offers.length} disponibles)</span>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button onClick={handleResetFilters} className="mt-4 bg-amber-700 hover:bg-amber-800">
                  Réinitialiser les filtres
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Grille responsive de cartes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {displayedOffers.map((offer) => {
                  const orgInitial = (offer.organization || offer.title || 'K').charAt(0).toUpperCase();
                  const avatarColor = getOrgColor(offer.organization);
                  
                  return (
                    <article
                      key={offer.id}
                      className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-md hover:border-amber-300 transition-all duration-200"
                    >
                      <div>
                        {/* En-tête visuel / Bannière Carte avec Logo */}
                        <div className="relative h-28 bg-gradient-to-r from-slate-100 to-slate-200 flex items-center justify-center p-4 border-b border-slate-100">
                          {offer.imageUrl ? (
                            <img
                              src={offer.imageUrl}
                              alt={offer.organization || 'Entreprise'}
                              className="h-16 w-auto object-contain max-w-[80%]"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-center">
                              <div
                                className={`w-14 h-14 rounded-2xl ${avatarColor} text-white flex items-center justify-center text-xl font-black shadow-inner`}
                              >
                                {orgInitial}
                              </div>
                            </div>
                          )}
                          {offer.contractType && (
                            <span className="absolute top-2.5 right-2.5 rounded-full bg-white/90 backdrop-blur px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-700 shadow-sm border border-slate-200">
                              {offer.contractType}
                            </span>
                          )}
                        </div>

                        {/* Corps de la vignette */}
                        <div className="p-4 space-y-2.5">
                          <Link to={`/opportunites/offre/${offer.id}`} className="block group-hover:text-amber-800">
                            <h2 className="font-display font-bold text-base text-slate-900 line-clamp-2 leading-snug">
                              {offer.title}
                            </h2>
                          </Link>

                          {offer.organization && (
                            <p className="text-xs font-semibold text-slate-700 line-clamp-1 flex items-center gap-1.5">
                              <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              {offer.organization}
                            </p>
                          )}

                          {offer.location && (
                            <p className="text-xs text-slate-500 line-clamp-1 flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              {offer.location}
                            </p>
                          )}

                          {offer.deadlineAt && (
                            <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-900 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200/60">
                              <Calendar className="h-3 w-3 text-amber-700 shrink-0" />
                              <span>Date limite : {new Date(offer.deadlineAt).toLocaleDateString('fr-BI')}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Pied de vignette avec actions */}
                      <div className="p-4 pt-0 border-t border-slate-100 flex items-center justify-between gap-2 mt-3">
                        <Link
                          to={`/opportunites/offre/${offer.id}`}
                          className="text-xs font-bold text-slate-700 hover:text-amber-800 flex items-center gap-1"
                        >
                          Détails
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                        {offer.applyUrl && (
                          <Button asChild size="sm" variant="outline" className="text-xs font-semibold h-8 px-3">
                            <a href={offer.applyUrl} target="_blank" rel="noreferrer">
                              Postuler <ExternalLink className="ml-1 h-3 w-3" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Bouton "Voir plus" pour charger le reste des opportunités */}
              {hasMore && (
                <div className="pt-8 pb-4 flex flex-col items-center justify-center space-y-2">
                  <Button
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    className="bg-amber-700 hover:bg-amber-800 text-white font-bold px-8 py-2.5 rounded-xl shadow-md transition-all flex items-center gap-2"
                  >
                    {loadingMore ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Chargement des offres suivantes...
                      </>
                    ) : (
                      <>
                        Voir plus d&apos;opportunités
                        <ChevronDown className="h-4 w-4" />
                      </>
                    )}
                  </Button>
                  <p className="text-xs text-slate-500">
                    Affichage de {offers.length} sur {total} offres disponibles
                  </p>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Briefcase, RefreshCw, Users, Crown, Database, Zap, DollarSign, CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { API_URL } from '@/lib/api';
import { toast } from 'sonner';

type Stats = {
  brand?: string;
  refreshEveryMs?: number;
  candidates?: number;
  premium?: number;
  offers?: number;
  matches?: number;
  sources?: Array<{
    id: string;
    name: string;
    isActive: boolean;
    healthStatus?: string;
    lastCollectedAt?: string;
    lastError?: string | null;
    url?: string | null;
  }>;
};

type OfferRow = {
  id: string;
  title: string;
  organization?: string;
  location?: string;
  contractType?: string;
  sourceName?: string;
  createdAt?: string;
};

export default function AdminOpportunites({ token }: { token: string }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [monetizationOn, setMonetizationOn] = useState<boolean>(false);
  const [togglingMonetization, setTogglingMonetization] = useState(false);

  const loadMonetization = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/hireme/monetization-status`);
      const data = await res.json();
      setMonetizationOn(!!data.enabled);
    } catch {
      // Ignorer
    }
  }, []);

  const toggleMonetization = async () => {
    setTogglingMonetization(true);
    try {
      const res = await fetch(`${API_URL}/api/hireme/admin/monetization-toggle`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ enabled: !monetizationOn }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur modification');
      setMonetizationOn(!!data.enabled);
      toast.success(
        data.enabled
          ? 'Monétisation ACTIVÉE (Tarifs normaux appliqués)'
          : 'Monétisation DÉSACTIVÉE (Mode Test Gratuit 0 FBU actif)'
      );
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Erreur basculement monétisation');
    } finally {
      setTogglingMonetization(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [s, o] = await Promise.all([
        fetch(`${API_URL}/api/hireme/admin/stats`, { headers }).then((r) => r.json()),
        fetch(`${API_URL}/api/hireme/admin/offers?limit=30`, { headers }).then((r) => r.json()),
      ]);
      if (s.error) throw new Error(s.error);
      setStats(s);
      setOffers(o.offers || []);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Erreur chargement Opportunités');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
    loadMonetization();
  }, [load, loadMonetization]);

  const runCollect = async () => {
    setCollecting(true);
    try {
      const res = await fetch(`${API_URL}/api/hireme/admin/collect`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Collecte échouée');
      toast.success(`Collecte OK — ${data.offerCount ?? data.totalCreated ?? 0} offres actives`);
      await load();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Collecte échouée');
    } finally {
      setCollecting(false);
    }
  };

  const refreshMs = stats?.refreshEveryMs || 300000;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <h2 className="text-2xl font-display font-bold text-white mb-2">Opportunités Burundi</h2>
          <p className="text-slate-400 text-sm">
            Catalogue, sources et collecte automatique (toutes les {Math.round(refreshMs / 60000)} min).
          </p>
        </div>
        <div className="flex gap-2">
          {/* Bouton Toggle Monétisation */}
          <Button
            onClick={toggleMonetization}
            disabled={togglingMonetization}
            className={`rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all ${
              monetizationOn
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-amber-600 hover:bg-amber-700 text-white'
            }`}
          >
            <DollarSign size={14} />
            {monetizationOn ? 'Monétisation : ACTIVE' : 'Monétisation : DÉSACTIVÉE (0 FBU)'}
          </Button>

          <Button
            onClick={load}
            variant="outline"
            size="sm"
            disabled={loading}
            className="border-white/10 hover:bg-white/5 rounded-full text-xs"
          >
            <RefreshCw size={14} className={`mr-1 ${loading ? 'animate-spin' : ''}`} /> Rafraîchir
          </Button>
          <Button
            onClick={runCollect}
            size="sm"
            disabled={collecting}
            className="bg-amber-700 hover:bg-amber-800 rounded-full text-xs"
          >
            <Zap size={14} className="mr-1" /> {collecting ? 'Collecte...' : 'Lancer collecte'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Candidats', value: stats?.candidates ?? '—', icon: Users },
          { label: 'Premium', value: stats?.premium ?? '—', icon: Crown },
          { label: 'Offres actives', value: stats?.offers ?? '—', icon: Briefcase },
          { label: 'Matchs', value: stats?.matches ?? '—', icon: Database },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-bold uppercase tracking-wider mb-2">
              <c.icon size={14} /> {c.label}
            </div>
            <p className="text-2xl font-display font-bold text-white">{c.value}</p>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <h3 className="text-white font-bold">Sources</h3>
        <div className="space-y-2">
          {(stats?.sources || []).length === 0 ? (
            <p className="text-slate-500 text-sm">Aucune source. Relance le serveur pour seed auto.</p>
          ) : (
            (stats?.sources || []).map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 flex flex-wrap justify-between gap-2"
              >
                <div>
                  <p className="text-white font-semibold text-sm">{s.name}</p>
                  <p className="text-xs text-slate-500">
                    {s.isActive ? 'Actif' : 'Inactif'} · santé {s.healthStatus || 'unknown'}
                    {s.lastCollectedAt
                      ? ` · ${new Date(s.lastCollectedAt).toLocaleString('fr-BI')}`
                      : ''}
                  </p>
                  {s.lastError && <p className="text-xs text-red-400 mt-1">{s.lastError}</p>}
                </div>
                {s.url && (
                  <a href={s.url} target="_blank" rel="noreferrer" className="text-xs text-accent hover:underline">
                    Ouvrir
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-white font-bold">Dernières offres</h3>
        <div className="space-y-2 max-h-[420px] overflow-y-auto custom-scrollbar">
          {offers.length === 0 ? (
            <p className="text-slate-500 text-sm">Aucune offre. Lance une collecte.</p>
          ) : (
            offers.map((o) => (
              <div key={o.id} className="rounded-xl border border-white/10 px-4 py-3">
                <p className="text-white text-sm font-semibold">{o.title}</p>
                <p className="text-xs text-slate-500">
                  {[o.organization, o.location, o.contractType, o.sourceName].filter(Boolean).join(' · ')}
                </p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

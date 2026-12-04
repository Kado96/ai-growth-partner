import { useCallback, useEffect, useState } from 'react';
import { Briefcase, RefreshCw, Users, Crown, Database, Zap, DollarSign, Power, Trash2, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { API_URL } from '@/lib/api';
import { toast } from 'sonner';

type Stats = {
  refreshEveryMs?: number;
  candidates?: number;
  premium?: number;
  offers?: number;
  matches?: number;
  sources?: Array<{ id: string; name: string; isActive: boolean; healthStatus?: string; lastCollectedAt?: string; lastError?: string | null; url?: string | null; offerCount?: number; activeOfferCount?: number }>;
};

type OfferRow = {
  id: string;
  title: string;
  organization?: string;
  location?: string;
  contractType?: string;
  sourceName?: string;
  isActive: boolean;
};

export default function AdminOpportunites({ token }: { token: string }) {
  const [stats, setStats] = useState<Stats | null>(null);
  const [offers, setOffers] = useState<OfferRow[]>([]);
  const [selectedSource, setSelectedSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [monetizationOn, setMonetizationOn] = useState(false);
  const [togglingMonetization, setTogglingMonetization] = useState(false);
  const [savingOffer, setSavingOffer] = useState(false);
  const [newOffer, setNewOffer] = useState({ title: '', organization: '', location: '', applyUrl: '', description: '', deadlineAt: '' });

  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [statsResponse, offersResponse] = await Promise.all([
        fetch(`${API_URL}/api/hireme/admin/stats`, { headers }),
        fetch(`${API_URL}/api/hireme/admin/offers?limit=100&includeInactive=1` + (selectedSource ? '&sourceName=' + encodeURIComponent(selectedSource) : ''), { headers }),
      ]);
      const statsData = await statsResponse.json();
      const offersData = await offersResponse.json();
      if (statsData.error) throw new Error(statsData.error);
      setStats(statsData);
      setOffers(offersData.offers || []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Erreur de chargement');
    } finally {
      setLoading(false);
    }
  }, [token, selectedSource]);

  useEffect(() => { load(); }, [load]);

  const loadMonetization = async () => {
    try {
      const response = await fetch(`${API_URL}/api/hireme/monetization-status`);
      const data = await response.json();
      setMonetizationOn(!!data.enabled);
    } catch { /* optionnel */ }
  };

  useEffect(() => { loadMonetization(); }, []);

  const toggleMonetization = async () => {
    setTogglingMonetization(true);
    try {
      const response = await fetch(`${API_URL}/api/hireme/admin/monetization-toggle`, { method: 'POST', headers, body: JSON.stringify({ enabled: !monetizationOn }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Erreur');
      setMonetizationOn(!!data.enabled);
      toast.success(data.enabled ? 'Monétisation activée' : 'Monétisation désactivée');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Erreur'); }
    finally { setTogglingMonetization(false); }
  };

  const runCollect = async () => {
    setCollecting(true);
    try {
      const response = await fetch(`${API_URL}/api/hireme/admin/collect`, { method: 'POST', headers });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Collecte échouée');
      toast.success(`Collecte terminée — ${data.offerCount ?? data.totalCreated ?? 0} offres`);
      load();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Collecte échouée'); }
    finally { setCollecting(false); }
  };

  const toggleOffer = async (offer: OfferRow) => {
    try {
      const response = await fetch(`${API_URL}/api/hireme/admin/offers/${offer.id}`, { method: 'PATCH', headers, body: JSON.stringify({ isActive: !offer.isActive }) });
      if (!response.ok) throw new Error('Impossible de modifier cette offre');
      toast.success(offer.isActive ? 'Offre désactivée' : 'Offre réactivée');
      load();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Erreur de modification'); }
  };

  const deleteOffer = async (offer: OfferRow) => {
    if (!window.confirm(`Supprimer définitivement « ${offer.title} » ?`)) return;
    try {
      const response = await fetch(`${API_URL}/api/hireme/admin/offers/${offer.id}`, { method: 'DELETE', headers });
      if (!response.ok) throw new Error('Impossible de supprimer cette offre');
      toast.success('Offre supprimée');
      load();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Erreur de suppression'); }
  };

  const addOffer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newOffer.title.trim()) return toast.error('Le titre de l’offre est requis');
    setSavingOffer(true);
    try {
      const response = await fetch(`${API_URL}/api/hireme/admin/offers`, { method: 'POST', headers, body: JSON.stringify(newOffer) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Impossible d’ajouter l’offre');
      setNewOffer({ title: '', organization: '', location: '', applyUrl: '', description: '', deadlineAt: '' });
      toast.success('Offre ajoutée');
      load();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Erreur d’ajout'); }
    finally { setSavingOffer(false); }
  };

  const inputField = (id: string, label: string, value: string, onChange: (value: string) => void, type = 'text') => (
    <label htmlFor={id} className="space-y-1 text-xs text-slate-400">
      <span>{label}</span>
      <input id={id} name={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-accent" />
    </label>
  );

  const cards = [
    { label: 'Candidats', value: stats?.candidates ?? '—', icon: Users },
    { label: 'Premium', value: stats?.premium ?? '—', icon: Crown },
    { label: 'Offres actives', value: stats?.offers ?? '—', icon: Briefcase },
    { label: 'Matchs', value: stats?.matches ?? '—', icon: Database },
  ];

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <div className="flex flex-wrap justify-between items-end gap-4">
        <div>
          <h2 className="text-2xl font-display font-bold text-white mb-2">Opportunités Burundi</h2>
          <p className="text-slate-400 text-sm">Gestion des sources et des offres. Le profil et le CV sont dans l’espace candidat.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button id="toggle-opportunities-monetization" name="toggle_opportunities_monetization" onClick={toggleMonetization} disabled={togglingMonetization} className="rounded-full text-xs bg-amber-600 hover:bg-amber-700"><DollarSign size={14} /> {monetizationOn ? 'Monétisation active' : 'Monétisation désactivée'}</Button>
          <Button id="refresh-opportunities-data" name="refresh_opportunities_data" onClick={load} variant="outline" size="sm" disabled={loading} className="border-white/10 rounded-full text-xs"><RefreshCw size={14} className={loading ? 'mr-1 animate-spin' : 'mr-1'} /> Rafraîchir</Button>
          <Button id="collect-opportunities-now" name="collect_opportunities_now" onClick={runCollect} size="sm" disabled={collecting} className="bg-amber-700 hover:bg-amber-800 rounded-full text-xs"><Zap size={14} /> {collecting ? 'Collecte...' : 'Lancer collecte'}</Button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((card) => <div key={card.label} className="rounded-2xl border border-white/10 bg-white/5 p-4"><div className="flex items-center gap-2 text-slate-400 text-xs font-bold uppercase tracking-wider mb-2"><card.icon size={14} /> {card.label}</div><p className="text-2xl font-display font-bold text-white">{card.value}</p></div>)}
      </div>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
        <div className="flex items-center gap-2"><Plus size={18} className="text-accent" /><h3 className="text-white font-bold">Ajouter une offre manuellement</h3></div>
        <form id="add-opportunity-form" name="add_opportunity_form" onSubmit={addOffer} className="grid md:grid-cols-2 gap-3">
          {inputField('opportunity-title', 'Titre *', newOffer.title, (value) => setNewOffer({ ...newOffer, title: value }))}
          {inputField('opportunity-organization', 'Organisation', newOffer.organization, (value) => setNewOffer({ ...newOffer, organization: value }))}
          {inputField('opportunity-location', 'Localisation', newOffer.location, (value) => setNewOffer({ ...newOffer, location: value }))}
          {inputField('opportunity-application-url', 'Lien de candidature', newOffer.applyUrl, (value) => setNewOffer({ ...newOffer, applyUrl: value }), 'url')}
          {inputField('opportunity-deadline', 'Date limite', newOffer.deadlineAt, (value) => setNewOffer({ ...newOffer, deadlineAt: value }), 'date')}
          <label htmlFor="opportunity-description" className="space-y-1 text-xs text-slate-400 md:col-span-2"><span>Description</span><textarea id="opportunity-description" name="opportunity_description" value={newOffer.description} onChange={(event) => setNewOffer({ ...newOffer, description: event.target.value })} className="min-h-20 w-full rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-accent" /></label>
          <Button id="submit-new-opportunity" name="submit_new_opportunity" type="submit" disabled={savingOffer} className="md:col-span-2 w-fit"><Plus size={15} /> {savingOffer ? 'Ajout...' : 'Ajouter l’offre'}</Button>
        </form>
      </section>

      <section className="space-y-3">
        <h3 className="text-white font-bold">Sources d’offres du Burundi</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(stats?.sources || []).map((source) => <button id={'filter-source-' + source.id} name={'filter_source_' + source.id} key={source.id} type="button" onClick={() => setSelectedSource(selectedSource === source.name ? '' : source.name)} className={'rounded-xl border p-3 text-left ' + (selectedSource === source.name ? 'border-accent bg-accent/10' : 'border-white/10 bg-white/[0.03]')}>
            <p className="text-white text-sm font-semibold">{source.name}</p><p className="text-xs text-slate-400">{source.activeOfferCount ?? 0} actives · {source.offerCount ?? 0} total</p>
          </button>)}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-white font-bold">Offres ({offers.length})</h3>
        <div className="space-y-2 max-h-[520px] overflow-y-auto custom-scrollbar">
          {offers.length === 0 ? <p className="text-slate-500 text-sm">Aucune offre.</p> : offers.map((offer) => (
            <div key={offer.id} className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${offer.isActive ? 'border-white/10' : 'border-red-500/20 opacity-60'}`}>
              <div className="min-w-0"><p className="text-white text-sm font-semibold">{offer.title}</p><p className="text-xs text-slate-500">{[offer.organization, offer.location, offer.contractType, offer.sourceName].filter(Boolean).join(' · ')}</p><p className={offer.isActive ? 'text-emerald-400 text-[11px]' : 'text-red-400 text-[11px]'}>{offer.isActive ? 'Active' : 'Désactivée'}</p></div>
              <div className="flex gap-2"><Button id={`toggle-opportunity-${offer.id}`} name={`toggle_opportunity_${offer.id}`} type="button" variant="outline" size="sm" onClick={() => toggleOffer(offer)} className="border-white/10 text-xs"><Power size={14} /> {offer.isActive ? 'Désactiver' : 'Activer'}</Button><Button id={`delete-opportunity-${offer.id}`} name={`delete_opportunity_${offer.id}`} type="button" variant="destructive" size="sm" onClick={() => deleteOffer(offer)}><Trash2 size={14} /></Button></div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

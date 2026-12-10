import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useHireMeAuth } from '@/hooks/use-hireme-auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Briefcase, Check, Plus, Sparkles, X } from 'lucide-react';

// Suggestions prédéfinies de postes / filières fréquentes au Burundi
const SUGGESTED_ROLES = [
  'Informatique & Développement Web',
  'Comptabilité & Finance',
  'Ressources Humaines (RH)',
  'Administration & Gestion',
  'Gestion de Projet / Coordination',
  'Suivi & Évaluation (MEAL)',
  'Logistique & Achats',
  'Santé, Médical & Nutrition',
  'Communication & Marketing',
  'Droit & Juridique',
  'Enseignement & Formation',
  'Audit & Contrôle de gestion',
];

export default function HireMeRegister() {
  const { register } = useHireMeAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    targetCountry: 'Burundi',
    password: '',
  });

  // Sélection multiple de postes / intitulés cibles
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [customRoleInput, setCustomRoleInput] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const toggleRole = (role: string) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const addCustomRole = (e?: React.MouseEvent | React.KeyboardEvent) => {
    if (e) e.preventDefault();
    const clean = customRoleInput.trim();
    if (!clean) return;
    if (!selectedRoles.includes(clean)) {
      setSelectedRoles((prev) => [...prev, clean]);
    }
    setCustomRoleInput('');
  };

  const removeRole = (role: string) => {
    setSelectedRoles((prev) => prev.filter((r) => r !== role));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        targetCountry: form.targetCountry,
        password: form.password,
        targetRoles: selectedRoles,
      });
      // Rediriger directement vers le catalogue avec ses postes sélectionnés
      navigate('/opportunites/offres');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Inscription impossible');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto">
      <h1 className="font-display text-2xl font-bold mb-2">Créer un compte gratuit</h1>
      <p className="text-sm text-slate-600 mb-6">
        Free : catalogue + 1 annonce personnalisée / mois par email. CV et matching avancé = Premium.
      </p>
      <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="firstName">Prénom</Label>
            <Input
              id="firstName"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="lastName">Nom</Label>
            <Input
              id="lastName"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="phone">Numéro WhatsApp (pour alertes opportunités)</Label>
          <Input
            id="phone"
            type="tel"
            placeholder="+257 79 00 00 00"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            required
          />
          <p className="text-[11px] text-slate-500">
            Recommandé : recevez directement les opportunités ciblées sur votre WhatsApp.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="targetCountry">Pays d'exercice souhaité</Label>
          <select
            id="targetCountry"
            value={form.targetCountry}
            onChange={(e) => setForm({ ...form, targetCountry: e.target.value })}
            className="w-full text-sm font-medium bg-white border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-600 cursor-pointer"
          >
            <option value="Burundi">Burundi (Recommandé)</option>
            <option value="Rwanda">Rwanda</option>
            <option value="RDC">RDC (Congo)</option>
            <option value="Kenya">Kenya</option>
            <option value="Tanzanie">Tanzanie</option>
            <option value="Ouganda">Ouganda</option>
            <option value="International">International / Télétravail</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Mot de passe</Label>
          <Input
            id="password"
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            minLength={6}
            required
          />
        </div>

        {/* --- Bloc Intitulé / Postes Cibles (Choix Multiple) --- */}
        <div className="pt-2 border-t border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <Label className="flex items-center gap-1.5 text-slate-800 font-semibold">
              <Briefcase className="w-4 h-4 text-amber-700" />
              Intitulés ou Postes recherchés (Choix multiple)
            </Label>
            <span className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full font-medium">
              {selectedRoles.length} sélectionné{selectedRoles.length > 1 ? 's' : ''}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            Sélectionnez un ou plusieurs postes pour voir en priorité les annonces qui vous correspondent dès votre connexion :
          </p>

          {/* Badges de suggestions cliquables */}
          <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto p-1 bg-slate-50 rounded-xl border border-slate-200">
            {SUGGESTED_ROLES.map((role) => {
              const active = selectedRoles.includes(role);
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => toggleRole(role)}
                  className={`text-xs px-2.5 py-1.5 rounded-lg font-medium transition-all flex items-center gap-1 ${
                    active
                      ? 'bg-amber-700 text-white shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-200 hover:border-amber-500 hover:text-amber-800'
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                  {role}
                </button>
              );
            })}
          </div>

          {/* Saisie d'un intitulé libre */}
          <div className="flex gap-2">
            <Input
              id="custom-role"
              name="custom_role"
              placeholder="Autre poste (ex: Développeur React, Chauffeur...)"
              value={customRoleInput}
              onChange={(e) => setCustomRoleInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomRole();
                }
              }}
              className="text-xs"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addCustomRole}
              className="text-xs shrink-0 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter
            </Button>
          </div>

          {/* Liste des postes sélectionnés */}
          {selectedRoles.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {selectedRoles.map((role) => (
                <span
                  key={role}
                  className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 border border-amber-300 text-xs px-2 py-0.5 rounded-full font-medium"
                >
                  {role}
                  <button
                    type="button"
                    onClick={() => removeRole(role)}
                    className="hover:text-red-700 focus:outline-none"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" className="w-full bg-amber-700 hover:bg-amber-800" disabled={loading}>
          {loading ? 'Création...' : 'Créer mon compte & voir mes offres'}
        </Button>
      </form>
      <p className="text-sm text-slate-600 mt-4 text-center">
        Déjà inscrit ?{' '}
        <Link to="/opportunites/login" className="text-amber-800 font-semibold">
          Se connecter
        </Link>
      </p>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { 
  ArrowRight, 
  Crown, 
  FileText, 
  Mail, 
  MessageCircle, 
  Sparkles, 
  Tag, 
  Upload, 
  CheckCircle2, 
  AlertCircle, 
  User, 
  Briefcase, 
  MapPin, 
  Calendar,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  TrendingUp,
  X
} from 'lucide-react';
import { useHireMeAuth } from '@/hooks/use-hireme-auth';
import { API_URL } from '@/lib/api';
import { checkoutPremium, getHireMeToken, hiremeApi } from '@/lib/hiremeApi';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface MatchItem {
  id: string;
  offerId?: string;
  score: number;
  title: string;
  organization?: string;
  location?: string;
  reasons?: string[] | string;
}

export default function HireMeDashboard() {
  const { user, plan, loading, refresh } = useHireMeAuth();
  const [searchParams] = useSearchParams();
  const targetOfferId = searchParams.get('targetOfferId');

  const [province, setProvince] = useState('');
  const [commune, setCommune] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsappConsent, setWhatsappConsent] = useState(false);
  const [summary, setSummary] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [skillsList, setSkillsList] = useState<string[]>([]);
  const [profileValidated, setProfileValidated] = useState(false);
  const [educationText, setEducationText] = useState('');
  const [experienceText, setExperienceText] = useState('');
  const [languagesText, setLanguagesText] = useState('');
  const [availability, setAvailability] = useState('immediate');
  const [showCvPreview, setShowCvPreview] = useState(false);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [paying, setPaying] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generatingTailor, setGeneratingTailor] = useState(false);
  const [tailorResult, setTailorResult] = useState<{ cvSummary?: string; coverLetter?: string } | null>(null);

  const [matches, setMatches] = useState<MatchItem[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    hiremeApi
      .me()
      .then((data) => {
        setProvince(data.profile?.province || '');
        setCommune(data.profile?.commune || '');
        setPhone(data.user?.phone || '');
        setWhatsappConsent(!!data.user?.whatsappNotifConsent);
        setSummary(data.profile?.summary || '');
        const skills = data.profile?.skills;
        if (Array.isArray(skills)) {
          const list = skills
            .map((s: unknown) => (typeof s === 'string' ? s : (s as { name?: string })?.name || ''))
            .filter(Boolean);
          setSkillsList(list);
          setSkillsText(list.join(', '));
        }
        setProfileValidated(!!data.profile?.profileValidated);
        setEducationText(Array.isArray(data.profile?.education) ? data.profile.education.map((item: unknown) => typeof item === 'string' ? item : (item as { title?: string; degree?: string })?.title || (item as { degree?: string })?.degree || '').filter(Boolean).join('\n') : '');
        setExperienceText(Array.isArray(data.profile?.experience) ? data.profile.experience.map((item: unknown) => typeof item === 'string' ? item : (item as { title?: string; role?: string })?.title || (item as { role?: string })?.role || '').filter(Boolean).join('\n') : '');
        setLanguagesText(Array.isArray(data.profile?.languages) ? data.profile.languages.map((item: unknown) => typeof item === 'string' ? item : (item as { name?: string })?.name || '').filter(Boolean).join(', ') : '');
        setAvailability(data.profile?.preferences?.availability || 'immediate');
      })
      .catch(() => undefined);

    if ((plan?.code || user.planCode) === 'PREMIUM') {
      hiremeApi
        .matches()
        .then((d) => {
          setMatches(
            (d.matches || []).map(
              (m: {
                id: string;
                jobOfferId?: string;
                score: number;
                reasons?: string[] | string;
                offer?: { id?: string; title?: string; organization?: string; location?: string };
              }) => ({
                id: m.offer?.id || m.jobOfferId || m.id,
                offerId: m.offer?.id || m.jobOfferId,
                score: m.score,
                title: m.offer?.title || 'Opportunité',
                organization: m.offer?.organization,
                location: m.offer?.location,
                reasons: m.reasons,
              })
            )
          );
        })
        .catch(() => undefined);
    }
  }, [user, plan?.code]);

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center space-y-3">
        <div className="w-10 h-10 border-4 border-amber-700 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-slate-500 font-medium">Chargement de votre espace candidat...</p>
      </div>
    );
  }

  if (!user) return <Navigate to="/opportunites/login" replace />;

  const isPremium = (plan?.code || user.planCode) === 'PREMIUM';

  const saveBasics = async () => {
    setMsg('');
    setErr('');
    try {
      await hiremeApi.updateProfile({
        province,
        commune,
        phone,
        whatsappNotifConsent: isPremium ? whatsappConsent : false,
        summary,
        skills: skillsList,
        education: educationText.split('\n').map((item) => item.trim()).filter(Boolean),
        experience: experienceText.split('\n').map((item) => item.trim()).filter(Boolean),
        languages: languagesText.split(',').map((item) => item.trim()).filter(Boolean),
        preferences: { availability },
        profileValidated,
      });
      setMsg('Informations de profil mises à jour avec succès.');
      await refresh();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Erreur de mise à jour');
    }
  };

  const handleUploadCv = async (file: File) => {
    setUploading(true);
    setMsg('');
    setErr('');
    try {
      const token = getHireMeToken();
      const formData = new FormData();
      formData.append('cv', file);

      const res = await fetch(`${API_URL}/api/hireme/cv/upload`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Échec de l'analyse du CV");

      setMsg('CV téléversé et analysé avec succès par notre IA !');
      await refresh();
      // Rafraîchir les données
      const meData = await hiremeApi.me();
      setSummary(meData.profile?.summary || '');
      const skills = meData.profile?.skills;
      if (Array.isArray(skills)) {
        const list = skills
          .map((s: unknown) => (typeof s === 'string' ? s : (s as { name?: string })?.name || ''))
          .filter(Boolean);
        setSkillsList(list);
        setSkillsText(list.join(', '));
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Erreur upload CV');
    } finally {
      setUploading(false);
    }
  };

  const handleGenerateTailoredCv = async () => {
    if (!targetOfferId) return;
    setGeneratingTailor(true);
    setMsg('');
    setErr('');
    try {
      const token = getHireMeToken();
      const res = await fetch(`${API_URL}/api/hireme/application/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ jobOfferId: targetOfferId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Génération de l'adaptation impossible");
      setTailorResult(data);
      setMsg('Votre CV et lettre de motivation adaptés pour cette offre ont été générés avec succès !');
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Génération impossible');
    } finally {
      setGeneratingTailor(false);
    }
  };


  const saveAndRefreshProfile = async () => {
    await saveBasics();
  };

  const printCv = () => {
    setShowCvPreview(true);
    window.setTimeout(() => window.print(), 150);
  };

  const goPremium = async (offerId = 'hireme_standard') => {
    setPaying(true);
    setErr('');
    try {
      const data = await checkoutPremium(user.email, window.location.href, offerId);
      if (data?.redirectUrl) {
        window.location.href = data.redirectUrl;
      } else {
        setMsg('Demande transmise. Vérifiez votre boîte mail.');
      }
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Erreur de checkout');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      {/* En-tête profil candidat */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-amber-700 text-white flex items-center justify-center text-2xl font-black shadow-md">
            {user.firstName ? user.firstName.charAt(0).toUpperCase() : 'C'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-extrabold text-slate-900">
                {user.firstName} {user.lastName}
              </h1>
              {isPremium ? (
                <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-[11px] font-bold py-0.5">
                  <Crown className="h-3 w-3" /> PREMIUM
                </Badge>
              ) : (
                <Badge variant="outline" className="text-slate-600 border-slate-300 text-[11px] font-semibold">
                  COMPTE GRATUIT
                </Badge>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5 flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5" /> {user.email}
              {phone && ` • 📞 ${phone}`}
            </p>
          </div>
        </div>

        {/* Action Upgrade ou Badge Premium */}
        <div>
          {isPremium ? (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600 shrink-0" />
              <div>
                <p className="font-bold">Abonnement actif</p>
                <p className="text-[11px] text-emerald-700">Accès illimité aux alertes WhatsApp et au matching IA.</p>
              </div>
            </div>
          ) : (
            <Button
              onClick={() => goPremium('hireme_standard')}
              disabled={paying}
              className="bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white font-bold px-5 py-2.5 rounded-xl shadow-md gap-2"
            >
              <Crown className="h-4 w-4" />
              Passer au Premium (5 000 FBU / mois)
            </Button>
          )}
        </div>
      </section>

      {/* Messages de retour */}
      {msg && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs font-semibold text-red-900 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {/* BANDEAU SI REDIRECTION DEPUIS UNE OFFRE PRÉCISE (targetOfferId) */}
      {targetOfferId && (
        <section className="rounded-3xl border-2 border-amber-300 bg-amber-50/80 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
              <Sparkles className="h-4 w-4 text-amber-700" />
              Génération de CV ciblé pour l&apos;offre sélectionnée
            </div>
            <Link to="/opportunites" className="text-xs text-amber-800 hover:underline">
              Changer d&apos;offre
            </Link>
          </div>
          <p className="text-xs text-slate-700">
            Cliquez ci-dessous pour analyser cette opportunité et adapter automatiquement la structure de votre profil
            ainsi qu&apos;une lettre de motivation sur mesure.
          </p>
          <Button
            onClick={handleGenerateTailoredCv}
            disabled={generatingTailor}
            className="bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-xl"
          >
            {generatingTailor ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                Génération de l&apos;adaptation IA en cours...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 mr-2" />
                Générer mon dossier de candidature adapté
              </>
            )}
          </Button>

          {/* Rendu du résultat adapté */}
          {tailorResult && (
            <div className="mt-4 p-5 bg-white rounded-2xl border border-amber-200 space-y-4 text-xs">
              <h3 className="font-bold text-slate-900 text-sm">Lettre de motivation générée sur mesure :</h3>
              <div className="p-4 bg-slate-50 rounded-xl whitespace-pre-wrap text-slate-700 leading-relaxed font-sans border border-slate-200">
                {tailorResult.coverLetter || tailorResult.cvSummary || 'Dossier généré prêt à être exporté.'}
              </div>
            </div>
          )}
        </section>
      )}

      {/* GRILLE CENTRALE : Gestion CV à gauche + Coordonnées & Alertes à droite */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Colonne 1 & 2 : ESPACE CV ET COMPÉTENCES IA */}
        <div className="lg:col-span-2 space-y-6">
          <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-amber-700" />
                <h2 className="font-display font-bold text-lg text-slate-900">Mon Curriculum Vitae (CV)</h2>
              </div>
              <span className="text-xs font-semibold text-slate-500">Formats supportés : PDF, DOC, DOCX, TXT</span>
            </div>

            {/* Zone de Drag & Drop pour le CV */}
            <div
              onClick={() => fileRef.current?.click()}
              className="border-2 border-dashed border-amber-300 hover:border-amber-500 bg-amber-50/30 hover:bg-amber-50/60 rounded-2xl p-8 text-center cursor-pointer transition-all space-y-3"
            >
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadCv(file);
                }}
              />
              <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto shadow-inner">
                {uploading ? (
                  <div className="w-6 h-6 border-2 border-amber-800 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Upload className="h-6 w-6" />
                )}
              </div>
              <div>
                <p className="font-bold text-slate-900 text-sm">
                  {uploading ? 'Analyse intelligente de votre CV...' : 'Cliquez pour importer ou glissez votre CV ici'}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  L&apos;IA extrait automatiquement vos compétences et vos expériences pour vous matcher aux meilleures offres.
                </p>
              </div>
            </div>

            {/* Compétences détectées par l'IA */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-700" />
                  Compétences extraites & identifiées
                </Label>
                <span className="text-xs text-slate-400">{skillsList.length} compétence(s)</span>
              </div>
              {skillsList.length > 0 ? (
                <div className="flex flex-wrap gap-2 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  {skillsList.map((skill, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center gap-1 rounded-xl bg-white border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-800 shadow-sm"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 text-xs text-slate-500 text-center border border-dashed border-slate-200">
                  Aucun CV analysé pour le moment. Importez votre fichier pour extraire vos compétences.
                </div>
              )}
            </div>

            {/* Résumé de profil professionnel */}
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Résumé du profil / Biographie
              </Label>
              <Textarea
                rows={4}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Votre profil professionnel, années d'expérience et objectifs..."
                className="text-xs bg-slate-50 border-slate-200 rounded-xl leading-relaxed"
              />
            </div>
          </section>


          {/* PROFIL QUICKSALES TRANSFÉRÉ ET CRÉATEUR DE CV */}
          <section className="rounded-3xl border border-blue-200 bg-blue-50/40 p-6 sm:p-8 space-y-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 pb-4">
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">Mon profil professionnel & mon CV</h2>
                <p className="text-xs text-slate-600 mt-1">Profil QuickSales transféré dans Kora Agency pour les candidatures et le matching.</p>
              </div>
              <Button id="print-candidate-cv" name="print_candidate_cv" type="button" onClick={printCv} className="bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs">
                <FileText className="h-4 w-4 mr-2" /> Aperçu / imprimer mon CV
              </Button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="candidate-education-profile" className="text-xs font-bold text-slate-700">Études et diplômes</Label>
                <Textarea id="candidate-education-profile" name="candidate_education_profile" value={educationText} onChange={(event) => setEducationText(event.target.value)} placeholder="Un diplôme par ligne" rows={3} className="bg-white border-blue-100 rounded-xl text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="candidate-experience-profile" className="text-xs font-bold text-slate-700">Expériences professionnelles</Label>
                <Textarea id="candidate-experience-profile" name="candidate_experience_profile" value={experienceText} onChange={(event) => setExperienceText(event.target.value)} placeholder="Une expérience par ligne" rows={3} className="bg-white border-blue-100 rounded-xl text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="candidate-languages-profile" className="text-xs font-bold text-slate-700">Langues</Label>
                <Input id="candidate-languages-profile" name="candidate_languages_profile" value={languagesText} onChange={(event) => setLanguagesText(event.target.value)} placeholder="Français, Kirundi, Anglais" className="bg-white border-blue-100 rounded-xl text-xs" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="candidate-availability-profile" className="text-xs font-bold text-slate-700">Disponibilité</Label>
                <select id="candidate-availability-profile" name="candidate_availability_profile" value={availability} onChange={(event) => setAvailability(event.target.value)} className="w-full h-10 rounded-xl border border-blue-100 bg-white px-3 text-xs text-slate-700">
                  <option value="immediate">Immédiate</option>
                  <option value="1_month">Sous 1 mois</option>
                  <option value="3_months">Sous 3 mois</option>
                  <option value="freelance">Missions / Freelance</option>
                  <option value="unavailable">Indisponible</option>
                </select>
              </div>
            </div>
            <Button id="save-candidate-profile" name="save_candidate_profile" type="button" onClick={saveAndRefreshProfile} className="bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs">
              Enregistrer mon profil CV
            </Button>
          </section>
          {showCvPreview && (
            <section id="candidate-cv-preview" className="rounded-3xl border border-slate-300 bg-white p-8 shadow-sm space-y-5 print:shadow-none">
              <div className="flex justify-between items-start gap-4">
                <div>
                  <h2 className="text-2xl font-display font-black text-slate-900">{user.firstName} {user.lastName}</h2>
                  <p className="text-sm font-semibold text-amber-800">{summary ? summary.split(/[.!?]/)[0] : 'Profil professionnel'}</p>
                  <p className="text-xs text-slate-500">{user.email} · {phone} · {province}{commune ? ', ' + commune : ''}</p>
                </div>
                <Button id="close-candidate-cv-preview" name="close_candidate_cv_preview" type="button" variant="outline" onClick={() => setShowCvPreview(false)} className="text-xs print:hidden">Fermer</Button>
              </div>
              <div className="border-t border-slate-200 pt-4">
                <h3 className="font-bold text-slate-900 mb-2">Profil</h3>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{summary || 'Ajoutez une présentation professionnelle dans votre profil.'}</p>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 mb-2">Compétences</h3>
                <p className="text-sm text-slate-700">{skillsList.join(' · ') || 'Non renseignées'}</p>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 mb-2">Expérience</h3>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{experienceText || 'Non renseignée'}</p>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 mb-2">Formation</h3>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{educationText || 'Non renseignée'}</p>
              </div>
              <div>
                <h3 className="font-bold text-slate-900 mb-2">Langues</h3>
                <p className="text-sm text-slate-700">{languagesText || 'Non renseignées'}</p>
              </div>
            </section>
          )}
          {/* OFFRES MATCHÉES AVEC SCORE IA (Si Premium) */}
          {isPremium && (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-emerald-600" />
                  <h2 className="font-display font-bold text-lg text-slate-900">
                    Opportunités recommandées pour votre profil
                  </h2>
                </div>
                <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  Matching IA
                </span>
              </div>

              {matches.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Aucune offre ne correspond encore à 100% à vos compétences actuelles. Le cron de collecte tourne toutes les 5 minutes.
                </p>
              ) : (
                <div className="space-y-3">
                  {matches.slice(0, 5).map((match) => (
                    <div
                      key={match.id}
                      className="p-4 rounded-2xl border border-slate-200 hover:border-amber-300 bg-slate-50/50 hover:bg-white transition-all flex items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <Link to={`/opportunites/offre/${match.offerId || match.id}`} className="hover:text-amber-800">
                          <h3 className="font-bold text-sm text-slate-900">{match.title}</h3>
                        </Link>
                        <p className="text-xs text-slate-500 flex items-center gap-2">
                          {match.organization && <span>🏢 {match.organization}</span>}
                          {match.location && <span>📍 {match.location}</span>}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs font-black px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                          {match.score}% match
                        </span>
                        <Button asChild size="sm" variant="outline" className="h-8 text-xs font-bold">
                          <Link to={`/opportunites/offre/${match.offerId || match.id}`}>Voir</Link>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Colonne 3 : COORDONNÉES, ALIGNEMENT & NOTIFICATIONS */}
        <div className="space-y-6">
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <h2 className="font-display font-bold text-base text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
              <User className="h-4 w-4 text-amber-700" />
              Mes Coordonnées
            </h2>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-600">Province de résidence</Label>
                <Input
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  placeholder="Ex: Bujumbura Mairie, Gitega..."
                  className="text-xs bg-slate-50 border-slate-200 rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-600">Commune</Label>
                <Input
                  value={commune}
                  onChange={(e) => setCommune(e.target.value)}
                  placeholder="Ex: Mukaza, Ntahangwa, Muha..."
                  className="text-xs bg-slate-50 border-slate-200 rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold text-slate-600">Numéro WhatsApp (pour alertes)</Label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Ex: +257 69 00 00 00"
                  className="text-xs bg-slate-50 border-slate-200 rounded-xl"
                />
              </div>

              {/* Consentement WhatsApp */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={whatsappConsent}
                    disabled={!isPremium}
                    onChange={(e) => setWhatsappConsent(e.target.checked)}
                    className="mt-1 rounded text-amber-700 focus:ring-amber-600"
                  />
                  <span className="text-xs text-slate-600">
                    Recevoir les alertes d&apos;offres urgentes directement sur WhatsApp{' '}
                    {!isPremium && <span className="text-amber-800 font-bold">(Réservé Premium)</span>}
                  </span>
                </label>
              </div>

              <Button onClick={saveBasics} className="w-full bg-amber-700 hover:bg-amber-800 text-white font-bold rounded-xl text-xs h-10">
                Enregistrer les modifications
              </Button>
            </div>
          </section>

          {/* Carte Résumé Avantages Forfait */}
          <section className="rounded-3xl border border-slate-200 bg-slate-50 p-6 space-y-3 text-xs text-slate-600">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Vos avantages Candidat
            </h3>
            <ul className="space-y-2 pt-1">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>Accès complet et illimité au catalogue d&apos;offres du Burundi.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>Extraction automatique et structuration de profil par IA.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>Alertes WhatsApp immédiates pour toute nouvelle offre (Premium).</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                <span>Génération illimitée de CV et lettres adaptés par IA (Premium).</span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}

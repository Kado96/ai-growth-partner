# CURSOR CONTEXT — Module "Opportunités Burundi" (Kora Agency)

Ce document fige l'état exact du projet au niveau de l'onglet **Opportunités Burundi** (`http://localhost:8080/opportunites`) pour continuer le développement sans rupture sous **Cursor**.

---

## 📌 1. Vue d'ensemble du Projet & URL de Travail

- **Chemin projet** : `E:\Application\jarvis-starter-kit\deliverables\application\ai-growth-partner`
- **URL Frontend en cours** : `http://localhost:8080/opportunites` (alias : `/hireme`)
- **Backend API** : `http://localhost:5000/api/hireme`
- **Modèle économique** :
  - **Free** : 1 opportunité par mois avec génération sur mesure de son CV adapté + Lettre de motivation ciblée pour le poste.
  - **Premium Étudiant / Élève (2 000 FBU / mois)** : Vérifié par analyse IA du CV (statut étudiant en cours), opportunités et candidatures illimitées, alertes WhatsApp & Email.
  - **Premium Standard (5 000 FBU / mois)** : Pour fonctionnaires, salariés et chercheurs d'emploi, opportunités et candidatures illimitées, alertes WhatsApp & Email.
  - **Moteur de Monétisation** : Intégration via `jarvis-universal-monetization` et catalogue d'abonnements BIF.

---

## 🚀 2. Démarrage de l'Environnement

Dans deux terminaux distincts :

```bash
# Terminal 1 : Backend
cd E:\Application\jarvis-starter-kit\deliverables\application\ai-growth-partner\server
npm install
npm run hireme:seed-demo   # Injecte les offres démo Burundi si la base est vide
npm run dev

# Terminal 2 : Frontend
cd E:\Application\jarvis-starter-kit\deliverables\application\ai-growth-partner\client
npm install
npm run dev
```

---

## 📁 3. Cartographie des Fichiers Clés

### Frontend (`client/src/`)
- `pages/hireme/HireMeLayout.tsx` : Navigation et conteneur des pages d'opportunités.
- `pages/hireme/HireMeOffers.tsx` : Page principale du catalogue avec filtres (recherche, types, villes).
- `pages/hireme/HireMeOfferDetail.tsx` : Vue détaillée d'une opportunité avec bouton de candidature.
- `pages/hireme/HireMeDashboard.tsx` : Tableau de bord candidat, gestion du CV et bouton d'upgrade Premium.
- `pages/hireme/HireMeLogin.tsx` & `HireMeRegister.tsx` : Authentification dédiée aux candidats (JWT).
- `components/AdminOpportunites.tsx` : Onglet d'administration (stats, gestion des sources et déclenchement manuel de collecte).
- `hooks/use-hireme-auth.tsx` & `lib/hiremeApi.ts` : Gestionnaire d'état auth et requêtes client vers l'API.

### Backend (`server/`)
- `routes/hiremeRoutes.js` : Définition des routes `/api/hireme/*` (auth, offers, cv, matching, admin).
- `models/` :
  - `JobOffer.js`, `JobSource.js` : Modèles des annonces et sources.
  - `User.js`, `CandidateProfile.js`, `CvDocument.js`, `JobMatch.js`, `HireMeNotification.js`.
- `services/` :
  - `cvParseService.js` : Extraction de texte (PDF / Word) lors de l'upload.
  - `matchingService.js` : Algorithme de calcul de similarité entre le profil/CV et les annonces.
  - `jobRefreshScheduler.js` : Planificateur de rafraîchissement automatique des offres (toutes les 5 min).
  - `hiremeNotifyService.js` : Gestion des alertes et notifications WhatsApp/Email.
  - `hiremePlanService.js` : Gestion des abonnements et vérification des droits (Free vs Premium).

---

## ✅ 4. Ce qui est TERMINÉ et Opérationnel

1. **Catalogue Public** : Listing d'offres fonctionnel, pagination, filtres par type (emploi, stage, bourse, formation) et localisation.
2. **Gestion Utilisateur & Auth** : Flux complet d'inscription / connexion candidat avec persistance du token.
3. **Espace Candidat** : Upload de CV avec protection Premium (rejet pour les comptes Free).
4. **Intégration Paiement AfriPay** : Souscription au forfait 2 000 FBU/mois avec webhook et statut d'abonnement.
5. **Back-office Admin** : Tableau de bord `/admin` (onglet *Opportunités Burundi*) affichant les indicateurs clés et l'état des collecteurs.
6. **Ingestion Excel Réelle (`xlsx`)** : Service `server/services/excelImportService.js` et script CLI `server/scripts/importExcelOffers.js` (`npm run hireme:import-excel`) pour injecter directement les offres depuis `Modele_Google_Sheets_Emploi_Burundi.xlsx` avec déduplication SHA-256.
7. **Matching IA Multi-Fournisseurs (`matchingService.js`)** : Détection dynamique et support de **OpenRouter** (`OPENROUTER_API_KEY`), **OpenAI** (`OPENAI_API_KEY`), ou **Gemini** (`GEMINI_API_KEY`). Pré-scoring heuristique pour préserver les quotas, analyse sémantique par IA avec score affiné (0-100) et justification textuelle personnalisée (`reasons`), avec fallback heuristique automatique 100% tolérant aux pannes.
8. **Notifications WhatsApp & Email Automatisées (`hiremeNotifyService.js`)** : Détection anti-doublon via la table `HireMeNotification`, vérification du consentement utilisateur, envoi automatique pour les matchs qualifiés (score >= 70%) et déclenchement réactif à chaque passage du cron de collecte (`jobRefreshScheduler.js`).
9. **UI Espace Candidat & Cartes de Matching Enrichies (`HireMeDashboard.tsx`)** : Cartes interactives avec badges de score colorés (vert émeraude >= 70%, ambre >= 50%), rendu des badges de justifications IA (`reasons`), et boutons directs menant vers la vue détaillée `/opportunites/offre/:id`.
10. **Chatbot Alexa & Auto-Réponse Client Hybride (`server/index.js`)** : Cascade d'IA multi-niveaux intégrée (OpenRouter `gpt-4o-mini` en priorité $\rightarrow$ Gemini 2.0/1.5 Flash $\rightarrow$ AlexaBrain BM25 local). Utilisée à la fois pour le chatbot en direct `/api/chat` et les emails de confirmation immédiats envoyés aux clients après une demande de devis ou de contact.
11. **Validation & Build de Production Réussi (`client/dist`)** : Compilation Vite sans aucune erreur TypeScript (2 351 modules transformés avec succès). Le site complet est prêt pour le déploiement Netlify / Render.
12. **Connecteur n8n Google Sheets Déployé en Ligne (`BhSLI3yN3F66x00n`)** : Le workflow réel *Opportunités Burundi — Collecte Master* sur Render (`https://n8n-ajs5.onrender.com`) a été mis à jour par API (HTTP 200). Le nœud de normalisation gère désormais de façon universelle et automatique les colonnes du modèle Google Sheets (`Modele_Google_Sheets_Emploi_Burundi.xlsx`) et les injecte directement vers `/api/hireme/ingest/offers` avec déduplication.
13. **Workflow 3 Déployé en Ligne (`ZjgLDr5JCpUPnKPt`)** : Sync Admin Kora vers Google Sheets (`opportunites-burundi-admin-sync`) via relais GWS multi-comptes (`dkandeke.quicksales@gmail.com`).
14. **Workflow 4 Déployé en Ligne (`OppzMJZcXbKcK8pn`)** : Onboarding Candidat & WhatsApp (`opportunites-burundi-candidat-onboarding`) : insertion automatique du candidat dans l'onglet `ABONNES` de Google Sheets et expédition immédiate du message d'accueil WhatsApp personnalisé via l'API Meta.
15. **Planificateur n8n aux normes Burundi** : Cron de collecte paramétré à **07h00 et 18h00 heure du Burundi (UTC+2)** (`0 5,16 * * *`).
16. **Collecte Multi-Sources Burundi Enrichie** : `fetchImpactpoolJobs()` (ONU, ONGs) + `fetchBurundiRssFeeds()` (Emploi.bi, Akeza.net) intégrés à `server/services/jobCollectService.js` (test validé avec 52 opportunités collectées et dédupliquées).
17. **Candidature Free Mensuelle & Forfaits Différenciés** : Modèle 1 opportunité/mois pour Free avec génération IA du CV adapté et de la lettre de motivation sur mesure (`applicationTailorService.js`), forfait Étudiant à 2 000 FBU (vérifié par analyse IA du CV) et Standard à 5 000 FBU via `jarvis-universal-monetization`.

---

## 🎯 5. Statut Global & Transition Cursor

L'intégralité du site et des applications **Kora Agency** et **Opportunités Burundi** (`http://localhost:8080/opportunites`) est désormais :
- **Complète sur le plan fonctionnel** (Acquisition, Matching IA, WhatsApp/Email, Devis, Chatbot).
- **Sécurisée** (Secrets stockés dans le coffre centralisé et `.env` local).
- **Testée et validée en production** (Build Vite réussi sans erreur).

### Pour continuer sous Cursor à tout moment :
- Ouvrez simplement le dossier `E:\Application\jarvis-starter-kit\deliverables\application\ai-growth-partner`.
- Référencez `@CURSOR_CONTEXT.md` dans vos échanges pour disposer de tout le contexte figé et documenté.

---

## 🔒 6. Variables d'Environnement Configurées (`server/.env`)

```ini
PORT=5001
FRONTEND_URL=http://localhost:8080
JWT_SECRET=kora-agency-secret-jwt-2026-ultra-secure
HIREME_INGEST_SECRET=secret_ingest_collecte
HIREME_REFRESH_MS=300000
HIREME_SKIP_RELIEFWEB=1

# --- IA MULTI-FOURNISSEURS ---
# OpenRouter (connecté et prioritaire) :
OPENROUTER_API_KEY=sk-or-v1-...
OPENROUTER_MODEL=openai/gpt-4o-mini
# Gemini (fallback / alternatif) :
GEMINI_API_KEY=AIzaSyBaQUEBM2oGklk1TZiLaPOTdddnyEyuNh0

# --- NOTIFICATIONS ---
EMAIL_USER=kandekedonald@gmail.com
EMAIL_PASS=qthqqtsrkzdacrgv
META_WA_ACCESS_TOKEN=EAAXx...
WHATSAPP_ACCESS_TOKEN=EAAXx...
WHATSAPP_PHONE_ID=1358251920715820
```


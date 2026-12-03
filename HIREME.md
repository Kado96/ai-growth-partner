# Opportunités Burundi — Kora Agency

Nom affiché : **Opportunités Burundi**. Routes : `/opportunites` (et `/hireme` en alias).

## Fonctionnalités livrées

- Catalogue public (emplois, stages, bourses, formations)
- Inscription / connexion candidats (JWT)
- Free : catalogue + 1 alerte email / mois — **pas de CV**
- Premium **2 000 FBU / mois** (AfriPay) : CV privé + analyse IA + matching + WhatsApp prévu
- Grâce abonnement : 3 jours
- Collecte auto **toutes les 5 minutes** (+ offres démo si catalogue vide)
- Page détail offre `/opportunites/offre/:id`
- Dashboard candidat + upgrade Premium

## Démarrage

```bash
cd server
npm install
npm run hireme:seed
npm run dev

cd ../client
npm run dev
```

Ouvre : http://localhost:8080/opportunites

## API utiles

| Route | Rôle |
|-------|------|
| `GET /api/hireme/offers` | Catalogue |
| `POST /api/hireme/auth/register` | Inscription |
| `POST /api/hireme/cv/upload` | CV Premium |
| `POST /api/hireme/collect/run` | Collecte manuelle |
| `GET /api/hireme/collect/status` | Statut sources |
| `GET /api/hireme/admin/stats` | Stats admin |
| `/api/monetization/*` | Abonnements AfriPay |

Header ingest : `x-hireme-secret: <HIREME_INGEST_SECRET>`

## Env

```
JWT_SECRET=
HIREME_INGEST_SECRET=
HIREME_REFRESH_MS=300000
AFRIPAY_APP_ID=
AFRIPAY_APP_SECRET=
FRONTEND_URL=
GEMINI_API_KEY=
EMAIL_USER=
EMAIL_PASS=
```

## Note sources

ReliefWeb API renvoie actuellement **410 Gone**. Par défaut, le catalogue est peuplé avec des **offres démo Burundi** (`npm run hireme:seed-demo`). Mets `HIREME_SKIP_RELIEFWEB=1` dans `.env`. Quand une nouvelle source API sera dispo, on la brancherа.

## Admin

Onglet **Opportunités Burundi** dans `/admin` : stats, sources, dernières offres, bouton collecte.

## WhatsApp Premium

Si `WHATSAPP_ACCESS_TOKEN` + `WHATSAPP_PHONE_ID` (ou `META_WA_*`) sont configurés, les candidats Premium avec téléphone + consentement reçoivent les matchs sur WhatsApp.

## Suite possible

1. Sources Impactpool / UN Careers / pages FB officielles
2. Miroir Google Sheets
3. Déploiement Netlify + Render

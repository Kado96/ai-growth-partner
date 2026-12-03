# Spécification Pivot : Google Sheets ↔ n8n ↔ Application Kora

Ce document définit le standard de données exact pour alimenter le catalogue d'opportunités du Burundi (`/opportunites`) via **Google Sheets** et vos workflows d'automatisation **n8n**.

---

## 📊 1. Colonnes du Google Sheet Modèle (`Modele_Google_Sheets_Emploi_Burundi.xlsx`)

Les colonnes peuvent être renseignées indifféremment avec ou sans majuscules/accents. Le système normalise automatiquement les en-têtes :

| Nom Colonne (Google Sheets) | Clé JSON API | Type | Exemple | Obligatoire ? |
| :--- | :--- | :--- | :--- | :---: |
| **Titre du poste** / `Titre` | `title` | Texte | *Chargé de communication digitale* | **OUI** |
| **Organisation** / `Entreprise` | `organization` | Texte | *Brarudi*, *ONU*, *PME Locale* | Non (recommandé) |
| **Lieu** / `Ville` | `location` | Texte | *Bujumbura*, *Gitega*, *Ngozi* | Non (défaut: 'Burundi') |
| **Type de contrat** / `Contrat` | `contractType` | Texte | *CDD*, *CDI*, *Stage*, *Consultance* | Non |
| **Catégorie** | `category` | Texte | *emploi*, *stage*, *bourse*, *formation* | Non (défaut: 'emploi') |
| **Description** / `Détails` | `description` | Texte long | *Missions, compétences requises, conditions...* | Non |
| **Qualifications** / `Exigences` | `qualifications` | Texte | *Bac+3 en informatique / gestion* | Non |
| **Expérience requise** | `experienceRequired` | Texte | *1-3 ans*, *Débutant accepté* | Non |
| **Date de publication** | `publishedAt` | Date / Texte | *2026-11-26* ou *26/11/2026* | Non (défaut: date du jour) |
| **Date limite** / `Deadline` | `deadlineAt` | Date / Texte | *2026-12-15* ou *15/12/2026* | Non |
| **Lien pour postuler** / `Lien` | `applyUrl` | URL / Email | *https://entreprise.bi/recrutement* | Non |
| **Source** | `sourceName` | Texte | *Google Sheets*, *Facebook*, *WhatsApp* | Non (défaut: 'Google Sheets') |
| **Référence** / `Code` | `externalId` | Texte | *BUR-2026-001* | Non |

---

## ⚡ 2. Format JSON du Webhook Ingest (`POST /api/hireme/ingest/offers`)

### Endpoint
- **URL Locale** : `http://localhost:5001/api/hireme/ingest/offers`
- **URL Production** : `https://ai-growth-partner.onrender.com/api/hireme/ingest/offers`
- **Méthode** : `POST`
- **Headers requis** :
  ```http
  Content-Type: application/json
  x-hireme-secret: secret_ingest_collecte
  ```

### Exemple de Payload envoyé par n8n (Tableau ou Objet unique)
```json
[
  {
    "title": "Assistant Administratif et RH",
    "organization": "ONG Internationale Burundi",
    "location": "Bujumbura",
    "contractType": "CDD 12 mois",
    "category": "emploi",
    "description": "Gestion des dossiers du personnel, organisation des plannings et support logistique.",
    "qualifications": "Bac+3 en Gestion des Ressources Humaines ou Administration",
    "experienceRequired": "2 ans minimum",
    "deadlineAt": "2026-12-20",
    "applyUrl": "https://ong-burundi.org/recrutement/rh",
    "sourceName": "Google Sheets n8n"
  }
]
```

---

## 🛡️ 3. Règles d'Intégrité & Déduplication
1. **Anti-Doublons automatique** : Chaque offre génère une empreinte unique `SHA-256` basée sur `title + organization + deadlineAt + applyUrl`. Si une ligne est ré-exécutée par n8n, elle est automatiquement ignorée sans lever d'erreur (`skipped: 1`).
2. **Matching automatique en cascade** : Dès réception du payload, les offres créées sont immédiatement rapprochées par IA des profils de candidats Premium validés, et les notifications WhatsApp/Email sont envoyées si le score est $\ge 70\%$.

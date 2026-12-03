const axios = require('axios');
const { JobOffer } = require('../models/hiremeAssociations');

const GWS_URL = 'https://script.google.com/macros/s/AKfycbwi25hfU9NJEArNrU2xeT1UaS_U_fFlNeESZ1nKChSXd9VhOg_v8HSSl6AOP54CkRtd/exec';
const SPREADSHEET_ID = '1t9tP3MCTnGccDFa_BwKuOSWmUqDgWzEdxAv29SyUvu0';
const SECRET = 'jarvis-gws-relay-2026';

function cleanText(txt) {
  if (!txt) return '';
  return String(txt)
    .replace(/<[^>]*>/g, ' ') // supprime le HTML
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

async function populateCleanGoogleSheet() {
  console.log('--- 1. Remplissage des PARAMETRES ---');
  const params = [
    ['VERSION_MODELE', '2.0.0', 'Version du modèle de base de données Opportunités Burundi'],
    ['FREQUENCE_COLLECTE_HEURES', '1', 'Intervalle de rafraîchissement automatique de la collecte'],
    ['PAYS_PAR_DEFAUT', 'Burundi', 'Pays cible principal de la plateforme'],
    ['VILLE_PAR_DEFAUT', 'Bujumbura', 'Capitale économique / localisation principale'],
    ['QUOTA_FREE_PAR_MOIS', '1', 'Nombre de candidatures optimisées IA autorisées en compte Free'],
    ['PRIX_PREMIUM_ETUDIANT_FBU', '2000', 'Tarif mensuel pour les étudiants certifiés par IA'],
    ['PRIX_PREMIUM_STANDARD_FBU', '5000', 'Tarif mensuel pour les professionnels standard'],
    ['SEUILS_SCORE_FORT', '75', 'Score de compatibilité minimum pour recommandation prioritaire'],
    ['CANAL_NOTIF_PAR_DEFAUT', 'email,whatsapp', 'Canaux de notification autorisés sous consentement'],
    ['EMAIL_CONTACT_SUPPORT', 'contact@kora.bi', 'Email du support Opportunités Burundi']
  ];

  for (const p of params) {
    await axios.post(GWS_URL, {
      secret: SECRET,
      action: 'sheet.append',
      spreadsheetId: SPREADSHEET_ID,
      sheetName: 'PARAMETRES',
      row: p
    }).catch(e => console.warn('param err:', e.message));
  }
  console.log('✅ Onglet PARAMETRES configuré.');

  console.log('\n--- 2. Remplissage des SOURCES_EMPLOI ---');
  const sources = [
    ['src-esoko', 'ESOKO Akazi', 'https://www.esoko.bi/akazi/', 'plateforme_locale', 'ESOKO Burundi', 'emploi,appel_offre,stage,bourse,formation', 'Burundi', 'web_scraping_furtif', '1h', 'TRUE', 'actif', new Date().toISOString(), '', 'Portail national burundais officiel'],
    ['src-reliefweb', 'ReliefWeb Burundi', 'https://reliefweb.int/jobs?country=43', 'ong_humanitaire', 'ReliefWeb / OCHA', 'emploi,consultance', 'Burundi', 'api_rest', '1h', 'TRUE', 'actif', new Date().toISOString(), '', 'Offres humanitaires et agences onusiennes'],
    ['src-impactpool', 'Impactpool Burundi', 'https://www.impactpool.org/search', 'international', 'Impactpool', 'emploi,consultance', 'Burundi', 'api_web', '1h', 'TRUE', 'actif', new Date().toISOString(), '', 'Postes de développement international']
  ];

  for (const s of sources) {
    await axios.post(GWS_URL, {
      secret: SECRET,
      action: 'sheet.append',
      spreadsheetId: SPREADSHEET_ID,
      sheetName: 'SOURCES_EMPLOI',
      row: s
    }).catch(e => console.warn('src err:', e.message));
  }
  console.log('✅ Onglet SOURCES_EMPLOI configuré.');

  console.log('\n--- 3. Remplissage Propre de OFFRES_EMPLOI ---');
  const offers = await JobOffer.findAll({
    where: { sourceName: 'ESOKO' },
    order: [['createdAt', 'DESC']]
  });
  console.log(`Traitement et injection de ${offers.length} offres ESOKO nettoyées...`);

  let count = 0;
  for (const off of offers) {
    const raw = off.toJSON ? off.toJSON() : off;

    const rowArray = [
      raw.id,                                                 // A: offre_id
      cleanText(raw.title),                                   // B: titre_offre
      cleanText(raw.organization),                            // C: organisation
      cleanText(raw.contractType || 'CDD/CDI'),               // D: type_opportunite
      cleanText(raw.category || "Offre d'emploi"),            // E: categorie
      cleanText(raw.country || 'Burundi'),                    // F: pays
      cleanText(raw.location || 'Bujumbura'),                 // G: ville
      cleanText(raw.description).slice(0, 1000),              // H: description
      cleanText(raw.detailedContent).slice(0, 1500),          // I: missions
      cleanText(raw.qualifications || 'Non spécifié'),        // J: qualifications
      cleanText(raw.educationRequired || 'Bac / Universitaire'), // K: niveau_etudes_requis
      cleanText(raw.experienceRequired || 'Non spécifiée'),   // L: experience_requise
      cleanText(raw.skills || 'Polyvalent'),                  // M: competences_requises
      cleanText(raw.languages || 'Français'),                 // N: langues_requises
      raw.publishedAt ? new Date(raw.publishedAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0], // O: date_publication
      raw.deadlineAt ? new Date(raw.deadlineAt).toISOString().split('T')[0] : 'Non spécifiée', // P: date_limite
      raw.applyUrl || 'https://www.esoko.bi/akazi/',          // Q: url_originale
      'src-esoko',                                            // R: source_id
      new Date().toISOString().split('T')[0],                 // S: date_collecte
      'verifie',                                              // T: statut_verification
      raw.isActive ? 'active' : 'archivee',                   // U: statut_offre
      raw.dedupeHash || '',                                   // V: empreinte_dedoublonnage
      new Date().toISOString()                                // W: derniere_verification
    ];

    try {
      await axios.post(GWS_URL, {
        secret: SECRET,
        action: 'sheet.append',
        spreadsheetId: SPREADSHEET_ID,
        sheetName: 'OFFRES_EMPLOI',
        row: rowArray
      });
      count++;
      console.log(`[${count}/${offers.length}] Rangé dans les colonnes A->W : "${rowArray[1].slice(0, 35)}..."`);
      await new Promise(r => setTimeout(r, 600)); // Respect de quota Google
    } catch (err) {
      console.warn(`Erreur sur l'offre ${raw.id} :`, err.message);
    }
  }

  console.log(`\n🎉 TERMINÉ : ${count} offres parfaitement rangées dans chaque colonne correspondante !`);
}

populateCleanGoogleSheet().catch(err => {
  console.error('Erreur :', err);
  process.exit(1);
});

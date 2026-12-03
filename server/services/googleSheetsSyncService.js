/**
 * googleSheetsSyncService.js
 * Algorithme universel de synchronisation multi-sources vers Google Sheets.
 *
 * Fonctionnalités :
 * 1. Synchronisation incrémentale à la volée dès qu'une nouvelle offre est détectée.
 * 2. Synchronisation de masse (batch) avec contrôle de débit (rate limiting) pour éviter les saturations Apps Script.
 * 3. Envoi miroir vers :
 *    - Google Apps Script (écriture directe dans la feuille OFFRES_EMPLOI)
 *    - Webhook n8n (workflows automatisés et alertes WhatsApp)
 */

const axios = require('axios');
const { JobOffer } = require('../models/hiremeAssociations');

// URLs et configurations
const N8N_SYNC_WEBHOOK = process.env.HIREME_N8N_WEBHOOK || process.env.ESOKO_N8N_WEBHOOK || 'https://n8n-ajs5.onrender.com/webhook/opportunites-burundi-admin-sync';
const GWS_APPS_SCRIPT_URL = process.env.GWS_APPS_SCRIPT_URL || 'https://script.google.com/macros/s/AKfycbwi25hfU9NJEArNrU2xeT1UaS_U_fFlNeESZ1nKChSXd9VhOg_v8HSSl6AOP54CkRtd/exec';
const SPREADSHEET_ID = process.env.GOOGLE_SPREADSHEET_ID || '1t9tP3MCTnGccDFa_BwKuOSWmUqDgWzEdxAv29SyUvu0';
const SHEET_NAME = 'OFFRES_EMPLOI';

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Prépare et formate la charge utile d'une offre pour Google Sheets
 * STRICTEMENT ALIGNÉ AVEC LES COLONNES DU MODÈLE ESOKO :
 * [Titre, Organisation, Catégorie, Date limite, Date publication, Lien, Image, Pièces jointes, Description, Contenu détaillé, Source]
 */
function formatOfferRow(offer) {
  const o = offer.toJSON ? offer.toJSON() : offer;
  return {
    'Titre': o.title || '',
    'Organisation': o.organization || 'Non spécifié',
    'Catégorie': o.category || 'Emploi',
    'Date limite': o.deadlineAt ? new Date(o.deadlineAt).toLocaleDateString('fr-FR') : 'Non précisée',
    'Date publication': o.publishedAt ? new Date(o.publishedAt).toLocaleDateString('fr-FR') : new Date().toLocaleDateString('fr-FR'),
    'Lien': o.applyUrl || '',
    'Image': o.imageUrl || '',
    'Pièces jointes': '',
    'Description': (o.description || '').slice(0, 500),
    'Contenu détaillé': (o.description || '').slice(0, 2000),
    'Source': o.sourceName || 'HireMe Burundi',
  };
}

/**
 * Synchronise une seule offre vers n8n et Google Apps Script
 */
async function syncSingleOfferToGoogleSheets(offer) {
  const row = formatOfferRow(offer);

  // 1. Envoi au webhook n8n
  try {
    await axios.post(
      N8N_SYNC_WEBHOOK,
      {
        action: 'sync_job_offer',
        source: row['Source'],
        offer: row,
      },
      {
        timeout: 8000,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    // Non bloquant si n8n est temporairement indisponible
  }

  // 2. Écriture directe via le relais Google Apps Script
  try {
    const directSheetPayload = {
      secret: 'jarvis-gws-relay-2026',
      action: 'sheet.append',
      spreadsheetId: SPREADSHEET_ID,
      sheetName: SHEET_NAME,
      row,
    };

    await axios.post(GWS_APPS_SCRIPT_URL, directSheetPayload, {
      timeout: 10000,
      headers: { 'Content-Type': 'application/json' },
    });

    return { success: true, title: row['Titre'] };
  } catch (err) {
    console.warn(`[SHEETS_SYNC] Erreur sync Google Sheets (${row['Titre']?.slice(0, 30)}) :`, err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Synchronisation globale de masse de toutes les offres actives en base
 */
async function syncAllOffersToGoogleSheets({ batchSize = 100, pauseMs = 600 } = {}) {
  console.log('[SHEETS_SYNC] Démarrage de la synchronisation globale vers Google Sheets...');

  const activeOffers = await JobOffer.findAll({
    where: { isActive: true },
    order: [['createdAt', 'DESC']],
    limit: batchSize,
  });

  console.log(`[SHEETS_SYNC] ${activeOffers.length} offre(s) active(s) sélectionnée(s) pour envoi.`);

  let successCount = 0;
  let failCount = 0;

  for (let i = 0; i < activeOffers.length; i++) {
    const offer = activeOffers[i];
    const res = await syncSingleOfferToGoogleSheets(offer);
    if (res.success) {
      successCount++;
    } else {
      failCount++;
    }

    if ((i + 1) % 10 === 0 || i === activeOffers.length - 1) {
      console.log(`[SHEETS_SYNC] Progression : ${i + 1}/${activeOffers.length} (Succès: ${successCount}, Échecs: ${failCount})`);
    }

    // Pause de courtoisie pour préserver les quotas de l'API Google Apps Script
    await delay(pauseMs);
  }

  return {
    total: activeOffers.length,
    successCount,
    failCount,
  };
}

module.exports = {
  syncSingleOfferToGoogleSheets,
  syncAllOffersToGoogleSheets,
  formatOfferRow,
};

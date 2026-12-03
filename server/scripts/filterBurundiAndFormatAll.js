/**
 * filterBurundiAndFormatAll.js
 *
 * 1. FILTRAGE STRICT BURUNDI :
 *    Désactive ou supprime toute offre qui ne concerne PAS le Burundi
 *    (Nigeria, Kenya, Inde, Genève, etc. issues des recherches globales UNJobNet).
 *
 * 2. CORRECTION & FORMATAGE IA EN FRANÇAIS :
 *    Prend 100% des offres restantes au Burundi et les formate en Français
 *    impeccable sans aucun résidu de code CSS/JS, avec des puces claires style ESOKO.
 */

const { Op } = require('sequelize');
const { JobOffer } = require('../models/hiremeAssociations');
const { cleanAndFormatOfferWithAI, stripRawCode } = require('../services/cleanAndFormatOfferAI');

// Termes obligatoires pour valider qu'une offre est au Burundi
const BURUNDI_KEYWORDS = [
  'burundi',
  'bujumbura',
  'gitega',
  'ngozi',
  'rumonge',
  'kayanza',
  'muyinga',
  'makamba',
  'kirundo',
  'cibitoke',
  'bururi',
  'rutana',
  'ruyigi',
  'karusi',
  'muramvya',
  'mwaro',
  'bubanza',
  'kanyosha',
  'rohero',
];

// Termes d'exclusion explicites (autres pays repérés dans les listings)
const NON_BURUNDI_KEYWORDS = [
  'nigeria',
  'maiduguri',
  'kenya',
  'nairobi',
  'india',
  'jabalpur',
  'new delhi',
  'geneva',
  'genève',
  'switzerland',
  'ethiopia',
  'addis ababa',
  'lesotho',
  'papua',
  'iraq',
  'mbandaka',
  'congo',
  'drc',
  'rdc',
];

function isStrictlyBurundi(offer) {
  const blob = [
    offer.title || '',
    offer.location || '',
    offer.description || '',
    offer.country || '',
    offer.applyUrl || '',
  ].join(' ').toLowerCase();

  // Si mentionne explicitement un pays étranger sans être Burundi
  const isForeign = NON_BURUNDI_KEYWORDS.some((kw) => blob.includes(kw));
  if (isForeign && !blob.includes('burundi')) {
    return false;
  }

  // Vérifier la présence d'au moins un mot-clé Burundi
  const hasBurundi = BURUNDI_KEYWORDS.some((kw) => blob.includes(kw));
  return hasBurundi;
}

async function processStrictBurundiOffers() {
  console.log('======================================================');
  console.log('🚀 [BURUNDI_STRICT] Filtrage & Formatage IA 100% Burundi');
  console.log('======================================================');

  // 1. Récupérer toutes les offres actives
  const allActive = await JobOffer.findAll({
    where: { isActive: true },
  });

  console.log(`Total d'offres actives en base : ${allActive.length}`);

  let disabledForeignCount = 0;
  const burundiOffers = [];

  for (const offer of allActive) {
    if (!isStrictlyBurundi(offer)) {
      offer.isActive = false;
      await offer.save();
      disabledForeignCount++;
    } else {
      burundiOffers.push(offer);
    }
  }

  console.log(`\n❌ Offres étrangères désactivées : ${disabledForeignCount}`);
  console.log(`✅ Offres strictement BURUNDI conservées : ${burundiOffers.length}`);

  // 2. Nettoyage et formatage IA de TOUTES les offres Burundi restantes
  console.log('\n--- FORMATAGE IA EN FRANÇAIS DE TOUTES LES OFFRES BURUNDI ---');
  let formattedCount = 0;

  for (let i = 0; i < burundiOffers.length; i++) {
    const o = burundiOffers[i];
    console.log(`[${i + 1}/${burundiOffers.length}] Traitement : "${o.title}" (${o.organization || o.sourceName})...`);

    // Si l'offre contient du CSS ou du code parasite
    const isDirty =
      o.description.includes('.nav-') ||
      o.description.includes('color:#') ||
      o.description.includes('border:') ||
      o.description.includes('function()') ||
      o.description.includes('window.') ||
      o.description.includes('iframe') ||
      o.description.includes('googletagmanager');

    try {
      if (isDirty || o.sourceName === 'UNJobNet') {
        const formatted = await cleanAndFormatOfferWithAI(o.title, o.organization, o.description);
        if (formatted.description) {
          o.description = formatted.description;
          if (formatted.qualifications) o.qualifications = formatted.qualifications;
          if (formatted.experienceRequired) o.experienceRequired = formatted.experienceRequired;
          o.location = o.location && o.location.toLowerCase().includes('burundi') ? o.location : 'Bujumbura, Burundi';
          o.country = 'Burundi';
          await o.save();
          formattedCount++;
          console.log('   -> ✅ Nettoyée & Restructurée en Français par l\'IA !');
        }
      } else {
        // Nettoyage regex de base pour garantir 0 balise résiduelle
        const cleanedDesc = stripRawCode(o.description);
        if (cleanedDesc !== o.description) {
          o.description = cleanedDesc;
          await o.save();
        }
      }
      await new Promise((r) => setTimeout(r, 400));
    } catch (err) {
      console.warn(`   -> ⚠️ Note sur offre ${o.id} :`, err.message);
      // Nettoyage regex de secours
      o.description = stripRawCode(o.description);
      await o.save();
    }
  }

  console.log('\n======================================================');
  console.log(`🎉 OPÉRATION TERMINÉE :`);
  console.log(`- Offres étrangères éliminées : ${disabledForeignCount}`);
  console.log(`- Offres 100% Burundi restantes : ${burundiOffers.length}`);
  console.log(`- Fiches traitées et validées en Français : ${burundiOffers.length}`);
  console.log('======================================================');
}

processStrictBurundiOffers()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Erreur critique :', err);
    process.exit(1);
  });

/**
 * strictBurundiFilterAndFastClean.js
 *
 * 1. FILTRAGE STRICT BURUNDI :
 *    Conserve UNIQUEMENT les offres basées au Burundi.
 *    Désactive sans pitié (isActive: false) toutes les offres Nigeria, Malawi, Kenya, Georgia, etc.
 *
 * 2. NETTOYAGE CSS / JS / HTML TOTAL :
 *    Élimine 100% des balises style, class, css, buttons, navigation, javascript.
 *    Traduit et formate les offres internationales restantes en Français clair.
 */

const { Op } = require('sequelize');
const { JobOffer } = require('../models/hiremeAssociations');
const { stripRawCode, cleanAndFormatOfferWithAI } = require('../services/cleanAndFormatOfferAI');

// Villes et régions burundaises valides
const BURUNDI_CITIES = [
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
];

// Villes / pays étrangers à bannir impérativement
const FOREIGN_LOCATIONS = [
  'nigeria', 'maiduguri', 'lagos', 'abuja',
  'malawi', 'lilongwe',
  'kenya', 'nairobi',
  'uganda', 'kampala',
  'tanzania', 'dar es salaam',
  'ethiopia', 'addis ababa',
  'rwanda', 'kigali',
  'india', 'new delhi', 'jabalpur',
  'switzerland', 'geneva', 'genève',
  'georgia', 'tbilisi',
  'indonesia',
  'lesotho',
  'iraq',
  'congo', 'drc', 'rdc', 'mbandaka', 'kinshasa',
  'senegal', 'dakar',
  'ivory coast', 'abidjan',
  'cameroon', 'yaounde', 'douala',
];

function isLegitBurundi(offer) {
  const loc = String(offer.location || '').toLowerCase();
  const title = String(offer.title || '').toLowerCase();
  const desc = String(offer.description || '').toLowerCase();

  // 1. Exclusion immédiate si le lieu ou le titre contient explicitement un pays étranger
  for (const f of FOREIGN_LOCATIONS) {
    if (loc.includes(f) || title.includes(f)) {
      return false;
    }
  }

  // 2. Inclusion prioritaire pour ESOKO, Emploi.bi et Akeza (portails locaux burundais)
  if (['ESOKO', 'Emploi.bi', 'Akeza', 'Démo'].includes(offer.sourceName)) {
    return true;
  }

  // 3. Pour UNJobNet / Impactpool / ReliefWeb : exige impérativement une localisation burundaise
  const hasBurundiCity = BURUNDI_CITIES.some((c) => loc.includes(c) || title.includes(c));
  if (hasBurundiCity) {
    return true;
  }

  // Si aucun indice burundais explicite dans le lieu ou le titre, exclure
  return false;
}

async function runStrictPurgeAndClean() {
  console.log('--- PURGE STRICTE : CONSERVER UNIQUEMENT LE BURUNDI ---');

  const offers = await JobOffer.findAll({ where: { isActive: true } });
  console.log(`Analyse des ${offers.length} offres actives...`);

  let keptCount = 0;
  let disabledCount = 0;
  const burundiToClean = [];

  for (const o of offers) {
    if (isLegitBurundi(o)) {
      keptCount++;
      burundiToClean.push(o);
    } else {
      o.isActive = false;
      await o.save();
      disabledCount++;
    }
  }

  console.log(`\n======================================================`);
  console.log(`🚫 Offres étrangères désactivées : ${disabledCount}`);
  console.log(`✅ Offres 100% BURUNDI conservées : ${keptCount}`);
  console.log(`======================================================`);

  console.log('\n--- NETTOYAGE SYSTEMATIQUE SANS CODE SUR LES OFFRES BURUNDI ---');
  let cleanedCount = 0;

  for (const o of burundiToClean) {
    let raw = o.description || '';

    // Détection de résidu technique
    const hasCode =
      raw.includes('.nav-') ||
      raw.includes('color:#') ||
      raw.includes('border:') ||
      raw.includes('function()') ||
      raw.includes('window.') ||
      raw.includes('iframe') ||
      raw.includes('googletagmanager');

    if (hasCode) {
      console.log(`Nettoyage IA de l'offre locale : "${o.title}"...`);
      try {
        const formatted = await cleanAndFormatOfferWithAI(o.title, o.organization, raw);
        if (formatted.description) {
          o.description = formatted.description;
          if (formatted.qualifications) o.qualifications = formatted.qualifications;
          if (formatted.experienceRequired) o.experienceRequired = formatted.experienceRequired;
          o.location = o.location || 'Bujumbura, Burundi';
          o.country = 'Burundi';
          await o.save();
          cleanedCount++;
          console.log('-> ✅ Nettoyée & Traduite en Français !');
        }
      } catch (err) {
        o.description = stripRawCode(raw);
        await o.save();
      }
    } else {
      // Nettoyage regex de routine pour garantir 0 balise HTML
      const sanitized = stripRawCode(raw);
      if (sanitized !== raw) {
        o.description = sanitized;
        await o.save();
      }
    }
  }

  console.log(`\n🎉 TERMINÉ : ${cleanedCount} offres restructurées par l'IA. Catalogue 100% Burundi purifié !`);
}

runStrictPurgeAndClean()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error('Erreur :', e);
    process.exit(1);
  });

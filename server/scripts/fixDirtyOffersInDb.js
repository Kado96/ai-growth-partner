/**
 * fixDirtyOffersInDb.js
 * Script de nettoyage de masse des offres polluées par du code en base de données.
 * Fait travailler l'IA Gemini pour reformater et traduire en français propre.
 */

const { Op } = require('sequelize');
const { JobOffer } = require('../models/hiremeAssociations');
const { cleanAndFormatOfferWithAI } = require('../services/cleanAndFormatOfferAI');

async function fixDirtyOffers() {
  console.log('--- SCAN DES OFFRES POLLUEES PAR DU CODE / HTML ---');

  // Cibler les offres contenant des balises techniques ou scripts
  const dirtyOffers = await JobOffer.findAll({
    where: {
      [Op.or]: [
        { description: { [Op.like]: '%iframe%' } },
        { description: { [Op.like]: '%googletagmanager%' } },
        { description: { [Op.like]: '%<script%' } },
        { description: { [Op.like]: '%btn-group%' } },
        { description: { [Op.like]: '%rgba(%' } },
        { description: { [Op.like]: '%window.__%' } },
        { description: { [Op.like]: '%dataLayer%' } },
      ],
    },
  });

  console.log(`Trouvé ${dirtyOffers.length} offre(s) à nettoyer et traduire en Français.`);

  let successCount = 0;

  for (let i = 0; i < dirtyOffers.length; i++) {
    const offer = dirtyOffers[i];
    console.log(`[${i + 1}/${dirtyOffers.length}] Traitement IA de : "${offer.title}" (${offer.sourceName})...`);

    try {
      const formatted = await cleanAndFormatOfferWithAI(offer.title, offer.organization, offer.description);

      if (formatted.description && formatted.description.length > 50) {
        offer.description = formatted.description;
        if (formatted.qualifications) offer.qualifications = formatted.qualifications;
        if (formatted.experienceRequired) offer.experienceRequired = formatted.experienceRequired;
        await offer.save();
        successCount++;
        console.log(`-> ✅ Offre nettoyée et traduite en français avec succès !`);
      }
      // Petite pause pour respecter les quotas d'API IA
      await new Promise((r) => setTimeout(r, 600));
    } catch (err) {
      console.warn(`-> ⚠️ Erreur sur offre ${offer.id} :`, err.message);
    }
  }

  console.log(`\n======================================================`);
  console.log(`🎉 NETTOYAGE IA TERMINÉ : ${successCount}/${dirtyOffers.length} offres remises à neuf en Français !`);
  console.log(`======================================================`);
}

fixDirtyOffers()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Erreur critique :', err);
    process.exit(1);
  });

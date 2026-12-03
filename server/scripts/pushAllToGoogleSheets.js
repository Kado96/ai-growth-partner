const { JobOffer } = require('../models/hiremeAssociations');
const { syncOfferToGoogleSheets } = require('../services/esokoCollectService');

async function syncAllExistingOffers() {
  console.log('--- Début synchronisation des offres ESOKO vers Google Sheets ---');
  const offers = await JobOffer.findAll({
    where: { sourceName: 'ESOKO' },
    order: [['createdAt', 'DESC']]
  });
  console.log('Total offres trouvées :', offers.length);

  let successCount = 0;
  for (let i = 0; i < offers.length; i++) {
    const raw = offers[i].toJSON ? offers[i].toJSON() : offers[i];
    try {
      await syncOfferToGoogleSheets(raw);
      successCount++;
      console.log(`[${i + 1}/${offers.length}] OK : "${raw.title.slice(0, 40)}..."`);
      await new Promise(resolve => setTimeout(resolve, 800));
    } catch (err) {
      console.warn(`Erreur sync offre ${raw.id} :`, err.message);
    }
  }

  console.log(`\n======================================================`);
  console.log(`🎉 SYNCHRONISATION TERMINÉE : ${successCount}/${offers.length} offres envoyées sur Google Sheets !`);
  console.log(`======================================================`);
}

syncAllExistingOffers().catch(err => {
  console.error('Erreur critique synchronisation :', err);
  process.exit(1);
});

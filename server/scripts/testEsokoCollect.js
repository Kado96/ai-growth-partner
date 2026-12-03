/**
 * Script de test et validation autonome du service de collecte ESOKO
 * Usage : node scripts/testEsokoCollect.js
 */

const {
  collectAllEsokoJobs,
  scrapeCategory,
  scrapeEsokoJobDetail,
  ESOKO_CATEGORIES,
} = require('../services/esokoCollectService');
const { JobOffer } = require('../models/hiremeAssociations');
const sequelize = require('../config/database');

async function runTest() {
  console.log('--- TEST DU SCRAPER ESOKO (AKAZI) ---');
  
  try {
    // Connexion DB
    await sequelize.authenticate();
    console.log('Connexion Base de données OK.');

    // 1. Test unitaire sur une offre détaillée avec images et PDF
    console.log('\n[1/3] Test scraping annonce unitaire (détail complet)...');
    const sampleDetailUrl = '/akazi/job/request-for-quotations-for-the-provision-of-power-connection-to-15-sites/';
    const sampleJob = await scrapeEsokoJobDetail(sampleDetailUrl);

    console.log('Résultat offre unitaire :');
    console.log({
      externalId: sampleJob?.externalId,
      title: sampleJob?.title,
      organization: sampleJob?.organization,
      realCategory: sampleJob?.realCategory,
      contractType: sampleJob?.contractType,
      deadlineAt: sampleJob?.deadlineAt,
      imageUrl: sampleJob?.imageUrl,
      attachmentsCount: sampleJob?.attachments?.length,
      attachments: sampleJob?.attachments,
      contentLength: sampleJob?.detailedContent?.length,
      snippet: sampleJob?.detailedContent?.substring(0, 150) + '...',
    });

    if (!sampleJob || !sampleJob.title || !sampleJob.imageUrl) {
      throw new Error("L'extraction de l'annonce unitaire a échoué !");
    }

    // 2. Test d'exécution partielle sur 2 catégories représentatives avec 3 annonces chacune
    console.log('\n[2/3] Test de collecte restreinte (2 catégories, max 3 offres par catégorie)...');
    const testCategories = [
      ESOKO_CATEGORIES.find(c => c.slug === 'offre-d-emploi'),
      ESOKO_CATEGORIES.find(c => c.slug === 'appel-d-offre'),
    ];

    const summary = await collectAllEsokoJobs({
      categories: testCategories,
      maxPages: 1,
      maxOffersPerCategory: 3,
    });

    console.log('\n[3/3] Résumé de la collecte test :');
    console.log(JSON.stringify(summary, null, 2));

    // Vérifier les offres créées dans la base
    const totalEsokoInDb = await JobOffer.count({ where: { sourceName: 'ESOKO' } });
    console.log(`\nNombre total d'offres ESOKO actuellement en base : ${totalEsokoInDb}`);

    console.log('\n=============================================');
    console.log('🎉 TOUS LES TESTS ESOKO ONT RÉUSSI AVEC SUCCÈS !');
    console.log('=============================================\n');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ ERREUR LORS DU TEST ESOKO :', err);
    process.exit(1);
  }
}

runTest();

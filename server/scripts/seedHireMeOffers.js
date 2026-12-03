/**
 * Seed offres de démarrage Opportunités Burundi (idempotent).
 * node server/scripts/seedHireMeOffers.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const sequelize = require('../config/database');
require('../models/hiremeAssociations');
const { runJobCollection, demoOffers } = require('../services/jobCollectService');
const { JobOffer } = require('../models/hiremeAssociations');
const { makeDedupeHash } = require('../services/jobCollectService');

async function seedDemoDirect() {
  const items = demoOffers();
  let created = 0;
  for (const item of items) {
    const dedupeHash = makeDedupeHash(item);
    const exists = await JobOffer.findOne({ where: { dedupeHash } });
    if (exists) continue;
    await JobOffer.create({
      ...item,
      dedupeHash,
      isActive: true,
      publishedAt: new Date(item.publishedAt),
      deadlineAt: item.deadlineAt ? new Date(item.deadlineAt) : null,
      rawPayload: item,
    });
    created += 1;
    console.log('[created]', item.title);
  }
  return created;
}

async function main() {
  await sequelize.sync();
  console.log('[seed] collecte ReliefWeb / sources...');
  try {
    const summary = await runJobCollection();
    console.log('[seed] collect', summary);
  } catch (err) {
    console.warn('[seed] collect failed', err.message);
    const n = await seedDemoDirect();
    console.log('[seed] demo only', n);
  }
  const count = await JobOffer.count({ where: { isActive: true } });
  console.log('[seed] offres actives =', count);
  await sequelize.close();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

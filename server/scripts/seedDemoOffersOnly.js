/** Seed rapide offres démo uniquement (sans appel ReliefWeb). */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const sequelize = require('../config/database');
const { JobOffer } = require('../models/hiremeAssociations');
const { demoOffers, makeDedupeHash } = require('../services/jobCollectService');

async function main() {
  await sequelize.sync();
  let created = 0;
  for (const item of demoOffers()) {
    const dedupeHash = makeDedupeHash(item);
    const exists = await JobOffer.findOne({ where: { dedupeHash } });
    if (exists) {
      console.log('[skip]', item.title);
      continue;
    }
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
  console.log('[done] created=', created, 'total=', await JobOffer.count({ where: { isActive: true } }));
  await sequelize.close();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
